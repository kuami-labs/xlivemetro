'use client';

import type { Layer, PickingInfo } from '@deck.gl/core';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { IconLayer, LineLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import { SimpleMeshLayer } from '@deck.gl/mesh-layers';
import { CubeGeometry } from '@luma.gl/engine';
import { Map as MapLibre, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Journey, type Line, type Mode, type Place } from '@/lib/api';
import { hexToRgba, type RGBA } from '@/lib/colors';
import { ATTRIBUTION, API_URL, INITIAL_VIEW, REALTIME_URL } from '@/lib/config';
import { useOnline } from '@/lib/online';
import { retry } from '@/lib/retry';
import { loadFavorites, type Favorite } from '@/lib/favorites';
import {
  loadPlaces,
  setSlot,
  toggleSaved,
  type PlaceSlot,
  type PlaceTarget,
  type Places,
} from '@/lib/places';
import { geolocationMessage, nearbyStations, type StationPoint } from '@xlivemetro/shared';
import { journeyBounds } from '@xlivemetro/shared';
import { loadGuidance, saveGuidance, type SavedGuidance } from '@/lib/guidance';
import { loadTrip, saveTrip } from '@/lib/trip';
import { MAP_THEMES } from '@/lib/mapTheme';
import type { WorkerIn, WorkerOut } from '@/lib/realtime.worker';
import {
  loadRepresentation,
  loadTheme,
  saveRepresentation,
  saveTheme,
  type Representation,
  type Theme,
} from '@/lib/representation';
import {
  MESH_MIN_ZOOM,
  RAME,
  behind,
  haloColor,
  arrowSize,
  ringWidth,
  rameMatrix,
  trailMeters,
} from '@/lib/trains';
import { AT_STOP, THEORETICAL, interpolate, type VehicleFrame } from '@/lib/vehicles';
import IconButton from './IconButton';
import Legend from './Legend';
import ModeFilter from './ModeFilter';
import RepresentationPicker from './RepresentationPicker';
import SearchBox from './SearchBox';
import GuidancePanel from './GuidancePanel';
import HomePanel from './HomePanel';
import NetworkPanel from './NetworkPanel';
import JourneyPanel from './JourneyPanel';
import PlaceEditor from './PlaceEditor';
import NearbyPanel, { type NearbyState } from './NearbyPanel';
import StationPanel from './StationPanel';
import TripPanel from './TripPanel';
import StatusBar from './StatusBar';
import VehiclePanel from './VehiclePanel';
import ViewControls from './ViewControls';

// MapLibre 6 charge son worker à part : on laisse le bundler fournir son adresse
setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());

type Selection = { kind: 'station' | 'vehicle' | 'trip'; id: string } | null;

interface Status {
  connected: boolean;
  vehicles: number;
  dataAgeS: number | null;
  source: string;
}

interface StationFeature {
  id: string;
  geometry: { coordinates: [number, number] };
  properties: { id: string; name: string; lines: string[] };
}

interface LineFeature {
  properties: { id: string; color: string; mode: Mode };
}

const ALL_MODES: Mode[] = ['metro', 'rer', 'tram'];

// Un identifiant par représentation : deck.gl ne doit pas réutiliser l'état d'un autre type
const TRAIN_LAYERS = new Set(['trains-pastilles', 'trains-fleches', 'trains-3d']);

// Flèche (masque) pour la représentation « flèches » : teintée à la couleur de la ligne
const ARROW_ICON = {
  url:
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 4 L56 58 L32 46 L8 58 Z" fill="white" stroke="black" stroke-width="5" stroke-linejoin="round"/></svg>',
    ),
  width: 64,
  height: 64,
  mask: true,
};

// Une seule géométrie (cube unité) instanciée pour toutes les rames (DESIGN.md)
const RAME_MESH = new CubeGeometry();

function urlModes(params: URLSearchParams): Mode[] {
  return (params.get('mode') ?? '')
    .split(',')
    .filter((m): m is Mode => (ALL_MODES as string[]).includes(m));
}

function initialSelection(params: URLSearchParams): Selection {
  const stop = params.get('stop');
  const follow = params.get('follow');
  if (follow) return { kind: 'vehicle', id: follow };
  if (stop) return { kind: 'station', id: stop };
  // Trajet en cours dans cet onglet (F15)
  const trip = loadTrip();
  if (trip) return { kind: 'trip', id: trip.tripId };
  return null;
}

/** Lignes d'un itinéraire (le reste du réseau est masqué), null sans itinéraire. */
function routeLines(j: Journey | null): Set<string> | null {
  const ids = j?.legs.flatMap((l) => (!l.walk && l.line ? [l.line.id] : [])) ?? [];
  return ids.length > 0 ? new Set(ids) : null;
}

interface RouteStop {
  at: [number, number];
  color: RGBA;
  /** Montée, descente ou correspondance */
  key: boolean;
}

/** Gares d'un itinéraire (une par point), les montées et descentes marquées. */
function routeStops(j: Journey): RouteStop[] {
  const out = new Map<string, RouteStop>();
  for (const l of j.legs) {
    if (l.walk || !l.line) continue;
    const color = hexToRgba(l.line.color);
    l.path.forEach((at, i) => {
      const k = at.join(',');
      const key = i === 0 || i === l.path.length - 1;
      const prev = out.get(k);
      if (!prev || (key && !prev.key)) out.set(k, { at, color, key });
    });
  }
  return [...out.values()];
}

