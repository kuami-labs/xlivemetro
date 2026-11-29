package journey

import (
	"testing"
	"time"
)

func TestNextDepartures(t *testing.T) {
	n := network()
	js := n.Plan(Request{From: []Point{{Stop: "A"}}, To: []Point{{Stop: "C"}}, Depart: time.Unix(at(0), 0)}, theoretical)
	n.NextDepartures(js, theoretical, 2)
	// Le direct L1-a (8:05) : le suivant du même parcours part de A à 8:15 (L1-b)
	var direct Journey
	for _, j := range js {
		if j.Legs[0].TripKey == "L1-a" {
			direct = j
		}
	}
	if len(direct.Next) != 1 || direct.Next[0] != at(15) {
		t.Fatalf("prochains départs du direct : %v", direct.Next)
	}
	// L2 n'a qu'une course : aucun départ suivant
	if js[0].Legs[0].TripKey != "L2-a" || len(js[0].Next) != 0 {
		t.Errorf("L2 : %+v", js[0].Next)
	}
}
