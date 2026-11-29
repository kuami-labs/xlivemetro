# 0021. Parcours mobile d'abord et règles de design v0.2

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0016](0016-rendu-3d-et-design.md), [ADR 0017](0017-assistant-de-trajet.md)

## Contexte

La v0.1 a été pensée pour le grand écran : barre d'outils en haut, panneaux à gauche, l'itinéraire comme une fonction parmi d'autres. Or l'usage principal est sur téléphone, en mouvement : chercher où aller, comparer, partir, savoir quand descendre. L'application sera proposée en PWA (ADR 0022), puis en application native (ADR 0023).

Les applications de trajet de référence ont installé un parcours que les voyageurs connaissent : un champ « Où allez-vous ? » en premier, des options comparables d'un coup d'œil, un guidage étape par étape. Nous reprenons ce parcours, pas leur identité (nom, couleurs, illustrations, textes).

Une maquette (7 écrans, thèmes sombre et clair) a été validée le 2026-11-29 après deux tours de retours : boutons homogènes, heure de départ visible, frises d'itinéraire, prochains départs, filtres, guidage réglable, alerte de descente moderne, style plus chaleureux, texte plus grand.

## Options

1. **Garder la v0.1 et l'adapter au mobile** (panneaux en bas d'écran) : peu de travail, mais le parcours reste celui d'un outil de bureau.
2. **Carte + feuille du bas** : la carte vivante reste en fond ; une feuille glissable (3 hauteurs) porte la recherche, les lieux, les gares proches ; chaque étape du parcours est un état de cette feuille ; sur grand écran, la feuille devient un panneau latéral.
3. **Liste d'abord, carte en onglet** : parcours classique d'application de trajet, mais la carte vivante, notre point fort, passe au second plan.

## Décision

Option 2, avec les règles de design v0.2 (détail dans `DESIGN.md`) :

- **Couleurs plus chaudes** : fonds bleu nuit (sombre) et blanc cassé (clair), accent cyan conservé ; couleurs de sens : chaud (perturbations, retards), vert (trafic normal), violet (conseils). Couleurs des lignes IDFM inchangées ; le rouge pur leur est réservé.
- **Texte plus grand** : 16 px courant, 13 px minimum, chiffres en JetBrains Mono tabulaires.
- **Boutons** : principal 56 px (un par écran), secondaire 52 px, puces 40 px, icônes 48 px nommées ; cibles ≥ 44 px ; libellés courts, gras, jamais tronqués.
- **Alertes** : perturbation sur fond chaud doux ; descente en grande carte pleine, sans triangle d'avertissement ni bandeau rouge.
- **Labels d'itinéraire** colorés par sens, le texte portant toujours l'information.
- **Conseil de voiture** (F26) : prévu dans le parcours mais **masqué** tant qu'aucune source fiable n'existe ; le GTFS et SIRI Lite que nous utilisons ne le contiennent pas.

## Conséquences

- Positives : parcours familier et rapide sur téléphone ; la carte vivante reste visible ; une seule structure pour mobile et grand écran ; base de la PWA et de l'app native.
- Négatives : refonte large du front (nouvelle structure, nouveaux composants, jetons modifiés) ; « arriver avant » et les filtres demandent des évolutions du moteur d'itinéraire ; les captures et la documentation sont à refaire.
- À revoir si : les tests sur téléphone montrent que la feuille gêne la lecture de la carte, ou qu'une source du conseil de voiture devient disponible.
