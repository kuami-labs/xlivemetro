# XLiveMetro

**Le réseau ferré d'Île-de-France, vivant, en 3D et en temps réel.** Tous les métros, RER et trams se déplacent sur une carte 3D, avec leurs retards et les perturbations ; un assistant de trajet, pensé d'abord pour le téléphone, vous dit où aller, compare les itinéraires et vous guide étape par étape jusqu'à la descente. Installable comme une application (PWA). Un serveur [MCP](https://modelcontextprotocol.io) permet aussi d'interroger le réseau depuis un assistant IA.

[![CI](https://github.com/kuami-labs/xlivemetro/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/kuami-labs/xlivemetro/actions/workflows/ci.yml)
[![Licence : AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue)](LICENSE)

![La carte : lignes aux couleurs officielles, gares et trains en mouvement, retards en couleur](docs/images/carte.jpg)

> Positions et horaires **estimés** à partir des données ouvertes d'Île-de-France Mobilités : IDFM ne publie pas la position GPS de la plupart des trains (voir [Limites](#limites)).

## Ce que fait l'application

**La carte en direct**

- Carte 3D (MapLibre + deck.gl) : lignes aux couleurs officielles, gares, bâtiments, thème sombre ou clair.
- Trains en mouvement à 60 images/s, positions estimées le long des tracés et rafraîchies toutes les 30 s ; retard en couleur ; trois représentations (pastilles, flèches, rames 3D).
- Fiche d'une gare (prochains départs, attente, retard), fiche d'un train avec caméra qui le suit, perturbations officielles par ligne.
- Recherche floue de gare, filtre par mode, gares favorites (dans le navigateur, sans compte), liens partageables.

**L'assistant de trajet (mobile d'abord)**

- **Accueil « Où allez-vous ? »** : la carte en fond, une feuille du bas à trois hauteurs avec la recherche, l'heure de départ, Maison et Travail, l'état du réseau et la gare la plus proche avec ses départs.
- **Lieux enregistrés** : Maison, Travail et adresses favorites, gardés dans le navigateur, avec la durée du trajet.
- **Itinéraires** métro / RER / tram depuis une gare ou votre position, vers une gare ou une **adresse**, **maintenant, à une heure donnée ou pour arriver avant une heure**, jusqu'à 8 jours à l'avance : jusqu'à 5 options avec des alternatives par d'autres lignes, des labels, une **frise** proportionnelle, les **prochains départs** de chaque option, la marche et un **prix estimé** ; filtres moins de marche, sans tram, éviter une ligne. Moteur RAPTOR en Go, retards connus pris en compte.
- **Sur la carte**, seul l'itinéraire choisi reste affiché : son tracé, ses gares et les trains de ses lignes.
- **Guidage pas à pas « En route »** : étape en cours, compte à rebours, arrêts restants du train suivi en direct, puis une **alerte de descente** en grand (et une notification si vous l'autorisez).
- **État du réseau** : lignes perturbées avec le message officiel, et les autres.
- **Application installable** : ouverture sans réseau, lignes et gares disponibles hors ligne.

![Itinéraires Nation → La Défense : labels, frise proportionnelle, prochains départs et prix ; seul le trajet choisi sur la carte](docs/images/itineraires-v02.jpg)

<img src="docs/images/guidage-mobile.png" width="300" alt="Guidage pas à pas sur téléphone : étape en cours, compte à rebours, étape suivante">

**Le serveur MCP** (bonus) : « Mon RER B est-il à l'heure ? », « Prochains départs à Châtelet ? ». Cinq outils en lecture seule, avec un lien vers la carte : voir [apps/mcp](apps/mcp/README.md).

## Confidentialité

- **Votre position ne quitte jamais le navigateur.** Les gares proches sont calculées sur l'appareil ; seuls des identifiants de gares et des temps de marche sont envoyés au serveur. Elle n'est jamais mise dans l'URL.
- Une **adresse** tapée comme destination est relayée par notre API au service d'adresses de l'État (IGN), qui ne voit pas votre adresse IP ; elle n'est ni conservée ni journalisée ([ADR 0020](docs/adr/0020-geocodage-adresse.md)).
- Aucun compte, aucun traceur : favoris, lieux enregistrés (Maison, Travail) et guidage en cours restent dans votre navigateur.
- Hors ligne, rien de temps réel ni de personnel n'est mis en cache ([ADR 0022](docs/adr/0022-pwa.md)).

## Démarrer

Prérequis : Docker et VS Code avec l'extension **Dev Containers** (tout le reste vit dans le conteneur). Sous Windows, clonez le projet dans WSL 2.

```bash
git clone git@github.com:kuami-labs/xlivemetro.git
```

Ouvrez le dossier dans VS Code, puis **Dev Containers: Reopen in Container**. Dans le terminal du conteneur :

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

| Service    | Adresse                      |
| ---------- | ---------------------------- |
| Carte      | http://localhost:3000        |
| API        | http://localhost:4000/health |
| Temps réel | http://localhost:4100/health |

**Aucune clé n'est nécessaire** : sans clé PRIM, le service temps réel génère un flux synthétique à partir des horaires ([ADR 0011](docs/adr/0011-rejeu-synthetique.md)). Pour le réseau complet, `pnpm gtfs:import` importe le GTFS d'IDFM ; pour les données réelles, ajoutez une clé PRIM dans `.env` ([guide](docs/06-ENVIRONNEMENT.md#la-clé-prim-optionnelle)).

Détails, dépannage et commandes : [docs/06-ENVIRONNEMENT.md](docs/06-ENVIRONNEMENT.md).

## Architecture

```
Navigateur (Next.js, MapLibre, deck.gl)
   │  REST (référentiel, départs, itinéraires, adresses)      │  WebSocket binaire (Protocol Buffers)
   ▼                                                          ▼
API NestJS ──── réseau interne ────►  Service temps réel Go  ◄── PRIM (SIRI Lite), une seule ingestion
   │                                    positions estimées, itinéraires RAPTOR
   ▼
PostgreSQL + PostGIS (référentiel GTFS IDFM)

Serveur MCP (stdio) ──► API publique
```

| Partie              | Technologies                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `apps/web`          | Next.js, React, Tailwind, MapLibre GL JS, deck.gl                   |
| `apps/api`          | NestJS, Prisma                                                      |
| `services/realtime` | Go : ingestion SIRI Lite, positions, WebSocket, moteur d'itinéraire |
| `apps/mcp`          | SDK MCP officiel, transport stdio                                   |
| Données             | PostgreSQL + PostGIS, GTFS et SIRI Lite d'Île-de-France Mobilités   |
| Outillage           | pnpm, Turborepo, dev container, GitHub Actions                      |

## Limites

- **Positions estimées** : horaires et retards temps réel, interpolés le long du tracé. L'interface le dit partout.
- **Métro, RER et tram seulement** : sans bus ni Transilien, certains itinéraires de banlieue sont absents ; l'application le dit au lieu d'inventer un trajet.
- **Prix estimés** en tickets à l'unité plein tarif (tarifs IDFM 2026) ; forfaits Navigo non pris en compte.
- **Version 0.2** : pas encore d'instance publique ni de paquet npm pour le MCP ; l'ingestion PRIM réelle attend une clé ([suivi](https://github.com/kuami-labs/xlivemetro/issues)).
- **Hors ligne** : l'interface, les lignes et les gares s'ouvrent sans réseau ; le fond de carte, les positions et les départs demandent une connexion. Pas de rappel application fermée (pas de notifications push).
- **Guidage** : l'étape en cours se déduit de l'heure et du train suivi (pas de position en souterrain) ; des boutons permettent de la corriger. Le conseil de voiture attend une source de données.

## Documentation

| Sujet                                   | Document                                             |
| --------------------------------------- | ---------------------------------------------------- |
| Produit, fonctionnalités, plan          | [docs/01-PRD.md](docs/01-PRD.md)                     |
| Stack et structure                      | [docs/02-STACK.md](docs/02-STACK.md)                 |
| Backend : temps réel, API, MCP          | [docs/03-BACKEND.md](docs/03-BACKEND.md)             |
| Frontend : carte, couches, performances | [docs/04-FRONTEND.md](docs/04-FRONTEND.md)           |
| Base de données                         | [docs/05-DATABASE.md](docs/05-DATABASE.md)           |
| Environnement de développement          | [docs/06-ENVIRONNEMENT.md](docs/06-ENVIRONNEMENT.md) |
| Collaboration, CI, publication          | [docs/07-COLLABORATION.md](docs/07-COLLABORATION.md) |
| Sécurité                                | [docs/08-SECURITE.md](docs/08-SECURITE.md)           |
| Système de design                       | [DESIGN.md](DESIGN.md)                               |
| Décisions d'architecture                | [docs/adr](docs/adr)                                 |

## Contribuer

Les contributions sont bienvenues : lisez [CONTRIBUTING.md](CONTRIBUTING.md) et le [Code de conduite](CODE_OF_CONDUCT.md). Une faille de sécurité se signale en privé : [SECURITY.md](SECURITY.md).

## Licence et données

Code sous licence [AGPL-3.0](LICENSE).

Données transport : [Île-de-France Mobilités](https://prim.iledefrance-mobilites.fr) (Licence Mobilités / ODbL). Adresses : Base Adresse Nationale, IGN. Fond de carte : [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), données © [contributeurs OpenStreetMap](https://www.openstreetmap.org/copyright).
