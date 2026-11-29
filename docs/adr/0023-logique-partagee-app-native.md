# 0023. Préparer l'application native : logique métier partagée, techno choisie plus tard

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0022](0022-pwa.md)

## Contexte

Après la PWA, XLiveMetro doit exister en application mobile native multiplateforme (iOS, Android). Les candidats (React Native avec Expo, Capacitor, d'autres) évoluent vite, et le choix dépend de ce que la PWA aura appris (carte 3D, notifications, usage hors ligne). Le choisir aujourd'hui figerait une version qui sera dépassée au moment de s'y mettre (règle du projet : dernière version stable, vérifiée au moment de l'installation).

Une partie du code web est de la logique pure, sans interface : gares proches et temps de marche, résumé et labels d'itinéraire, emprise, prix affiché, formats d'heure, préférences.

## Options

1. **Choisir la techno native maintenant** : cadre clair, mais versions et choix prématurés.
2. **Ne rien préparer** : la future application recopierait la logique, avec des écarts de comportement.
3. **Sortir la logique pure dans `packages/shared`** (TypeScript sans dépendance au DOM ni à React), testée, utilisée par le web aujourd'hui et par l'application native demain ; techno native choisie par un ADR au démarrage de ce chantier.

## Décision

Option 3.

- Ce qui va dans `packages/shared` : calculs et formats sans interface (gares proches, temps de marche, labels et résumés d'itinéraire, emprise, formats d'heure et de prix, types de l'API publique).
- Ce qui reste dans `apps/web` : composants, carte, service worker, stockage du navigateur.
- Règle : aucune dépendance au DOM, à React ou à Next.js dans `packages/shared` ; tests unitaires obligatoires.
- L'API publique reste le seul point d'entrée des clients (web, MCP, future application).
- Le choix de la techno native fera l'objet d'un ADR dédié, avec les versions vérifiées à ce moment-là.

## Conséquences

- Positives : une seule implémentation des règles métier ; future application plus rapide à écrire ; pas de choix prématuré.
- Négatives : un déplacement de code à faire et à maintenir ; vigilance pour ne pas y faire entrer de code lié au navigateur.
- À revoir si : la techno choisie ne peut pas consommer un package TypeScript du monorepo.