/**
 * Carte 3D : fond MapLibre (bâtiments, ciel, lignes) + trains deck.gl en surcouche.
 * Les positions sont interpolées à chaque image hors de React (docs/04-FRONTEND.md) ;
 * React ne gère que les panneaux, la recherche, les filtres et les préférences.
 */
export default function LiveMap() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const linesRef = useRef<Line[]>([]);
  const modesRef = useRef<Set<Mode>>(new Set(ALL_MODES));
  const selectionRef = useRef<Selection>(null);
  const representationRef = useRef<Representation>('dots');
  const themeRef = useRef<Theme>('dark');
  const subscribeRef = useRef<() => void>(() => {});
  const rebuildRef = useRef<() => void>(() => {});
  const restyleRef = useRef<() => void>(() => {});
  // Position du visiteur : en mémoire seulement, jamais envoyée ni mise dans l'URL (PRD)
  const positionRef = useRef<{ lon: number; lat: number; accuracy: number } | null>(null);
  // Suivi de caméra coupé une fois le voyageur arrivé (F15)
  const followOffRef = useRef(false);
  const stationPointsRef = useRef<StationPoint[]>([]);
  // Itinéraire affiché sur la carte (F14)
  // Guidage en cours après un rechargement : son itinéraire reste tracé
  const routeRef = useRef<Journey | null>(loadGuidance()?.journey ?? null);
  // Adresse d'arrivée (F17) : marche finale et repère tracés sur la carte
  const destinationRef = useRef<Place | null>(null);
  // Lignes de l'itinéraire choisi : le reste du réseau est estompé (null = réseau normal)
  const focusRef = useRef<Set<string> | null>(routeLines(routeRef.current));
  const refocusRef = useRef<() => void>(() => {});

  // Composant rendu seulement dans le navigateur (ssr: false) : URL et localStorage lisibles
  const [status, setStatus] = useState<Status>({
    connected: false,
    vehicles: 0,
    dataAgeS: null,
    source: '',
  });
  const [selection, setSelection] = useState<Selection>(() =>
    initialSelection(new URLSearchParams(window.location.search)),
  );
  const [modes, setModes] = useState<Set<Mode>>(() => {
    const m = urlModes(new URLSearchParams(window.location.search));
    return new Set(m.length ? m : ALL_MODES);
  });
  const [favorites, setFavorites] = useState<Favorite[]>(() => loadFavorites());
  const [representation, setRepresentation] = useState<Representation>(() => loadRepresentation());
  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const [pitch, setPitch] = useState(INITIAL_VIEW.pitch);
  const [zoom, setZoom] = useState(INITIAL_VIEW.zoom);
  const [nearby, setNearby] = useState<NearbyState | null>(null);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [guidance, setGuidance] = useState<SavedGuidance | null>(() => loadGuidance());
  // Destination d'un lieu enregistré et clé de remontage du panneau d'itinéraire (F21)
  const [journeyTo, setJourneyTo] = useState<{ target?: PlaceTarget; key: number }>({ key: 0 });
  const [places, setPlaces] = useState<Places>(() => loadPlaces());
  const [editingSlot, setEditingSlot] = useState<PlaceSlot | null>(null);
  const [networkOpen, setNetworkOpen] = useState(false);
  const online = useOnline();
  const [referentialError, setReferentialError] = useState(false);
  const [linesByName, setLinesByName] = useState<Map<string, Line>>(new Map());

  const select = useCallback((s: Selection) => {
    selectionRef.current = s;
    setSelection(s);
  }, []);

  // URL partageable : vue, gare ou train suivi (F7, docs/04-FRONTEND.md)
  const syncUrl = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    // Position du visiteur affichée : la vue (centrée sur lui) ne va pas dans l'URL, qui
    // se partage (PRD, « Confidentialité de la position »)
    const p = positionRef.current
      ? new URLSearchParams()
      : new URLSearchParams({
          lat: c.lat.toFixed(5),
          lng: c.lng.toFixed(5),
          zoom: map.getZoom().toFixed(2),
          pitch: map.getPitch().toFixed(0),
          bearing: map.getBearing().toFixed(0),
        });
    const s = selectionRef.current;
    // Le trajet en cours reste dans l'onglet : on partage le train suivi, pas le trajet
    if (s) p.set(s.kind === 'station' ? 'stop' : 'follow', s.id);
    if (modesRef.current.size < ALL_MODES.length) p.set('mode', [...modesRef.current].join(','));
    window.history.replaceState(null, '', `?${p}`);
  }, []);

  useEffect(() => {
    if (!container.current) return;
    const params = new URLSearchParams(window.location.search);
    const num = (k: string, d: number) => {
      const v = Number(params.get(k));
      return params.has(k) && Number.isFinite(v) ? v : d;
    };
    const m = urlModes(params);
    modesRef.current = new Set(m.length ? m : ALL_MODES);
    selectionRef.current = initialSelection(params);
    representationRef.current = loadRepresentation();
    themeRef.current = loadTheme();

    const map = new MapLibre({
      container: container.current,
      style: MAP_THEMES[themeRef.current].style,
      center: [num('lng', INITIAL_VIEW.lng), num('lat', INITIAL_VIEW.lat)],
      zoom: num('zoom', INITIAL_VIEW.zoom),
      pitch: num('pitch', INITIAL_VIEW.pitch),
      bearing: num('bearing', INITIAL_VIEW.bearing),
      maxPitch: 70,
      attributionControl: { customAttribution: ATTRIBUTION },
    });
    mapRef.current = map;
    setPitch(map.getPitch());
    map.on('pitch', () => setPitch(map.getPitch()));
    setZoom(map.getZoom());
    map.on('zoomend', () => setZoom(map.getZoom()));

    // Surcouche (canvas deck.gl au-dessus de la carte) : le mode entrelacé de deck.gl 9.4
    // est incompatible avec MapLibre 6 (ADR 0003)
    const overlay = new MapboxOverlay({ interleaved: false, layers: [] });
    map.addControl(overlay);

    let lineColors = new Map<string, RGBA>();
    let lineModes = new Map<string, Mode>();
    let linesGeo: { features: LineFeature[] } | null = null;
    let stations: StationFeature[] = [];
    let staticLayers: Layer[] = [];
    let frame: VehicleFrame | null = null;
    let positions = new Float32Array(0);
    let fill = new Uint8Array(0);
    let outline = new Uint8Array(0);
    let widths = new Float32Array(0);
    let raf = 0;
    let disposed = false;
    let lastFollow = 0;
    // isStyleLoaded() reste faux juste après nos propres ajouts : drapeau posé à « style.load »
    let styleReady = false;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Ciel, lumière, bâtiments et lignes : à refaire après chaque changement de style (thème)
    map.on('style.load', () => {
      const t = MAP_THEMES[themeRef.current];
      map.setSky(t.sky as never);
      map.setLight({
        anchor: 'viewport',
        color: t.light.color,
        intensity: t.light.intensity,
        position: [1.3, 200, 40],
      });
      if (!map.getLayer('building-3d') && map.getSource('openmaptiles')) {
        map.addLayer({
          id: 'building-3d',
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          minzoom: 13,
          paint: {
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['get', 'render_height'],
              0,
              t.buildings[0],
              20,
              t.buildings[1],
              60,
              t.buildings[2],
            ],
            'fill-extrusion-height': ['get', 'render_height'],
            'fill-extrusion-base': ['get', 'render_min_height'],
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-opacity': 0.92,
          },
        });
      }
      styleReady = true;
      addLines();
    });

    // Tracés dessinés par MapLibre, au-dessus des bâtiments (le métro est souterrain : sous
    // les bâtiments, il disparaîtrait) : un halo diffus et un trait fin, comme un réseau lumineux
    function addLines() {
      if (!linesGeo || !styleReady || map.getSource('lignes')) return;
      map.addSource('lignes', { type: 'geojson', data: linesGeo as never });
      map.addLayer({
        id: 'lignes-halo',
        type: 'line',
        source: 'lignes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 10, 5, 14, 9, 17, 18],
          'line-blur': ['interpolate', ['linear'], ['zoom'], 10, 4, 17, 14],
          'line-opacity': MAP_THEMES[themeRef.current].lineHaloOpacity,
        },
      });
      map.addLayer({
        id: 'lignes',
        type: 'line',
        source: 'lignes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 10, 1.2, 14, 2.2, 17, 4],
        },
      });
      filterLines();
      applyFocus();
    }

    // Itinéraire choisi : le réseau est masqué, seul l'itinéraire reste (tracé, gares, trains)
    function applyFocus() {
      const visibility = focusRef.current ? 'none' : 'visible';
      for (const id of ['lignes-halo', 'lignes']) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
      }
    }
    refocusRef.current = () => {
      applyFocus();
      rebuild();
      recolor();
    };

    function filterLines() {
      const filter = ['in', ['get', 'mode'], ['literal', [...modesRef.current]]];
      for (const id of ['lignes-halo', 'lignes']) {
        if (map.getLayer(id)) map.setFilter(id, filter as never);
      }
    }

    function rebuild() {
      if (!linesGeo) return;
      filterLines();
      const t = MAP_THEMES[themeRef.current];
      // Réseau masqué pendant qu'un itinéraire est choisi : ses gares sont dans routeLayers
      staticLayers = focusRef.current
        ? []
        : [
            new ScatterplotLayer<StationFeature>({
              id: 'gares',
              data: stations,
              getPosition: (f) => f.geometry.coordinates,
              getRadius: 5,
              radiusUnits: 'pixels',
              getFillColor: t.station.fill,
              getLineColor: t.station.line,
              lineWidthMinPixels: 1.5,
              stroked: true,
              pickable: true,
              updateTriggers: { getFillColor: themeRef.current, getLineColor: themeRef.current },
            }),
          ];
    }
    rebuildRef.current = rebuild;

    restyleRef.current = () => {
      styleReady = false;
      map.setStyle(MAP_THEMES[themeRef.current].style);
      rebuild();
      recolor();
    };

    // Référentiel de la carte, réessayé si l'API répond en erreur
    const json = async <T,>(path: string): Promise<T> => {
      const r = await fetch(API_URL + path);
      if (!r.ok) throw new Error(`${r.status} ${path}`);
      return (await r.json()) as T;
    };
    void retry(
      () =>
        Promise.all([
          api.lines(),
          json<{ features: LineFeature[] }>('/lines.geojson'),
          json<{ features: StationFeature[] }>('/stations.geojson'),
        ]),
      { isCancelled: () => disposed },
    ).then(
      ([lines, lg, sg]) => {
        if (disposed) return;
        linesRef.current = lines;
        setLinesByName(new Map(lines.map((l) => [l.shortName, l])));
        stationPointsRef.current = sg.features.map((f) => ({
          id: f.properties.id,
          name: f.properties.name,
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          lines: f.properties.lines,
        }));
        lineColors = new Map(lines.map((l) => [l.id, hexToRgba(l.color)]));
        lineModes = new Map(lines.map((l) => [l.id, l.mode]));
        linesGeo = lg;
        stations = sg.features;
        addLines();
        rebuild();
        recolor();
        subscribe();
      },
      () => {
        if (!disposed) setReferentialError(true);
      },
    );

    // Couleurs et épaisseurs par train : recalculées seulement quand un message arrive
    function recolor() {
      if (!frame) return;
      const ring = MAP_THEMES[themeRef.current].ring;
      const n = frame.ids.length;
      fill = new Uint8Array(n * 4);
      outline = new Uint8Array(n * 4);
      widths = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const theoretical = (frame.flags[i] & THEORETICAL) !== 0;
        const d = frame.delays[i];
        fill.set(lineColors.get(frame.routeIds[i]) ?? [136, 136, 136, 255], i * 4);
        outline.set(
          theoretical
            ? ring.theoretical
            : d >= 300
              ? ring.alert
              : d >= 120
                ? ring.warn
                : ring.onTime,
          i * 4,
        );
        widths[i] = ringWidth(d, theoretical);
      }
    }

    // Couches des trains selon la représentation choisie
    function trainLayers(f: VehicleFrame, t: number): Layer[] {
      const n = f.ids.length;
      const rep = representationRef.current;
      const color = (i: number): RGBA => [fill[i * 4], fill[i * 4 + 1], fill[i * 4 + 2], 255];
      const pos = (i: number): [number, number] => [positions[i * 2], positions[i * 2 + 1]];
      // Données = index des trains (getTransformMatrix ne reçoit que l'objet) ; pendant un
      // itinéraire, seulement les trains de ses lignes (le reste du réseau est masqué)
      const focus = focusRef.current;
      const rows: number[] = [];
      for (let i = 0; i < n; i++) if (!focus || focus.has(f.routeIds[i])) rows.push(i);
      const trigger = { getPosition: t, getSourcePosition: t, getTargetPosition: t };

      if (rep === '3d' && map.getZoom() >= MESH_MIN_ZOOM) {
        const halo = MAP_THEMES[themeRef.current].halo;
        const mode = (i: number) => lineModes.get(f.routeIds[i]) ?? 'metro';
        return [
          new ScatterplotLayer({
            id: 'trains-halo',
            data: rows,
            getPosition: (index: number) => pos(index),
            getRadius: (index: number) => RAME[mode(index)][0] * 0.32,
            getFillColor: (index: number) =>
              haloColor(f.delays[index], (f.flags[index] & THEORETICAL) !== 0, halo),
            radiusUnits: 'meters',
            updateTriggers: trigger,
          }),
          new SimpleMeshLayer({
            id: 'trains-3d',
            data: rows,
            mesh: RAME_MESH,
            getPosition: (index: number) => pos(index),
            getColor: (index: number) => color(index),
            // Matrice calculée par rame (échelle, cap, pose au sol) : voir rameMatrix
            getTransformMatrix: (index: number) => rameMatrix(f.bearings[index], RAME[mode(index)]),
            pickable: true,
            updateTriggers: { ...trigger, getTransformMatrix: t, getColor: fill },
          }),
        ];
      }

      if (rep === 'arrows') {
        return [
          new IconLayer({
            id: 'trains-fleches',
            data: rows,
            getIcon: () => ARROW_ICON,
            getPosition: (index: number) => pos(index),
            getColor: (index: number) => color(index),
            // deck.gl tourne dans le sens trigonométrique ; le cap est dans le sens horaire
            getAngle: (index: number) => -f.bearings[index],
            // Petites flèches en vue d'ensemble (près de 1 000 trains), plus grandes de près
            getSize: arrowSize(map.getZoom()),
            sizeUnits: 'pixels',
            billboard: false,
            pickable: true,
            updateTriggers: { ...trigger, getAngle: t, getColor: fill },
          }),
        ];
      }

      // Pastilles + sillage (30 s de parcours), anneau de retard d'épaisseur variable
      return [
        new LineLayer({
          id: 'trains-sillage',
          data: rows,
          getSourcePosition: (index: number) => pos(index),
          getTargetPosition: (index: number) =>
            behind(
              positions[index * 2],
              positions[index * 2 + 1],
              f.bearings[index],
              (f.flags[index] & AT_STOP) !== 0 ? 0 : trailMeters(f.speeds[index]),
            ),
          getColor: (index: number) => [
            fill[index * 4],
            fill[index * 4 + 1],
            fill[index * 4 + 2],
            90,
          ],
          getWidth: 5,
          widthUnits: 'pixels',
          updateTriggers: { ...trigger, getColor: fill },
        }),
        new ScatterplotLayer({
          id: 'trains-pastilles',
          // Tous les trains : attributs binaires (rapide) ; pendant un itinéraire : sous-ensemble
          data: focus
            ? rows
            : {
                length: n,
                attributes: {
                  getPosition: { value: positions, size: 2 },
                  getFillColor: { value: fill, size: 4, normalized: true },
                  getLineColor: { value: outline, size: 4, normalized: true },
                  getLineWidth: { value: widths, size: 1 },
                },
              },
          ...(focus && {
            getPosition: (index: number) => pos(index),
            getFillColor: (index: number) => color(index),
            getLineColor: (index: number): RGBA => [
              outline[index * 4],
              outline[index * 4 + 1],
              outline[index * 4 + 2],
              outline[index * 4 + 3],
            ],
            getLineWidth: (index: number) => widths[index],
          }),
          getRadius: 6,
          radiusUnits: 'pixels',
          radiusMinPixels: 3,
          stroked: true,
          lineWidthUnits: 'pixels',
          pickable: true,
          updateTriggers: { getPosition: t, getFillColor: fill, getLineColor: outline },
        }),
      ];
    }

    // Itinéraire choisi (F14) : couleur de la ligne pour les trains, gris fin pour la marche
    function routeLayers(): Layer[] {
      const j = routeRef.current;
      if (!j) return [];
      const walk: RGBA = themeRef.current === 'dark' ? [200, 200, 210, 200] : [90, 90, 100, 200];
      // Marches de début (depuis ma position) et de fin (jusqu'à l'adresse), en pointillés
      const first = j.legs[0]?.path[0];
      const last = j.legs.at(-1)?.path.at(-1);
      const me = positionRef.current;
      const dest = destinationRef.current;
      const ends: { path: [number, number][] }[] = [];
      if (me && first && j.walkStartMin > 0) ends.push({ path: [[me.lon, me.lat], first] });
      if (dest && last && j.walkEndMin > 0) ends.push({ path: [last, [dest.lon, dest.lat]] });
      const legs = j.legs.filter((l) => l.path.length > 1);
      const t = MAP_THEMES[themeRef.current];
      return [
        new PathLayer({
          id: 'itineraire-halo',
          data: legs.filter((l) => !l.walk),
          getPath: (l: (typeof legs)[number]) => l.path,
          getColor: themeRef.current === 'dark' ? [0, 0, 0, 160] : [255, 255, 255, 220],
          getWidth: 12,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
        }),
        new PathLayer({
          id: 'itineraire',
          data: legs,
          getPath: (l: (typeof legs)[number]) => l.path,
          getColor: (l: (typeof legs)[number]) =>
            l.walk || !l.line ? walk : hexToRgba(l.line.color),
          getWidth: (l: (typeof legs)[number]) => (l.walk ? 3 : 7),
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
        }),
        new PathLayer({
          id: 'itineraire-marche',
          data: ends,
          getPath: (d: (typeof ends)[number]) => d.path,
          getColor: walk,
          getWidth: 3,
          widthUnits: 'pixels',
          capRounded: true,
        }),
        new ScatterplotLayer({
          id: 'itineraire-destination',
          data: dest ? [dest] : [],
          getPosition: (d: Place) => [d.lon, d.lat],
          getRadius: 9,
          radiusUnits: 'pixels',
          getFillColor: themeRef.current === 'dark' ? [34, 211, 238, 255] : [14, 116, 144, 255],
          getLineColor: [255, 255, 255, 255],
          getLineWidth: 3,
          lineWidthUnits: 'pixels',
          stroked: true,
          updateTriggers: { getFillColor: themeRef.current },
        }),
        // Gares de l'itinéraire : arrêts traversés, plus grandes aux montées et descentes
        new ScatterplotLayer({
          id: 'itineraire-gares',
          data: routeStops(j),
          getPosition: (d: RouteStop) => d.at,
          getRadius: (d: RouteStop) => (d.key ? 7 : 4),
          radiusUnits: 'pixels',
          getFillColor: t.station.fill,
          getLineColor: (d: RouteStop) => d.color,
          getLineWidth: (d: RouteStop) => (d.key ? 3 : 2),
          lineWidthUnits: 'pixels',
          stroked: true,
          updateTriggers: { getFillColor: themeRef.current },
        }),
      ];
    }

    // Marqueur « vous êtes ici » et cercle de précision
    function positionLayers(): Layer[] {
      const p = positionRef.current;
      if (!p) return [];
      const accent: RGBA = themeRef.current === 'dark' ? [34, 211, 238, 255] : [14, 116, 144, 255];
      return [
        new ScatterplotLayer({
          id: 'moi-precision',
          data: [p],
          getPosition: (d: typeof p) => [d.lon, d.lat],
          getRadius: (d: typeof p) => Math.min(d.accuracy, 500),
          radiusUnits: 'meters',
          getFillColor: [accent[0], accent[1], accent[2], 40],
          getLineColor: [accent[0], accent[1], accent[2], 120],
          stroked: true,
          lineWidthMinPixels: 1,
        }),
        new ScatterplotLayer({
          id: 'moi',
          data: [p],
          getPosition: (d: typeof p) => [d.lon, d.lat],
          getRadius: 8,
          radiusUnits: 'pixels',
          getFillColor: accent,
          getLineColor: [255, 255, 255, 255],
          stroked: true,
          lineWidthMinPixels: 3,
        }),
      ];
    }

    function render(t: number) {
      if (frame) {
        interpolate(frame, reduceMotion ? frame.receivedAt : performance.now(), positions);
        // Caméra qui suit le train sélectionné (deux fois par seconde)
        const sel = selectionRef.current;
        if (
          (sel?.kind === 'vehicle' || (sel?.kind === 'trip' && !followOffRef.current)) &&
          t - lastFollow > 500 &&
          !map.isMoving()
        ) {
          const i = frame.ids.indexOf(sel.id);
          if (i >= 0) {
            lastFollow = t;
            map.easeTo({
              center: [positions[i * 2], positions[i * 2 + 1]],
              duration: reduceMotion ? 0 : 500,
              easing: (x) => x,
            });
          }
        }
        overlay.setProps({
          layers: [
            ...staticLayers,
            ...routeLayers(),
            ...trainLayers(frame, t),
            ...positionLayers(),
          ],
        });
      }
      raf = requestAnimationFrame(render);
    }
    map.once('load', () => {
      raf = requestAnimationFrame(render);
    });

    overlay.setProps({
      onClick: (info: PickingInfo) => {
        if (info.layer?.id === 'gares' && info.object) {
          select({ kind: 'station', id: (info.object as StationFeature).properties.id });
        } else if (TRAIN_LAYERS.has(info.layer?.id ?? '') && frame && info.index >= 0) {
          // Données en index de trains (sous-ensemble pendant un itinéraire) ou attributs binaires
          const i = typeof info.object === 'number' ? info.object : info.index;
          select({ kind: 'vehicle', id: frame.ids[i] });
        }
        syncUrl();
      },
      getCursor: ({ isHovering }) => (isHovering ? 'pointer' : 'grab'),
    });

    const worker = new Worker(new URL('../lib/realtime.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      const data = e.data;
      if (data.type === 'status') {
        setStatus((s) => ({ ...s, connected: data.connected }));
        return;
      }
      // Le worker horodate avec son propre performance.now() : on se recale sur le nôtre
      frame = { ...data.frame, receivedAt: performance.now() };
      positions = new Float32Array(frame.positions.length);
      recolor();
      const f = frame;
      setStatus((s) => ({
        ...s,
        vehicles: f.ids.length,
        source: f.source,
        dataAgeS: f.dataTime ? Math.max(0, Math.round((f.serverTime - f.dataTime) / 1000)) : null,
      }));
    };
    worker.postMessage({ type: 'connect', url: REALTIME_URL } satisfies WorkerIn);

    // Abonnement à la zone visible (marge de 20 %) et aux lignes des modes affichés
    function subscribe() {
      const b = map.getBounds();
      const dx = (b.getEast() - b.getWest()) * 0.2;
      const dy = (b.getNorth() - b.getSouth()) * 0.2;
      const all = modesRef.current.size === ALL_MODES.length;
      worker.postMessage({
        type: 'subscribe',
        bbox: [b.getWest() - dx, b.getSouth() - dy, b.getEast() + dx, b.getNorth() + dy],
        routeIds: all
          ? []
          : linesRef.current.filter((l) => modesRef.current.has(l.mode)).map((l) => l.id),
      } satisfies WorkerIn);
    }
    subscribeRef.current = subscribe;
    map.on('moveend', () => {
      subscribe();
      syncUrl();
    });
    map.once('load', subscribe);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      worker.terminate();
      map.remove();
      mapRef.current = null;
    };
  }, [select, syncUrl]);

  // Gare choisie dans la recherche ou une fiche : on y va
  const goToStation = useCallback(
    (id: string) => {
      select({ kind: 'station', id });
      syncUrl();
      api.station(id).then(
        (s) => {
          mapRef.current?.flyTo({
            center: [s.lon, s.lat],
            zoom: Math.max(mapRef.current.getZoom(), 14),
          });
        },
        () => {}, // gare introuvable : la fiche affiche déjà l'erreur
      );
    },
    [select, syncUrl],
  );

  const changeModes = (next: Set<Mode>) => {
    modesRef.current = next;
    setModes(next);
    rebuildRef.current();
    subscribeRef.current();
    syncUrl();
  };

  const changeRepresentation = (r: Representation) => {
    representationRef.current = r;
    setRepresentation(r);
    saveRepresentation(r);
    // Les rames 3D se voient de près : on s'approche et on incline si besoin
    const map = mapRef.current;
    if (r === '3d' && map && (map.getZoom() < MESH_MIN_ZOOM || map.getPitch() < 40)) {
      map.easeTo({
        zoom: Math.max(map.getZoom(), MESH_MIN_ZOOM + 0.5),
        pitch: Math.max(map.getPitch(), 60),
      });
    }
  };

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    themeRef.current = next;
    setTheme(next);
    saveTheme(next);
    document.documentElement.dataset.theme = next;
    restyleRef.current();
  };

  // « Autour de moi » (F11) : position demandée au navigateur, gares proches calculées ici
  const locate = () => {
    closeJourney();
    select(null);
    syncUrl();
    if (!('geolocation' in navigator)) {
      setNearby({ status: 'error', message: geolocationMessage(0) });
      return;
    }
    setNearby({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        positionRef.current = { lon, lat, accuracy };
        syncUrl();
        setNearby({
          status: 'ready',
          stations: nearbyStations(stationPointsRef.current, lat, lon),
        });
        mapRef.current?.flyTo({ center: [lon, lat], zoom: Math.max(mapRef.current.getZoom(), 15) });
      },
      (err) => {
        positionRef.current = null;
        setNearby({ status: 'error', message: geolocationMessage(err.code) });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  const closeNearby = () => {
    setNearby(null);
    positionRef.current = null;
    syncUrl();
  };

  const board = (tripId: string, destinationId: string | null = null) => {
    followOffRef.current = false;
    saveTrip({ tripId, destinationId });
    select({ kind: 'trip', id: tripId });
    syncUrl();
  };

  const stopFollow = useCallback(() => {
    followOffRef.current = true;
  }, []);

  const endTrip = () => {
    followOffRef.current = false;
    setRoute(null);
    saveTrip(null);
    select(null);
    syncUrl();
  };

  // Itinéraire affiché : seul lui est tracé, et ses lignes sont mises en avant (F14)
  function setRoute(j: Journey | null) {
    routeRef.current = j;
    if (!j) destinationRef.current = null;
    focusRef.current = routeLines(j);
    refocusRef.current();
  }

  // Itinéraire (F12-F14) : la position reste dans cet onglet, comme pour « Autour de moi »
  function closeJourney() {
    setJourneyOpen(false);
    setRoute(null);
    positionRef.current = null;
    syncUrl();
  }

  const openJourney = () => {
    if (journeyOpen) return closeJourney();
    setNearby(null);
    select(null);
    setJourneyTo((j) => ({ key: j.key + 1 }));
    setJourneyOpen(true);
    syncUrl();
  };

  // Lieu enregistré : itinéraire depuis ma position, calculé tout de suite (F21)
  const journeyToPlace = (target: PlaceTarget) => {
    setNearby(null);
    select(null);
    setJourneyTo((j) => ({ target, key: j.key + 1 }));
    setJourneyOpen(true);
    syncUrl();
  };

  const saveSlot = (slot: PlaceSlot, target: PlaceTarget | null) => {
    setPlaces(setSlot(slot, target));
    setEditingSlot(null);
  };

  const previewJourney = (j: Journey | null, destination: Place | null) => {
    destinationRef.current = destination;
    setRoute(j);
    const extra: [number, number][] = [];
    if (destination) extra.push([destination.lon, destination.lat]);
    if (positionRef.current) extra.push([positionRef.current.lon, positionRef.current.lat]);
    const b = j && journeyBounds(j, extra);
    if (b && mapRef.current) {
      mapRef.current.fitBounds(
        [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        {
          // Panneau à gauche sur grand écran, en bas sur mobile
          padding:
            window.innerWidth >= 640
              ? { top: 90, bottom: 60, left: 440, right: 60 }
              : { top: 90, bottom: window.innerHeight * 0.5, left: 30, right: 30 },
          maxZoom: 15,
        },
      );
    }
  };

  // Guidage pas à pas (F23) : l'itinéraire choisi reste tracé, le panneau d'itinéraire se ferme
  const startGuidance = (journey: Journey, destination: string) => {
    const g = { journey, destination };
    saveGuidance(g);
    setGuidance(g);
    setJourneyOpen(false);
    select(null);
    syncUrl();
    // Geste du visiteur : moment légitime pour demander l'autorisation des rappels
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  };

  const endGuidance = () => {
    saveGuidance(null);
    setGuidance(null);
    setRoute(null);
    positionRef.current = null;
    syncUrl();
  };

  const close = () => {
    select(null);
    syncUrl();
  };

  // Accueil : position obtenue sur un geste (ou déjà autorisée), affichée, jamais envoyée
  const stationPointsGetter = useCallback(() => stationPointsRef.current, []);
  const showPosition = useCallback(
    (p: { lat: number; lon: number; accuracy: number } | null) => {
      positionRef.current = p;
      syncUrl();
      if (p) mapRef.current?.easeTo({ center: [p.lon, p.lat] });
    },
    [syncUrl],
  );

  const statusText = !online
    ? 'Hors ligne : positions et départs indisponibles'
    : referentialError
      ? 'Lignes et gares indisponibles : rechargez la page'
      : status.connected
        ? `${status.vehicles} trains${status.dataAgeS !== null ? ` · données il y a ${status.dataAgeS} s` : ''} · positions estimées`
        : 'Connexion au temps réel…';

  return (
    <div className="relative h-dvh w-full bg-bg">
      {/* h-full plutôt que absolute : le CSS de MapLibre impose position: relative */}
      <div ref={container} className="h-full w-full" aria-label="Carte du réseau" />
      {!online && (
        <p
          role="status"
          className="absolute inset-x-3 top-[72px] z-20 rounded-[14px] bg-warm-soft px-4 py-2.5 text-[15px] font-bold text-warm-text backdrop-blur sm:hidden"
        >
          Hors ligne : positions et départs indisponibles
        </p>
      )}

      <div className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-start gap-2 sm:inset-x-5 sm:top-5 sm:gap-3">
        <SearchBox favorites={favorites} onSelect={goToStation} />
        <div className="rounded-xl border border-border bg-overlay backdrop-blur">
          <IconButton label="Autour de moi" pressed={nearby !== null} onClick={locate}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="10" cy="10" r="1.8" fill="currentColor" />
              <path
                d="M10 1 V4 M10 16 V19 M1 10 H4 M16 10 H19"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </IconButton>
          <IconButton label="Itinéraire" pressed={journeyOpen} onClick={openJourney}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <circle
                cx="4.5"
                cy="15.5"
                r="2.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle cx="15.5" cy="4.5" r="2.5" fill="currentColor" />
              <path
                d="M7 15.5 H12 A3 3 0 0 0 12 9.5 H8 A3 3 0 0 1 8 3.5 H13"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </IconButton>
        </div>
        <div className="hidden sm:block">
          <ModeFilter modes={modes} onChange={changeModes} />
        </div>
        <div className="hidden md:block">
          <RepresentationPicker value={representation} onChange={changeRepresentation} />
        </div>
        <div className="hidden flex-1 sm:block" />
        <div className="hidden rounded-xl border border-border bg-overlay backdrop-blur sm:block">
          <IconButton
            label={theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? (
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="10" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M10 1 V3 M10 17 V19 M1 10 H3 M17 10 H19 M3.6 3.6 L5 5 M15 15 L16.4 16.4 M3.6 16.4 L5 15 M15 5 L16.4 3.6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d="M15 12.5 A7 7 0 0 1 7.5 5 A6 6 0 1 0 15 12.5 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </IconButton>
        </div>
      </div>

      <ViewControls
        pitch={pitch}
        onPitch={(p) => mapRef.current?.easeTo({ pitch: p })}
        onZoom={(d) => (d > 0 ? mapRef.current?.zoomIn() : mapRef.current?.zoomOut())}
        onNorth={() => mapRef.current?.easeTo({ bearing: 0 })}
      />

      {guidance && !journeyOpen && !selection && (
        <GuidancePanel guidance={guidance} onEnd={endGuidance} />
      )}
      {networkOpen && !guidance && !journeyOpen && !selection && (
        <NetworkPanel lines={[...linesByName.values()]} onClose={() => setNetworkOpen(false)} />
      )}
      {!networkOpen && !guidance && !journeyOpen && !selection && !nearby && !editingSlot && (
        <HomePanel
          favorites={favorites}
          places={places}
          onPlace={journeyToPlace}
          onEditSlot={setEditingSlot}
          lines={linesByName}
          stationPoints={stationPointsGetter}
          onSearch={openJourney}
          onNetwork={() => setNetworkOpen(true)}
          onStation={goToStation}
          onPosition={showPosition}
        />
      )}
      {editingSlot && !journeyOpen && !selection && (
        <PlaceEditor
          slot={editingSlot}
          current={places[editingSlot]}
          onSave={(t) => saveSlot(editingSlot, t)}
          onClose={() => setEditingSlot(null)}
        />
      )}
      {journeyOpen && !selection && (
        <JourneyPanel
          key={journeyTo.key}
          initialTo={journeyTo.target}
          places={places}
          onToggleSaved={(t) => setPlaces(toggleSaved(t))}
          stationPoints={() => stationPointsRef.current}
          onPreview={previewJourney}
          onStart={startGuidance}
          onPosition={(p) => {
            positionRef.current = p;
            syncUrl();
          }}
          onClose={closeJourney}
        />
      )}
      {nearby && !selection && (
        <NearbyPanel
          state={nearby}
          lines={linesByName}
          onStation={goToStation}
          onRetry={locate}
          onClose={closeNearby}
        />
      )}
      {selection?.kind === 'station' && (
        <StationPanel
          key={selection.id}
          id={selection.id}
          onClose={close}
          onFavoritesChange={() => setFavorites(loadFavorites())}
          onBoard={board}
        />
      )}
      {selection?.kind === 'trip' && (
        <TripPanel
          key={selection.id}
          tripId={selection.id}
          initialDestination={
            loadTrip()?.tripId === selection.id ? (loadTrip()?.destinationId ?? null) : null
          }
          onStation={goToStation}
          onEnd={endTrip}
          onArrived={stopFollow}
        />
      )}
      {selection?.kind === 'vehicle' && (
        <VehiclePanel
          key={selection.id}
          id={selection.id}
          onClose={close}
          onStation={goToStation}
        />
      )}

      <Legend halo={representation === '3d' && zoom >= MESH_MIN_ZOOM} />
      <StatusBar connected={status.connected} text={statusText} />
    </div>
  );
}
