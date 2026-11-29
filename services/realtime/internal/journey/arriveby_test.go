package journey

import (
	"testing"
	"time"
)

func TestArriveBy(t *testing.T) {
	n := network()
	req := Request{From: []Point{{Stop: "A"}}, To: []Point{{Stop: "C"}}, Depart: time.Unix(at(0), 0)}

	// Arriver avant 8:45 : L2-a (départ 8:06, arrivée 8:25) part plus tard que L1-a (8:05)
	js := n.ArriveBy(req, at(45), theoretical)
	if len(js) == 0 || js[0].Legs[0].TripKey != "L2-a" {
		t.Fatalf("arriver avant 8:45 : %+v", js)
	}
	for _, j := range js {
		if j.Arrive > at(45) {
			t.Errorf("arrivée après l'heure limite : %+v", j)
		}
	}

	// Arriver avant 8:55 : L1-b (départ 8:15, arrivée 8:50) est le départ le plus tardif
	js = n.ArriveBy(req, at(55), theoretical)
	if len(js) == 0 || js[0].Legs[0].TripKey != "L1-b" {
		t.Fatalf("arriver avant 8:55 : %+v", js)
	}

	// Trop tôt : aucun trajet n'arrive avant 8:20
	if js := n.ArriveBy(req, at(20), theoretical); len(js) != 0 {
		t.Fatalf("aucun trajet attendu : %+v", js)
	}
}
