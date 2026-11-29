# XLiveMetro

**Le réseau ferré d'Île-de-France, vivant, en 3D et en temps réel.** Tous les métros, RER et trams se déplacent sur une carte 3D, avec leurs retards et les perturbations ; un assistant de trajet calcule des itinéraires et suit le train dans lequel vous êtes monté. Un serveur [MCP](https://modelcontextprotocol.io) permet aussi d'interroger le réseau depuis un assistant IA.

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

**L'assistant de trajet**

- **Autour de moi** : gares à moins de 1,5 km et leurs départs, calculés dans le navigateur.
- **Itinéraires** métro / RER / tram depuis une gare ou depuis votre position, vers une gare ou une **adresse** : jusqu'à 5 options avec des alternatives par d'autres lignes, des labels (le plus rapide, moins de correspondances, moins de marche, le moins cher, le plus long), la marche et un **prix estimé**. Moteur RAPTOR en Go, retards connus pris en compte, réponse en quelques dizaines de millisecondes.
- **Sur la carte**, seul l'itinéraire choisi reste affiché : son tracé, ses gares et les trains de ses lignes.
- **Je prends ce train** : suivi du trajet, heure d'arrivée mise à jour, rappel avant la gare de descente.

![Un itinéraire Gare de Lyon → Montparnasse : options avec labels et prix, seul le trajet choisi sur la carte](docs/images/itineraire.jpg)

**Le serveur MCP** (bonus) : « Mon RER B est-il à l'heure ? », « Prochains départs à Châtelet ? ». Cinq outils en lecture seule, avec un lien vers la carte : voir [apps/mcp](apps/mcp/README.md).

## Confidentialité

- **Votre position ne quitte jamais le navigateur.** Les gares proches sont calculées sur l'appareil ; seuls des identifiants de gares et des temps de marche sont envoyés au serveur. Elle n'est jamais mise dans l'URL.
- Une **adresse** tapée comme destination est relayée par notre API au service d'adresses de l'État (IGN), qui ne voit pas votre adresse IP ; elle n'est ni conservée ni journalisée ([ADR 0020](docs/adr/0020-geocodage-adresse.md)).
- Aucun compte, aucun traceur : les favoris restent dans votre navigateur.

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
- **Version 0.1** : pas encore d'instance publique ni de paquet npm pour le MCP ; l'ingestion PRIM réelle attend une clé ([suivi](https://github.com/kuami-labs/xlivemetro/issues)).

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
