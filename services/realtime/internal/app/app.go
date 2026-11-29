// Package app assemble le service temps réel : référentiel, source, ingestion, positions, diffusion.
package app

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/kuami-labs/xlivemetro/services/realtime/internal/feed"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/gtfs"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/hub"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/journey"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/position"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/ref"
	"github.com/kuami-labs/xlivemetro/services/realtime/internal/siri"
)

// Config règle les cadences.
type Config struct {
	FeedInterval     time.Duration // appel de la source (30 s minimum avec PRIM)
	Tick             time.Duration // calcul et diffusion des positions
	MessagesInterval time.Duration // messages de perturbation (2 min)
}

// App est le service en fonctionnement.
type App struct {
	cfg    Config
	feed   *gtfs.Feed
	source feed.Source
	// Messages de perturbation (SIRI Lite General Message) ; nil = aucun
	Messages feed.Source
	engine   *position.Engine
	network  atomic.Pointer[journey.Network] // moteur d'itinéraire du jour (ADR 0018)
	Hub      *hub.Hub
	now      func() time.Time

	mu        sync.Mutex
	day       string
	lastCycle time.Time
	lastErr   string
	matched   int
	disrupts  []siri.Disruption

	// Réseaux d'autres jours (horaires théoriques), construits à la demande (ADR 0026)
	netMu    sync.Mutex
	dayNets  map[string]*journey.Network
	dayOrder []string
}

// Jours d'avance pour les itinéraires et réseaux d'autres jours gardés en mémoire (ADR 0026).
const (
	horizonDays = 8
	keptDays    = 2
)

// networkFor renvoie le moteur d'itinéraire du jour de t : celui du jour courant (temps réel
// compris), sinon un réseau construit depuis le GTFS et gardé en cache.
func (a *App) networkFor(t time.Time) *journey.Network {
	d := dayOf(t)
	a.mu.Lock()
	cur := a.day
	a.mu.Unlock()
	if d == cur {
		return a.network.Load()
	}
	a.netMu.Lock()
	defer a.netMu.Unlock()
	if n, ok := a.dayNets[d]; ok {
		return n
	}
	start := time.Now()
	n := journey.NewNetwork(ref.Build(a.feed, t))
	if a.dayNets == nil {
		a.dayNets = map[string]*journey.Network{}
	}
	a.dayNets[d] = n
	a.dayOrder = append(a.dayOrder, d)
	if len(a.dayOrder) > keptDays {
		delete(a.dayNets, a.dayOrder[0])
		a.dayOrder = a.dayOrder[1:]
	}
	slog.Info("réseau d'un autre jour construit", "jour", d, "durée", time.Since(start).Round(time.Millisecond))
	return n
}

// New prépare le service. Le flux synthétique suit automatiquement le référentiel du jour.
func New(cfg Config, f *gtfs.Feed, src feed.Source, h *hub.Hub, now func() time.Time) *App {
	t := now()
	r := ref.Build(f, t)
	if s, ok := src.(*feed.Synthetic); ok {
		s.SetRef(r)
	}
	a := &App{cfg: cfg, feed: f, source: src, engine: position.New(r), Hub: h, now: now, day: dayOf(t)}
	a.network.Store(journey.NewNetwork(r))
	return a
}

func dayOf(t time.Time) string { return t.In(ref.Paris).Format("2006-01-02") }

// Run lance les deux boucles jusqu'à l'annulation du contexte.
func (a *App) Run(ctx context.Context) {
	a.Cycle(ctx)
	a.Tick()
	a.Disruptions(ctx)
	msgEvery := a.cfg.MessagesInterval
	if msgEvery <= 0 {
		msgEvery = 2 * time.Minute
	}
	feedT := time.NewTicker(a.cfg.FeedInterval)
	tickT := time.NewTicker(a.cfg.Tick)
	msgT := time.NewTicker(msgEvery)
	defer feedT.Stop()
	defer tickT.Stop()
	defer msgT.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-feedT.C:
			a.Cycle(ctx)
		case <-tickT.C:
			a.Tick()
		case <-msgT.C:
			a.Disruptions(ctx)
		}
	}
}

