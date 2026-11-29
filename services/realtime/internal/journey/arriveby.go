package journey

import (
	"sort"
	"time"
)

// Recherches au plus pour trouver le départ le plus tardif (quelques ms chacune).
const arriveByBudget = 16

// ArriveBy renvoie des itinéraires qui arrivent au plus tard à deadline, en partant le plus
// tard possible (« arriver avant », F20, ADR 0026).
//
// RAPTOR ne calcule que vers l'avant : on estime la durée minimale en partant largement
// avant, puis on avance de départ en départ tant que l'arrivée tient ; les alternatives
// sont enfin cherchées autour du départ le plus tardif.
func (n *Network) ArriveBy(req Request, deadline int64, times Times) []Journey {
	r := req
	r.Depart = time.Unix(deadline-3*3600, 0)
	first := n.Plan(r, times)
	if len(first) == 0 {
		return []Journey{}
	}
	shortest := int64(1 << 62)
	for _, j := range first {
		shortest = min(shortest, j.Arrive-j.Depart)
	}

	depart := max(deadline-shortest-1800, deadline-3*3600)
	latest := int64(-1)
	var last Journey
	for i := 0; i < arriveByBudget; i++ {
		r.Depart = time.Unix(depart, 0)
		found := false
		for _, j := range n.Plan(r, times) {
			if j.Arrive <= deadline && len(j.Legs) > 0 && j.Depart > latest {
				latest, last, found = j.Depart, j, true
			}
		}
		if !found {
			break
		}
		depart = latest + 60
	}
	if latest < 0 {
		return []Journey{}
	}

	// Alternatives autour du départ le plus tardif (jusqu'à 15 min avant) ; à parcours égal,
	// on garde le départ le plus tardif (les alternatives gardent le plus tôt)
	r.Depart = time.Unix(latest-900, 0)
	bySig := map[string]Journey{signature(last): last}
	order := []string{signature(last)}
	for _, j := range n.Alternatives(r, times) {
		if j.Arrive > deadline {
			continue
		}
		k := signature(j)
		if prev, ok := bySig[k]; !ok {
			order = append(order, k)
			bySig[k] = j
		} else if j.Depart > prev.Depart {
			bySig[k] = j
		}
	}
	out := make([]Journey, 0, len(order))
	for _, k := range order {
		out = append(out, bySig[k])
	}
	sort.SliceStable(out, func(a, b int) bool {
		if out[a].Depart != out[b].Depart {
			return out[a].Depart > out[b].Depart
		}
		return out[a].Arrive < out[b].Arrive
	})
	if len(out) > MaxAlternatives {
		out = out[:MaxAlternatives]
	}
	return out
}
