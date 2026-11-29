# 0027. Comparaison des itinéraires : frise, prochains départs, filtres

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0019](0019-alternatives-et-prix.md), [ADR 0026](0026-date-heure-et-arriver-avant.md)

## Contexte

F22 (PRD) : comparer les options d'un coup d'œil (frise proportionnelle), savoir quand partent les trains suivants de la même option, et filtrer (moins de marche, sans tram, éviter une ligne). Le moteur sait déjà exclure des lignes (recherche des alternatives, ADR 0019).

## Options

**Prochains départs**

1. Relancer une recherche complète après chaque option : exact pour tout le trajet, mais coûteux (une recherche par option et par départ).
2. **Les courses suivantes du premier train** (même parcours, même gare de montée), avec les horaires estimés : ce que le voyageur regarde en pratique (« si je rate celui-ci ? »), presque gratuit.

**Filtres**

1. Tout filtrer dans le navigateur : impossible pour « sans tram » ou « éviter une ligne » (il faut d'autres itinéraires, pas moins).
2. **Moteur pour ce qui change les itinéraires, navigateur pour l'ordre** : « sans tram » et « éviter une ligne » deviennent des lignes exclues (`exclude`) ; « moins de marche » est un tri local, sans nouvelle requête.

**Frise**

Calculée dans le navigateur à partir des tronçons (`journeySegments`) : marche initiale, trains, correspondances, attentes, marche finale ; segments proportionnels à leur durée, largeur minimale pour rester lisibles.

## Décision

Options 2.

- Moteur : `NextDepartures` (2 départs suivants, parcours indexé par course) ; paramètre `exclude` (60 lignes au plus) au service temps réel.
- API : `without=tram` (modes exclus, pas tous) et `avoid=IDFM:…` (10 lignes au plus, connues) traduits en `exclude` ; réponse enrichie de `next`.
- Web : frise (`JourneyBar`), « Départ dans 4 min · puis 06:38, 06:44 » (heure d'horloge au-delà d'une heure), puces de filtres ; un changement de filtre relance la recherche ; « éviter une ligne » propose les lignes des itinéraires trouvés.

## Conséquences

- Positives : comparaison rapide et lisible ; aucun coût notable pour les prochains départs ; filtres cohérents avec le moteur.
- Négatives : les prochains départs ne garantissent pas les correspondances suivantes ; le tri « moins de marche » ne cherche pas d'itinéraire supplémentaire.
- À revoir si : les voyageurs attendent des « départs suivants » de bout en bout (recherche par plage horaire).
