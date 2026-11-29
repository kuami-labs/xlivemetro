# 0024. Accueil et feuille du bas : hauteurs, position, grand écran

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0021](0021-parcours-mobile-dabord.md)

## Contexte

F19 (PRD) : à l'ouverture, le visiteur doit pouvoir chercher où aller sans perdre la carte vivante. La maquette v0.2 place tout dans une feuille du bas. Trois questions restaient ouvertes : comment la feuille change de hauteur, quand demander la position (pour les gares proches), et ce qu'elle devient sur grand écran.

## Options

**Hauteurs**

1. Glisser au doigt, avec points d'arrêt : naturel, mais un geste à coder soi-même (ou une bibliothèque) et à rendre accessible au clavier et aux lecteurs d'écran.
2. **Une poignée-bouton qui fait passer d'une hauteur à l'autre** (réduite, mi-hauteur, plein écran) : accessible d'emblée, sans dépendance ; le glisser pourra s'ajouter ensuite.

**Position**

1. Demander la position dès l'ouverture : gares proches immédiates, mais une demande d'autorisation sans contexte, souvent refusée, et contraire à l'esprit du projet (aucune donnée sans geste).
2. **Ne jamais demander à l'ouverture** : un bouton « Voir les gares autour de moi » ; si le visiteur a **déjà** autorisé la position (API Permissions : `granted`), elle est utilisée d'office. Dans tous les cas, elle reste sur l'appareil (PRD).

**Grand écran**

1. Une mise en page à part.
2. **La même feuille devient un panneau latéral** de 400 px, à gauche, sous la barre du haut.

## Décision

Option 2 pour les trois.

- `Panel` est la feuille : 36 % ou 58 % de la hauteur d’écran, ou tout l’écran sous la barre du haut sur mobile, poignée-bouton nommée (« Feuille à mi-hauteur : changer la hauteur ») ; panneau latéral de 400 px dès 640 px de large. Tous les panneaux (gare, train, trajet, itinéraire, autour de moi) en profitent.
- L'accueil (`HomePanel`) s'affiche quand rien d'autre n'est ouvert : « Où allez-vous ? », heure de départ, gares favorites, état du réseau en une ligne, gare la plus proche et ses 3 prochains départs.
- La barre de recherche de gare reste en haut (accès direct aux fiches) ; les itinéraires partent de la feuille.

## Conséquences

- Positives : parcours de la maquette sur mobile et grand écran avec un seul composant ; aucune demande de position non sollicitée ; accessible sans geste tactile.
- Négatives : pas encore de glisser au doigt ; la hauteur n'est pas mémorisée d'un panneau à l'autre.
- À revoir si : les tests sur téléphone montrent que la poignée-bouton ne suffit pas (ajouter le glisser, éventuellement avec une bibliothèque, par un ADR).