// Cycle interroge la source et intègre les horaires estimés.
func (a *App) Cycle(ctx context.Context) {
	now := a.now()
	a.rollDay(now)
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	b, err := a.source.Fetch(ctx, now)
	if err == nil {
		var js []siri.EstimatedVehicleJourney
		if js, err = siri.Decode(b); err == nil {
			st := a.engine.Apply(js, now)
			a.mu.Lock()
			a.lastCycle, a.lastErr, a.matched = now, "", st.Matched
			a.mu.Unlock()
			slog.Info("cycle", "source", a.source.Name(), "courses", st.Journeys, "rapprochées", st.Matched)
			return
		}
	}
	var rl *feed.RateLimitError
	if errors.As(err, &rl) {
		slog.Warn("quota PRIM", "retry_after", rl.RetryAfter)
	} else {
		slog.Error("cycle échoué", "source", a.source.Name(), "err", err)
	}
	a.mu.Lock()
	a.lastErr = err.Error()
	a.mu.Unlock()
}

// Disruptions met à jour les messages de perturbation. En cas d'erreur, les derniers
// messages connus sont gardés.
func (a *App) Disruptions(ctx context.Context) {
	if a.Messages == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	now := a.now()
	b, err := a.Messages.Fetch(ctx, now)
	if err != nil {
		slog.Error("messages de perturbation", "err", err)
		return
	}
	routes := map[string]bool{}
	for _, r := range a.feed.Routes {
		routes[r.ID] = true
	}
	ds, err := siri.DecodeMessages(b, now, func(id string) bool { return routes[id] })
	if err != nil {
		slog.Error("messages de perturbation", "err", err)
		return
	}
	a.mu.Lock()
	a.disrupts = ds
	a.mu.Unlock()
}

// rollDay reconstruit le référentiel au changement de jour (heure de Paris).
func (a *App) rollDay(now time.Time) {
	d := dayOf(now)
	a.mu.Lock()
	same := d == a.day
	a.day = d
	a.mu.Unlock()
	if same {
		return
	}
	r := ref.Build(a.feed, now)
	a.engine.SetRef(r)
	a.network.Store(journey.NewNetwork(r))
	if s, ok := a.source.(*feed.Synthetic); ok {
		s.SetRef(r)
	}
	slog.Info("référentiel du jour reconstruit", "jour", d, "courses", len(r.Trips))
}

// Tick calcule les positions et les diffuse.
func (a *App) Tick() {
	now := a.now()
	a.mu.Lock()
	data := a.lastCycle
	a.mu.Unlock()
	a.Hub.Update(a.engine.Compute(now), now, data)
}

// Health est la réponse de GET /health.
type Health struct {
	Status        string  `json:"status"`
	Source        string  `json:"source"`
	LastCycleAgeS float64 `json:"last_cycle_age_s"`
	Matched       int     `json:"matched"`
	Vehicles      int     `json:"vehicles"`
	Clients       int     `json:"clients"`
	LastError     string  `json:"last_error,omitempty"`
}

