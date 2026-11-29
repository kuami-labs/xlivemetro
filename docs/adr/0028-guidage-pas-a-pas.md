# 0028. Guidage pas à pas : étapes de l'itinéraire, heure puis suivi en direct

- Statut : acceptée
- Date : 2026-11-29
- Décideurs : Kuami (mainteneur)
- Suite de : [ADR 0017](0017-assistant-de-trajet.md), [ADR 0021](0021-parcours-mobile-dabord.md)

## Contexte

F23 (PRD) : une fois parti, le voyageur doit savoir à chaque instant quoi faire (marcher, attendre, monter, descendre, changer), avec une alerte de descente nette. La v0.1 ne suivait qu'un train (« Je suis dans ce train », F15/F16), sans la marche ni les correspondances. Il n'y a pas de GPS fiable en souterrain (ADR 0017) : on ne peut pas savoir où est le voyageur.

## Options

1. **Déduire l'étape de la position** du voyageur : impossible en souterrain, et contraire à l'esprit du projet (position seulement sur geste).
2. **Déduire l'étape de l'heure** (horaires de l'itinéraire), **corrigée par le suivi en direct du train** pendant l'attente et à bord, avec des boutons pour avancer ou reculer si le voyageur est en avance ou en retard.

## Décision

Option 2.

- Étapes : marche vers la gare, attente du train, à bord, correspondance à pied, marche finale, arrivée (`lib/guidance.ts`, testé).
- Étape en cours : la première non terminée à l'heure actuelle ; « Étape précédente / suivante » la choisissent à la main, « Revenir à l'étape en cours » rend la main à l'heure.
- À bord : arrêts restants comptés depuis la gare de montée, retard du train, à partir de `/trips/:id` (seul identifiant envoyé au serveur), rafraîchi toutes les 15 s.
- **Alerte de descente** : grande carte pleine à l'accent (« Descendez · gare · dans 1 min ») quand le train est au prochain arrêt de la descente, ou à moins d'une minute de l'heure prévue sans suivi ; notification du navigateur si elle a été autorisée (demande faite au moment de « Démarrer », un geste du visiteur) ; « Je suis descendu » passe à l'étape suivante, « Je reste à bord » la referme.
- Le guidage reste dans l'onglet (`sessionStorage`) : un rechargement le retrouve, avec son tracé sur la carte.
- « Je suis dans ce train » depuis la fiche d'une gare reste disponible pour suivre un train seul.

## Conséquences

- Positives : guidage de bout en bout sans position ; alerte lisible ; reprise après rechargement.
- Négatives : en cas de retard non annoncé ou de train manqué, l'étape choisie par l'heure peut être fausse (boutons pour corriger) ; pas de rappel application fermée (ADR 0022).
- À revoir si : une source de position fiable en souterrain apparaît, ou si l'application native permet des rappels en arrière-plan.
