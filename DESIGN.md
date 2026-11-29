# Système de design – XLiveMetro

> Ambiance **précise et chaleureuse** : la carte vivante et les couleurs officielles des lignes au premier plan, une interface lisible en marchant (texte grand, gros boutons, couleurs de sens). Pensée d'abord pour le téléphone (v0.2).
> Mise en œuvre : `apps/web/src/app/globals.css` (jetons), `apps/web/src/lib/mapTheme.ts` (carte), `apps/web/src/components/` (composants). Décisions : [ADR 0016](docs/adr/0016-rendu-3d-et-design.md) (identité, carte), [ADR 0021](docs/adr/0021-parcours-mobile-dabord.md) (v0.2 mobile d'abord) et [ADR 0024](docs/adr/0024-accueil-et-feuille.md) (feuille du bas).

![Carte, thème sombre](docs/captures/carte-sombre.jpg)

## Identité

- **Logo** : deux tracés qui se croisent en X (un neutre, un cyan) et un train lumineux sur le tracé cyan. Composant `Logo`, icône `apps/web/src/app/icon.svg`. Couleurs du thème courant (variables CSS).
- **Mot-symbole** : « X**Live**Metro », Inter 700, « Live » en accent.
- Les couleurs des lignes sont les **couleurs officielles IDFM**, jamais modifiées. L'accent cyan a été choisi pour ne se confondre avec aucune ligne.

## Parcours (v0.2, mobile d'abord)

Carte vivante en fond, **feuille du bas** à 3 hauteurs (36 %, 58 %, plein écran sous la barre du haut ; poignée-bouton nommée) qui porte chaque étape : accueil « Où allez-vous ? », recherche (date et heure), options, détail, guidage « En route », alerte de descente, état du réseau, lieux. Sur grand écran, la feuille devient un panneau latéral de 400 px. Maquette de référence : 7 écrans, sombre et clair (validée le 2026-11-29).

## Jetons de couleur

Le thème est porté par `<html data-theme="dark|light">` (sombre par défaut, choix enregistré en `localStorage`, appliqué avant le premier rendu). Les classes Tailwind utilisent les jetons (`bg-surface`, `text-muted`, `bg-warm-soft`…), définis dans `apps/web/src/app/globals.css`.

| Jeton         | Sombre    | Clair     | Usage                                            |
| ------------- | --------- | --------- | ------------------------------------------------ |
| `--bg`        | `#10141B` | `#F7F4EF` | fond                                             |
| `--surface`   | `#171C25` | `#FFFFFF` | feuilles, panneaux                               |
| `--surface-2` | `#212835` | `#F3EFE9` | cartes, champs                                   |
| `--border`    | `#2F3848` | `#E0D9CE` | bordures                                         |
| `--text`      | `#F3F5F8` | `#151920` | texte principal                                  |
| `--text-2`    | `#D0D6DF` | `#363E4B` | texte secondaire fort                            |
| `--muted`     | `#A3ADBC` | `#5B6471` | libellés, aides                                  |
| `--accent`    | `#22D3EE` | `#0E7490` | action, sélection, données en direct             |
| `--warm`      | `#FF9F5A` | `#D9672A` | perturbations, retards (fond doux + texte foncé) |
| `--ok`        | `#4ADE80` | `#16A34A` | trafic normal                                    |
| `--violet`    | `#B9A3FF` | `#6D4AD1` | conseils (voiture, correspondance)               |

Chaque couleur de sens a une variante douce (`-soft`, fond) et une variante texte (`-text`, contraste suffisant sur ce fond). `--warn` et `--alert` restent les couleurs des retards sur la carte (anneaux des trains). Les couleurs des lignes sont les couleurs officielles IDFM ; le rouge pur leur est réservé.

## Typographie

44 px / 800 pour le moment clé (« Descendez »), titres 24 / 800, gares et directions 17 / 700, texte 16 / 500, secondaire 14, **minimum 13 px** ; chiffres qui changent en JetBrains Mono tabulaire (16 à 32 px).

Chargées par `next/font` (auto-hébergées, aucune requête vers Google côté visiteur).

## Composants

- **Boutons** : principal 56 px, rayon 16, un seul par écran ; secondaire 52 px, rayon 14, bordure ; puces 40 px, rayon 20 ; icônes 48 px, rayon 14, toujours nommées. Cibles ≥ 44 px. Libellés courts, gras, centrés, jamais tronqués ; icône 20 à 22 px, 10 px d'écart. Composants `Button` (principal, inverse, secondaire, discret), `Chip`, `IconButton`.
- **Labels d'itinéraire** : le plus rapide (accent), moins de correspondances (violet), moins de marche (vert), le moins cher (chaud), le plus long (neutre). Composant `Tag`.
- **Frise d'itinéraire** : segments proportionnels à la durée ; marche en gris, chaque train à la couleur de sa ligne avec son nom. Composant `JourneyBar`.
- **Alertes** : perturbation sur fond chaud doux, titre en texte chaud, message officiel cité ; descente en grande carte pleine à l'accent, texte très grand, progression en segments. Jamais de triangle d'avertissement seul ni de bandeau rouge.

## Formes et espacements

Rayons 7 (badge RER), 14 (boutons), 16 (cartes), 18 (options), 24 (feuilles) ; espacements 4, 8, 12, 16, 24 ; marges d'écran 16 px ; lignes de liste 52 à 60 px. Badges de ligne (`LineBadge`) : **rond** pour le métro, **carré** pour le RER, **barre de couleur** pour le tram.

## Les trains sur la carte

Trois représentations au choix (`RepresentationPicker`, préférence en `localStorage`) :

| Représentation     | Rendu                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Pastilles (défaut) | pastille à la couleur de la ligne, sillage des 30 dernières secondes, anneau de retard                                      |
| Flèches            | flèche orientée selon le sens de circulation (utile sur les troncs communs), 12 px en vue d'ensemble, jusqu'à 30 px de près |
| 3D                 | rames 3D dès le zoom 15 (pastilles au-delà), halo au sol coloré selon le retard                                             |

**Retard** : l'anneau change de couleur **et d'épaisseur** (2 / 3,5 / 5 px) ; il est gris pour un horaire théorique. L'information ne repose jamais sur la couleur seule, et le retard est toujours écrit dans les fiches. En 3D, un anneau se lirait mal en perspective : le halo au sol le remplace. La légende suit la représentation affichée.

**Rames 3D** : une seule géométrie (cube) instanciée pour tous les trains ; une matrice par rame (longueur réelle, largeur et hauteur doublées pour la lisibilité, cap, pose au sol). Coupées si « réduire les animations » est activé (la carte ne s'anime plus).

![Rames 3D](docs/captures/carte-3d.jpg)

## La carte

- **Sombre** : style OpenFreeMap « dark », bâtiments extrudés plus clairs en hauteur, lumière froide rasante, horizon brumeux (`setSky`).
- **Clair** : style « positron », bâtiments gris clair, ciel pâle.
- **Lignes** : dessinées par MapLibre, halo diffus + trait fin, **au-dessus** des bâtiments (le métro est souterrain : sous les bâtiments, il disparaîtrait).
- **Commandes** : zoom, nord, curseur d'inclinaison et bascule 2D/3D (`ViewControls`).

![Thème clair, flèches](docs/captures/carte-claire-fleches.jpg)

## Accessibilité

- Contrastes AA vérifiés pour les jetons de texte dans les deux thèmes.
- Vrais `<button>`, `<input>` et `<label>` ; boutons icônes nommés (`aria-label`), états `aria-pressed`.
- Toute information de la carte existe en texte (fiches, recherche).
- `prefers-reduced-motion` : pas d'interpolation des trains, pas d'animation de caméra.