// Routes renvoie les routes HTTP du service.
func (a *App) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		a.mu.Lock()
		h := Health{Status: "ok", Source: a.source.Name(), Matched: a.matched, LastError: a.lastErr, LastCycleAgeS: -1}
		if !a.lastCycle.IsZero() {
			h.LastCycleAgeS = a.now().Sub(a.lastCycle).Round(time.Second).Seconds()
		}
		a.mu.Unlock()
		h.Clients, h.Vehicles = a.Hub.Stats()
		// Données trop anciennes : dégradé, mais le service répond (dernier état servi)
		if h.LastCycleAgeS < 0 || h.LastCycleAgeS > 3*a.cfg.FeedInterval.Seconds() {
			h.Status = "degraded"
		}
		writeJSON(w, h)
	})
	mux.Handle("GET /ws", a.Hub)
	// Utilisé par l'API (fiche d'un train) ; à garder sur le réseau interne
	mux.HandleFunc("GET /vehicles/{id}", func(w http.ResponseWriter, r *http.Request) {
		v, ok := a.Hub.Vehicle(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		writeJSON(w, map[string]any{
			"id": v.Id, "route_id": v.RouteId, "lat": v.Lat, "lon": v.Lon, "bearing": v.Bearing,
			"speed": v.Speed, "delay": v.Delay, "at_stop": v.AtStop, "theoretical": v.Theoretical,
			"next_stop_id": v.NextStopId, "headsign": v.Headsign,
		})
	})
	// Prochains départs : GET /departures?stops=IDFM:1,IDFM:2&limit=10 (pour l'API)
	mux.HandleFunc("GET /departures", func(w http.ResponseWriter, r *http.Request) {
		ids := strings.Split(r.URL.Query().Get("stops"), ",")
		if len(ids) == 0 || len(ids) > 50 || ids[0] == "" {
			http.Error(w, "paramètre stops invalide", http.StatusBadRequest)
			return
		}
		limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
		if err != nil || limit < 1 || limit > 50 {
			limit = 10
		}
		set := make(map[string]bool, len(ids))
		for _, id := range ids {
			set[id] = true
		}
		writeJSON(w, a.engine.Departures(set, a.now(), 90*time.Minute, limit))
	})
	// Perturbations en cours : GET /disruptions?line=IDFM:C01742 (pour l'API)
	mux.HandleFunc("GET /disruptions", func(w http.ResponseWriter, r *http.Request) {
		line := r.URL.Query().Get("line")
		a.mu.Lock()
		out := make([]siri.Disruption, 0, len(a.disrupts))
		for _, d := range a.disrupts {
			if line == "" || slices.Contains(d.LineIDs, line) {
				out = append(out, d)
			}
		}
		a.mu.Unlock()
		writeJSON(w, out)
	})
	// Itinéraires : GET /journeys?from=IDFM:1~120,IDFM:2~300&to=IDFM:9~0&at=<unix>&by=arrive
	// (arrêt~secondes de marche ; jamais de coordonnées, PRD) ; by=arrive : arriver avant at
	mux.HandleFunc("GET /journeys", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		from, err1 := parsePoints(q.Get("from"))
		to, err2 := parsePoints(q.Get("to"))
		if err1 != nil || err2 != nil {
			http.Error(w, "paramètres from et to invalides", http.StatusBadRequest)
			return
		}
		by := q.Get("by")
		if by != "" && by != "depart" && by != "arrive" {
			http.Error(w, "paramètre by invalide", http.StatusBadRequest)
			return
		}
		now := a.now()
		at := now
		if v := q.Get("at"); v != "" {
			sec, err := strconv.ParseInt(v, 10, 64)
			if err != nil || sec < now.Unix()-3600 || sec > now.Unix()+horizonDays*24*3600 {
				http.Error(w, "paramètre at invalide", http.StatusBadRequest)
				return
			}
			at = time.Unix(sec, 0)
		}
		exclude, err := parseRoutes(q.Get("exclude"))
		if err != nil {
			http.Error(w, "paramètre exclude invalide", http.StatusBadRequest)
			return
		}
		times := func(t *ref.Trip) ([]int64, []int64, bool) { return a.engine.TripTimes(t, now) }
		net := a.networkFor(at)
		req := journey.Request{From: from, To: to, Depart: at, ExcludeRoutes: exclude}
		var js []journey.Journey
		if by == "arrive" {
			js = net.ArriveBy(req, at.Unix(), times)
		} else {
			js = net.Alternatives(req, times)
		}
		net.NextDepartures(js, times, 2)
		if js == nil {
			js = []journey.Journey{}
		}
		writeJSON(w, js)
	})
	// Passages restants d'un train : GET /trips/{id}/calls
	mux.HandleFunc("GET /trips/{id}/calls", func(w http.ResponseWriter, r *http.Request) {
		calls, ok := a.engine.Calls(r.PathValue("id"), a.now())
		if !ok {
			http.NotFound(w, r)
			return
		}
		writeJSON(w, calls)
	})
	return mux
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

// parseRoutes lit « IDFM:C01742,IDFM:C01371 » : lignes à ne pas emprunter (60 au plus, ADR 0027).
func parseRoutes(v string) (map[string]bool, error) {
	if v == "" {
		return nil, nil
	}
	parts := strings.Split(v, ",")
	if len(parts) > 60 {
		return nil, errors.New("trop de lignes")
	}
	out := make(map[string]bool, len(parts))
	for _, p := range parts {
		if !strings.HasPrefix(p, "IDFM:") || len(p) > 50 {
			return nil, errors.New("ligne invalide")
		}
		out[p] = true
	}
	return out, nil
}

// parsePoints lit « arrêt~secondes,arrêt~secondes » (20 points au plus, marche ≤ 1 h).
func parsePoints(v string) ([]journey.Point, error) {
	parts := strings.Split(v, ",")
	if v == "" || len(parts) > 20 {
		return nil, errors.New("liste de points invalide")
	}
	out := make([]journey.Point, 0, len(parts))
	for _, p := range parts {
		stop, sec, ok := strings.Cut(p, "~")
		if !ok {
			sec = "0"
		}
		n, err := strconv.ParseInt(sec, 10, 64)
		if err != nil || n < 0 || n > 3600 || !strings.HasPrefix(stop, "IDFM:") {
			return nil, errors.New("point invalide")
		}
		out = append(out, journey.Point{Stop: stop, WalkSec: n})
	}
	return out, nil
}
