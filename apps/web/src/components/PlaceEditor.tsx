'use client';

import { useState } from 'react';
import type { Place, Station } from '@/lib/api';
import { placeName, type PlaceSlot, type PlaceTarget } from '@/lib/places';
import AddressPicker from './AddressPicker';
import Button from './Button';
import Chip from './Chip';
import Panel from './Panel';
import StationPicker from './StationPicker';

const TITLES: Record<PlaceSlot, string> = { home: 'Maison', work: 'Travail' };

/** Définir Maison ou Travail (F21) : une gare ou une adresse, gardée dans le navigateur. */
export default function PlaceEditor({
  slot,
  current,
  onSave,
  onClose,
}: {
  slot: PlaceSlot;
  current: PlaceTarget | null;
  onSave: (t: PlaceTarget | null) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<'address' | 'station'>(current?.type ?? 'address');
  const [address, setAddress] = useState<Place | null>(
    current?.type === 'address'
      ? { label: current.label, lat: current.lat, lon: current.lon }
      : null,
  );
  const [station, setStation] = useState<Station | null>(
    current?.type === 'station'
      ? { id: current.id, name: current.name, lat: current.lat, lon: current.lon, lines: [] }
      : null,
  );

  const target: PlaceTarget | null =
    kind === 'address'
      ? address && { type: 'address', ...address }
      : station && {
          type: 'station',
          id: station.id,
          name: station.name,
          lat: station.lat,
          lon: station.lon,
        };

  return (
    <Panel
      onClose={onClose}
      initialSize="full"
      title={<h2 className="text-2xl leading-tight font-extrabold">{TITLES[slot]}</h2>}
    >
      <div className="flex flex-col gap-4">
        {current && (
          <p className="text-[15px] text-text-2">
            Actuellement : <b className="text-text">{placeName(current)}</b>
          </p>
        )}
        <div role="group" aria-label="Type de lieu" className="flex gap-2">
          <Chip pressed={kind === 'address'} onClick={() => setKind('address')}>
            Une adresse
          </Chip>
          <Chip pressed={kind === 'station'} onClick={() => setKind('station')}>
            Une gare
          </Chip>
        </div>
        {kind === 'address' ? (
          <AddressPicker label="Adresse" value={address} onChange={setAddress} />
        ) : (
          <StationPicker
            label="Gare"
            placeholder="Rechercher une gare"
            value={station}
            onChange={setStation}
          />
        )}
        <p className="text-[13px] text-muted">Gardé sur cet appareil seulement, sans compte.</p>
        <Button disabled={!target} onClick={() => target && onSave(target)}>
          Enregistrer
        </Button>
        {current && (
          <Button variant="ghost" onClick={() => onSave(null)}>
            Effacer {TITLES[slot]}
          </Button>
        )}
      </div>
    </Panel>
  );
}
