# 0026. Date et heure du trajet : horizon de 8 jours, « arriver avant » par recherches successives

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0018](0018-moteur-itineraire.md), [ADR 0019](0019-alternatives-et-prix.md)

## Contexte

F20 (PRD) : partir maintenant, à une heure donnée, ou arriver avant une heure, aujourd'hui, demain ou un jour proche. Deux limites du moteur actuel :

- le service temps réel ne garde en mémoire que les courses d'hier et d'aujourd'hui (référentiel reconstruit chaque jour) ; l'API refusait toute heure au-delà de 12 h ;
- RAPTOR calcule vers l'avant (« partir à ») ; « arriver avant » demande l'inverse.

## Options

**Autres jours**

1. Garder plusieurs jours en mémoire en permanence : simple à interroger, mais la mémoire est multipliée (≈ 90 000 courses par jour sur le réseau complet).
2. **Construire à la demande le réseau du jour demandé** depuis le GTFS déjà en mémoire, et le garder en cache (2 jours au plus) : première requête plus lente, puis rapide.

**Arriver avant**

1. RAPTOR à rebours (« rRAPTOR » inverse) : exact, mais un second algorithme à écrire et à tester.
2. **Recherches successives vers l'avant** : estimer la durée minimale, partir de « heure limite − durée − 30 min », avancer de départ en départ tant que l'arrivée tient (16 recherches au plus), puis chercher les alternatives autour du départ le plus tardif.

## Décision

Option 2 dans les deux cas.

- Horizon : de maintenant − 1 h à **8 jours**, validé par l'API et par le service temps réel (`at`, `by=arrive`).
- Jour courant : réseau du jour, horaires estimés quand ils existent. Autres jours : réseau construit depuis le GTFS (`ref.Build`), **horaires théoriques**, signalés comme tels dans l'interface ; cache de 2 jours.
- « Arriver avant » : options triées du départ le plus tardif au plus tôt, toutes arrivant à l'heure ; à parcours égal, le départ le plus tardif est gardé.
- Interface : « Maintenant », « Partir à », « Arriver avant » ; 8 jours (« Aujourd'hui », « Demain », puis la date) ; heure par pas de 15 min ou saisie. Heures de l'appareil, supposé à l'heure de Paris.

## Conséquences

- Positives : aucune mémoire de plus en temps normal ; « arriver avant » sans nouvel algorithme ; même moteur et mêmes labels pour toutes les recherches.
- Négatives : première recherche d'un autre jour plus lente (≈ 1,4 s constatée sur le réseau complet, puis ≈ 0,2 s) ; « arriver avant » coûte jusqu'à une vingtaine de recherches (quelques centaines de millisecondes) ; un appareil réglé sur un autre fuseau décale les heures.
- À revoir si : les temps de réponse dépassent la seconde en charge, ou si un RAPTOR à rebours devient nécessaire (profils, plages horaires).
