package journey

import "sort"

// NextDepartures complète chaque itinéraire avec les départs suivants de son premier train
// (même parcours, même gare de montée), horaires estimés compris (F22, ADR 0027).
func (n *Network) NextDepartures(js []Journey, times Times, count int) {
	for i := range js {
		js[i].Next = n.nextAfter(js[i], times, count)
	}
}

func (n *Network) nextAfter(j Journey, times Times, count int) []int64 {
	for _, l := range j.Legs {
		if l.Walk {
			continue
		}
		pi, ok := n.byTrip[l.TripKey]
		if !ok {
			return nil
		}
		p := &n.patterns[pi]
		board := -1
		for k, s := range p.stops {
			if s == l.From {
				board = k
				break
			}
		}
		if board < 0 {
			return nil
		}
		// Courses triées par départ théorique : on part 30 min avant (retards), et on s'arrête
		// une heure après le départ choisi
		lo := sort.Search(len(p.trips), func(k int) bool { return p.trips[k].Calls[board].Dep >= l.Dep-1800 })
		var deps []int64
		for k := lo; k < len(p.trips) && p.trips[k].Calls[board].Dep <= l.Dep+3600; k++ {
			_, dep, _ := times(p.trips[k])
			if dep[board] > l.Dep {
				deps = append(deps, dep[board])
			}
		}
		sort.Slice(deps, func(a, b int) bool { return deps[a] < deps[b] })
		if len(deps) > count {
			deps = deps[:count]
		}
		return deps
	}
	return nil
}
