# 0025. Lieux enregistrés : dans le navigateur, adresses avec leurs coordonnées

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0020](0020-geocodage-adresse.md), [ADR 0024](0024-accueil-et-feuille.md)

## Contexte

F21 (PRD) : le visiteur enregistre Maison, Travail et des lieux favoris pour y aller en un geste. Une adresse de domicile ou de travail est une donnée personnelle sensible ; le projet n'a ni compte ni stockage côté serveur (CLAUDE.md, « aucune donnée personnelle des visiteurs »).

## Options

1. **Côté serveur avec un compte** : synchronisation entre appareils, mais comptes, authentification et données personnelles à protéger : hors périmètre.
2. **Dans le navigateur, adresse en texte** : simple, mais chaque trajet renverrait l'adresse au géocodage de l'IGN (ADR 0020).
3. **Dans le navigateur, adresse avec ses coordonnées** : géocodée une seule fois, au moment de l'enregistrer ; ensuite plus rien ne part vers le géocodeur.

## Décision

Option 3.

- `localStorage` (`xlivemetro:lieux`) : Maison, Travail (une gare ou une adresse chacun) et jusqu'à 20 adresses favorites ; les gares favorites restent dans `xlivemetro:favoris` (F8). Contenu relu et validé (types, coordonnées plausibles) : un stockage modifié ou corrompu est ignoré.
- Un trajet vers un lieu enregistré calcule les gares proches de l'adresse dans le navigateur (comme F17) : seuls des identifiants de gares et des durées partent à `/journeys`.
- La durée affichée sur les raccourcis n'est calculée que si la position est déjà connue (geste ou autorisation accordée, ADR 0024) : aucune demande de position pour l'afficher.
- Toucher un raccourci lance l'itinéraire depuis ma position : c'est un geste du visiteur, la demande de position est donc légitime.

## Conséquences

- Positives : aucun compte ; aucune adresse conservée hors de l'appareil ; une adresse enregistrée n'est géocodée qu'une fois.
- Négatives : pas de synchronisation entre appareils ; effacer les données du navigateur efface les lieux.
- À revoir si : des comptes apparaissent (nouvel ADR de confidentialité), ou si l'application native (ADR 0023) a besoin d'un autre stockage.
