# Design System — ASL-CMS (Lp)

> **Référence visuelle unique du projet.** Lue par `/ks-design` à chaque story.
> Inventer un composant ou un token hors de ce document est interdit : on compose avec ce qui
> existe. Un besoin non couvert est un **« design system gap » à remonter**, jamais à combler
> en freestyle. La liste des manques connus est en fin de document.

**Sources** — deux livraisons Claude Design, fusionnées ici.

| Quoi                                          | Où                                                                                                                                                                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brief n° 1 — le système                       | `docs/designs/design-system-brief.md`                                                                                                                                                                                                                |
| Brief n° 2 — médias transverses et manques    | `docs/designs/design-system-brief-2.md`                                                                                                                                                                                                              |
| Livraison n° 1 — source éditable              | `docs/designs/design-system.dc.html` (§1 à §18) ⚠️ **périmé sur un point** : affiche encore `<MeterInput />`, retiré depuis (§2.2). Sur ce point, **c'est le présent document qui fait foi**, pas la source de livraison.                            |
| Livraison n° 1 — rendu ouvrable au navigateur | `docs/designs/design-system-mockups.html` ⚠️ **périmé sur deux points** : ce rendu n'a pas été régénéré après la correction du second tour et affiche encore `<CodeInput />`, ni après le retrait de `<MeterInput />`. Le présent document fait foi. |
| Livraison n° 2 — source éditable              | `docs/designs/design-system-media.dc.html` (§19 à §25)                                                                                                                                                                                               |
| Livraison n° 2 — rendu ouvrable au navigateur | `docs/designs/design-system-media-mockups.html` ⚠️ **périmé sur un point** : annonce encore « SVG (préféré) » pour le logo. Le SVG est refusé depuis s01b (§1.8). Le présent document fait foi.                                                      |
| Socle                                         | boilerplate ship-saas : Tailwind 4, shadcn/ui `new-york`, icônes lucide                                                                                                                                                                              |

**Décisions fondatrices**

- **Personnalisation par association = logo + une teinte d'accent**, rien d'autre.
- **Clair seul** — le thème clair est forcé, sans sélecteur de thème
  ([ADR 033](decisions/033-mode-clair-seul.md), qui remplace l'ADR 012). Le jeu sombre de
  `docs/designs/Design system - sombre.dc.html` reste en archive, inappliqué. Voir §10.
- **Aucun plan B de connexion pour les membres sans email.** Ils n'ont aucun compte : la
  réponse produit à leur situation est le **publipostage papier**. La livraison n° 1 proposait
  un `<CodeInput />` d'activation par courrier ; il a été **retiré au second tour**.
- **Lien magique d'abord** : les membres se connectent par lien magique, valable 20 minutes. Le mot de passe
  existant est conservé, au moins pour le SuperAdmin ; le masquer aux autres rôles est souhaité si c'est simple
  (arbitrage du 19 septembre 2026).
- **Aucune saisie manuelle des relevés d'eau** : la saisie est **en masse, par tableur**, et le seul
  chemin est l'import Excel/CSV de s17. La livraison n° 1 proposait un `<MeterInput />` de relevé au
  compteur parcelle par parcelle ; il a été **retiré** (arbitrage client du 8 septembre 2026, §2.2).

---

## 1 · Tokens

### 1.1 Couleurs — feuille à copier dans `src/app/globals.css`

Thème clair unique. Deux valeurs du thème `stone` du boilerplate sont **volontairement
remplacées** : `primary` (quasi-noir chaud → bleu d'encre : une action doit se lire comme une
action, pas comme du texte) et `input` (0.86 → 0.66, pour atteindre 3:1 sur le contour des
champs, exigé par WCAG 1.4.11). Le trio `warning` est **ajouté** — il n'existait pas dans le
socle et le bandeau d'alerte comme la deuxième relance en dépendent.

```css
@import 'tailwindcss';

:root {
  --radius: 0.5rem;

  /* surfaces & texte */
  --background: oklch(1 0 0);
  --foreground: oklch(0.22 0.015 250);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.22 0.015 250);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.22 0.015 250);
  --muted: oklch(0.972 0.005 240);
  --muted-foreground: oklch(0.45 0.02 245);
  --border: oklch(0.9 0.008 245);
  --input: oklch(0.66 0.014 245);
  --ring: oklch(0.55 0.11 235);

  /* actions & intentions */
  --primary: oklch(0.35 0.06 240);
  --primary-foreground: oklch(0.985 0.003 240);
  --secondary: oklch(0.965 0.006 240);
  --secondary-foreground: oklch(0.3 0.02 245);
  --destructive: oklch(0.48 0.17 27);
  --destructive-foreground: oklch(0.99 0.01 27);
  --link: oklch(0.45 0.13 250);

  /* avertissement — bandeau d'alerte niveau 2, deuxième relance */
  --warning: oklch(0.94 0.06 75);
  --warning-border: oklch(0.72 0.12 70);
  --warning-foreground: oklch(0.3 0.08 60);

  /* accent = couleur de l'association ; SEULE la teinte varie */
  --accent-hue: 195;
  --accent: oklch(0.958 0.024 var(--accent-hue));
  --accent-foreground: oklch(0.38 0.08 var(--accent-hue));
  --accent-solid: oklch(0.55 0.1 var(--accent-hue));
  --accent-border: oklch(0.88 0.045 var(--accent-hue));

  /* graphiques */
  --chart-1: oklch(0.55 0.1 195);
  --chart-2: oklch(0.45 0.09 250);
  --chart-3: oklch(0.58 0.09 145);
  --chart-4: oklch(0.62 0.1 85);
  --chart-5: oklch(0.5 0.1 300);

  /* barre latérale du back-office */
  --sidebar: oklch(0.985 0.004 250);
  --sidebar-foreground: oklch(0.26 0.015 250);
  --sidebar-primary: oklch(0.35 0.06 240);
  --sidebar-primary-foreground: oklch(0.985 0.003 240);
  --sidebar-accent: oklch(0.93 0.012 245);
  --sidebar-accent-foreground: oklch(0.26 0.02 245);
  --sidebar-border: oklch(0.91 0.008 245);
  --sidebar-ring: oklch(0.55 0.11 235);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-accent-solid: var(--accent-solid);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-warning: var(--warning);
  --color-warning-border: var(--warning-border);
  --color-warning-foreground: var(--warning-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-link: var(--link);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  --font-sans: var(--font-public-sans), ui-sans-serif, system-ui, sans-serif;
  --font-serif: var(--font-source-serif), Georgia, 'Times New Roman', serif;
  --font-mono: var(--font-jetbrains-mono), ui-monospace, Menlo, monospace;

  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 4px);
}
```

### 1.2 L'accent de l'association

`--accent-hue` est **la seule variable de tenant**. Lightness et chroma sont figés : aucun
bureau ne peut produire un site illisible.

**Six teintes validées.** Le bureau choisit dans cette liste, jamais au sélecteur libre.

| Teinte | Nom     | Aplat `accent-solid` | Surface `accent` | Encre `accent-foreground` |
| ------ | ------- | -------------------- | ---------------- | ------------------------- |
| 195    | eau     | `#17849B`            | `#E8F5F8`        | `#185A66`                 |
| 150    | pins    | `#2E7D52`            | `#E7F5EC`        | `#1E4A31`                 |
| 255    | lac     | `#3A6FB0`            | `#EAF1FA`        | `#23445F`                 |
| 40     | tuile   | `#A8623A`            | `#F8EDE6`        | `#5E3421`                 |
| 300    | bruyère | `#7A5AA8`            | `#F1ECF9`        | `#3F2E5C`                 |
| 95     | genêt   | `#7C7326`            | `#F4F2E2`        | `#423D14`                 |

_(les hex servent l'email et le papier, où OKLCH n'est pas calculable — voir §5 et §6)_

|              |                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------- |
| **Autorisé** | logo, filet de navigation active, encarts d'information, barres de graphique, pastilles décoratives |
| **Interdit** | fond de bouton, texte sous 24 px sur blanc (4,9:1), porteur unique d'un statut                      |

`accent` / `accent-foreground` = la teinte en surface claire. `accent-solid` = la même teinte en
aplat lisible. **Les survols de menus et de lignes utilisent `secondary` ou `sidebar-accent`,
jamais la teinte du tenant.**

⚠️ **Injection de la teinte.** La livraison propose
`[data-tenant-hue] { --accent-hue: attr(data-tenant-hue type(<number>), 195); }`. L'`attr()`
typé est récent et son support inégal : **à vérifier avant de s'en remettre à elle**. Le repli
sûr est un style en ligne posé par le serveur sur `<html>` à partir du tenant résolu (ADR 003) :
`style={{'--accent-hue': hue}}`.

**Appliqué par s02** : c'est le repli qui est en place — la teinte de l'association du domaine
appelé est posée par le serveur sur `<html>`, 195 si elle n'en a pas choisi.

**Le sélecteur des six teintes** (s02, page « Identité », carte « Teinte ») : un `radio-group`,
jamais de sélecteur libre. Chaque choix porte le bouton radio, une **pastille carrée 24 px de
l'aplat `accent-solid` de sa propre teinte** et son **nom écrit** (Eau, Pins, Lac, Tuile, Bruyère,
Genêt) ; « Eau » porte « par défaut ». Sélection : bordure 2 px `primary` + point `primary`, jamais
la couleur seule. Un **aperçu** (monogramme, filet, encart) suit la sélection avant
l'enregistrement ; une ligne d'état `aria-live` dit la teinte appliquée ou sélectionnée.
Pour montrer une autre teinte que celle du tenant dans un sous-arbre (pastille, aperçu), l'élément
pose `data-accent-hue-scope` et sa `--accent-hue` : `globals.css` y redéclare les quatre tokens
d'accent avec les mêmes formules, sans quoi ils garderaient la valeur calculée sur `<html>`.

**Favicon par défaut** : un SVG servi comme image ne lit pas les variables CSS. Il porte donc
l'aplat calculé depuis la teinte, avec la formule du token : `oklch(0.55 0.1 <teinte>)` (s02). Les
hexadécimaux du tableau ci-dessus restent réservés à l'email et au papier.

### 1.3 Typographie

Aucune police n'était configurée dans le boilerplate.

```ts
// src/app/[locale]/base-layout.tsx — fichiers dans src/app/[locale]/fonts/ (s51, ADR 046)
import localFont from 'next/font/local'

const sans = localFont({
  src: './fonts/public-sans-latin.woff2',
  display: 'swap',
  weight: '400 700',
  variable: '--font-public-sans',
  adjustFontFallback: 'Arial',
})
const serif = localFont({
  src: './fonts/source-serif-4-latin.woff2',
  display: 'swap',
  weight: '400 700',
  variable: '--font-source-serif',
  adjustFontFallback: 'Times New Roman',
})
const mono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  display: 'swap',
  weight: '400 500',
  variable: '--font-jetbrains-mono',
  adjustFontFallback: false,
})

// <body className={`${sans.variable} ${serif.variable} ${mono.variable}
//   font-sans antialiased text-[17px] leading-[1.6] text-foreground bg-background`}>
```

| Famille            | Rôle                                                           | Pourquoi                                                                                         |
| ------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Source Serif 4** | Titres, chiffres mis en avant, chapeaux d'articles             | Serif de lecture, registre de service public, autorité tranquille                                |
| **Public Sans**    | Texte courant, interface, formulaires                          | Conçue pour l'administration américaine : très ouverte, chiffres non ambigus, excellente à 17 px |
| **JetBrains Mono** | Index de compteur, références de parcelle, montants en tableau | Chasse fixe = relecture chiffre par chiffre                                                      |

| Token         | Famille        | Taille            | Graisse | Interlignage | Interlettrage | Usage                                             |
| ------------- | -------------- | ----------------- | ------- | ------------ | ------------- | ------------------------------------------------- |
| `display`     | Source Serif 4 | 44 px             | 600     | 1.1 · 48px   | -0.01em       | Titre d'accueil du site public                    |
| `h1`          | Source Serif 4 | 34 px             | 600     | 1.15 · 39px  | -0.005em      | Titre de page, article, écran membre              |
| `h2`          | Source Serif 4 | 26 px             | 600     | 1.2 · 31px   | 0             | Section, titre de carte du site public            |
| `h3`          | Public Sans    | 20 px             | 600     | 1.3 · 26px   | 0             | Sous-section, titre de carte du back-office       |
| `body-lg`     | Public Sans    | 18 px             | 400     | 1.65 · 30px  | 0             | Texte courant du site public (AAA)                |
| `body`        | Public Sans    | 17 px             | 400     | 1.6 · 27px   | 0             | Texte courant de l'espace privé, valeurs de champ |
| `body-strong` | Public Sans    | 17 px             | 600     | 1.6 · 27px   | 0             | Nom de membre, montant, mise en avant             |
| `label`       | Public Sans    | 16 px             | 500     | 1.4 · 22px   | 0             | Libellé de formulaire, aide, item de liste        |
| `button`      | Public Sans    | 16–17 px          | 600     | 1 · 16px     | 0             | Boutons ; 17 px dès `lg` et sur mobile            |
| `meta`        | Public Sans    | 15 px             | 400     | 1.5 · 22px   | 0             | Date, poids de fichier, en-tête de tableau (600)  |
| `overline`    | JetBrains Mono | 12 px             | 600     | 1 · 12px     | 0.1em         | Étiquette de section en capitales, type de bloc   |
| `numeric`     | JetBrains Mono | 22 px (24 mobile) | 400     | 1 · 22px     | 0             | Index de compteur                                 |
| `data`        | JetBrains Mono | 15–17 px          | 400     | 1.4          | 0             | Parcelle, montants en tableau, `tabular-nums`     |

**Règles non négociables** — texte courant **17 px** en privé, **18 px** en public, jamais moins ·
libellés 16 px / 500, toujours visibles, **jamais de placeholder en guise de libellé** · plancher
absolu 15 px pour les métadonnées · longueur de ligne 60-75 caractères (`max-w-[68ch]`) en public ·
pas de graisse 300, pas d'italique porteur d'information, pas de capitales au-delà de trois mots ·
`text-wrap: pretty` sur les titres, `tabular-nums` dans les tableaux.

### 1.4 Espacement, rayon, bordures, ombres

**Huit valeurs d'espacement, pas neuf. Toute mesure hors échelle est un bug.**
`1` 4px bordure interne · `2` 8px icône ↔ libellé · `3` 12px champs d'un même groupe ·
`4` 16px carte compacte · `6` 24px intérieur de carte · `8` 32px entre blocs ·
`12` 48px entre sections · `16` 64px respiration de page publique

**Rayon** — `--radius: 0.5rem` (le socle était à 0.625rem : registre institutionnel, pas SaaS).
`rounded-sm` 4px puces · `rounded-md` 8px champs, boutons, cartes · `rounded-lg` 12px feuilles et
dialogues · `rounded-full` badges de compteur.

**Bordures** — 1px `border` séparation · 1px `input` champ (3:1) · 2px `primary` sélection ·
2px `destructive` erreur · 4px à gauche `accent-solid` citation.

**Ombres — trois seulement.** Aucune sur cartes de contenu et tableaux : la bordure suffit.
`shadow-sm` carte détachée du fond. `shadow-lg` dialogues, popovers, feuilles. Transitions
limitées à 120 ms, sur couleur et bordure.

### 1.5 Focus, cibles, mouvement

- `outline: 2px solid var(--ring); outline-offset: 2px`. **Jamais `outline: none`.**
- Cible minimale **44 × 44** ; 56 px pour les actions principales sur mobile.
- **Aucune action déclenchée au survol seul** : le survol ne fait que teinter.
- Ordre de tabulation = ordre de lecture ; lien d'évitement en tête de page.
- `prefers-reduced-motion` respecté ; aucune animation au-delà de 200 ms.

### 1.6 Points de rupture et gabarits

`sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280

| Contexte        | Gabarit                                                         |
| --------------- | --------------------------------------------------------------- |
| Site public     | `max-w-[1200px]`, gouttière 24 / 44 px (18 px en mobile)        |
| Article         | `max-w-[68ch]`                                                  |
| Back-office     | barre latérale 248 px fixe → tiroir (`sheet`) sous `lg`         |
| Éditeur de page | colonne de blocs + panneau 296 px → panneau en tiroir sous `xl` |
| Espace membre   | `max-w-[1000px]`, une colonne ; en-tête en §3.12                |

### 1.7 Icônes — lucide

Trois tailles : 16 (dans le texte), 20 (boutons, lignes), 24 (en-têtes, cartes membre).
Trait 1.75, `currentColor` exclusivement.

**Jamais d'icône seule comme action** côté bureau ou membre : icône + libellé. Tolérées dans la
barre latérale repliée, avec `tooltip` **et** `aria-label`.

**Vocabulaire figé** : `Droplet` eau · `FileText` document · `Receipt` facture · `Map` parcelle ·
`Megaphone` actualité · `AlertTriangle` alerte · `Lock` personnel · `GripVertical` poignée de bloc ·
`UsersRound` membres du bureau · `Inbox` messages reçus · `ExternalLink` lien qui quitte le site.

`UsersRound` et `Inbox` ont été arrêtées le 23/09/2026 (planche P11, §1.9). `UsersRound` plutôt que
`UserRound`, parce que l'entrée liste plusieurs personnes, et plutôt que `Contact`, trop dense à
20 px. `Inbox` plutôt que `Mail`, qui se confondrait avec les emails envoyés, et plutôt que
`MessageSquare`, qui évoque une messagerie instantanée.

### 1.8 Le logo de l'association

| Contexte    | Taille | Forme                                  |
| ----------- | ------ | -------------------------------------- |
| Site public | 44 px  | couleur                                |
| Back-office | 34 px  | couleur                                |
| Email       | 36 px  | **PNG** (SVG non fiable en messagerie) |
| Papier      | 34 px  | **monochrome**                         |

**Ce que l'association fournit — deux fichiers distincts**, téléversés séparément (s01b) :

| Fichier | Formats acceptés                  | Dimensions                                         | Poids    |
| ------- | --------------------------------- | -------------------------------------------------- | -------- |
| Logo    | **PNG ou WebP**, fond transparent | carré 1:1 jusqu'à 3:1 en largeur, ≥ 512 px de côté | ≤ 1 Mo   |
| Favicon | **PNG ou ICO**                    | carré conseillé, ≥ 48 px de côté                   | ≤ 200 Ko |

- **SVG refusé** (arbitrage du 17 septembre 2026) : un SVG servi depuis le domaine de l'association
  peut porter du script. La première version de ce document le disait « préféré » : c'est caduc.
- **JPEG refusé** : fond blanc parasite. GIF refusé.
- Le format est jugé sur la **signature binaire** du fichier, jamais sur son extension ni sur le type
  annoncé par le navigateur (ADR 015). Les consignes du tableau sont écrites **avant** tout échec.

Rendu inscrit dans un carré de 44 px, sans rognage, garde de 2 px. La version monochrome du papier
est dérivée automatiquement, **à valider**.

**Sans logo — le cas au provisioning** : un **monogramme**, en Source Serif 4 sur la teinte de
l'association, et en noir sur blanc pour le papier. **Le nom reste écrit à côté** du carré. Jamais
de logo générique ni de silhouette d'immeuble. Le bureau peut le remplacer à tout moment **sans
qu'aucun écran ne change de mise en page** : le carré a la même taille dans les deux cas. Le
composant qui le porte est `<AssociationMark />` (§2.7).

**Règle des deux lettres** : les initiales des deux premiers mots du nom, en capitales, **en
ignorant un « ASL » en tête**. Un nom d'un seul mot donne ses deux premières lettres. Aucun autre
mot n'est ignoré : « La Fourche » → LF, « ASL Les Pins » → LP, « Bellevue » → BE.

**Sans favicon** : le favicon par défaut est **le monogramme**, sur l'aplat `accent-solid` de la
teinte. Tant que s02 ne rend pas la teinte paramétrable, c'est l'aplat de la teinte 195.

---

### 1.9 Tokens ajoutés et corrigés — planches du 23/09/2026

Onze manques relevés pendant le design de s06 à s09 ont été portés sur le canevas et tranchés.
Le brief est `docs/designs/design-system-gaps-brief.md`, les planches et les mesures de contraste
sont dans `docs/designs/design-system-gaps.html`.

| Token                | Clair                            | Sombre                            | Pour quoi                                               |
| -------------------- | -------------------------------- | --------------------------------- | ------------------------------------------------------- |
| `--table-stripe`     | `oklch(0.99 0.002 250)`          | `oklch(0.235 0.009 255)`          | zébrure des tableaux du bureau                          |
| `--table-row-hover`  | `= --muted`                      | `oklch(0.29 0.012 250)`           | survol d'une ligne, distinct de la zébrure              |
| `--overlay`          | `oklch(0.22 0.015 250 / 0.5)`    | `oklch(0.1 0.01 255 / 0.7)`       | voile d'un `dialog` ou d'un `alert-dialog`              |
| `--destructive-text` | `oklch(0.48 0.17 27)`            | `oklch(0.68 0.17 27)`             | **texte** d'erreur, là où `--destructive` ne suffit pas |
| `--warning-border`   | `oklch(0.6 0.13 65)` _(corrigé)_ | `oklch(0.6 0.11 70)` _(inchangé)_ | filet du bandeau d'alerte et des encarts ambrés         |
| `body-strong-public` | Public Sans 18 px / 600 / 1,5    | idem                              | gras du texte public, hors titre                        |

**Deux corrections, pas deux ajouts** — ce sont des mesures, pas des goûts :

- **`--warning-border` clair** ne tenait que 2,09:1 sur son fond (2,53:1 sur la page). À
  `oklch(0.6 0.13 65)` il remonte à 3,37:1 / 4,08:1. Son seul consommateur aujourd'hui est l'encart
  de `provision-organization-form.tsx` ; le bandeau d'alerte de s07 sera le second.
- **`--destructive` sombre** ne fait que 3,72:1 en texte : il reste la couleur des **bordures** et des
  fonds, et le texte d'erreur passe à `--destructive-text`. En clair les deux valeurs coïncident.

Le trio `warning` **sombre** est validé sans retouche (texte 11,14:1, filet 3,40:1) : c'était le
doute ouvert par s07, il est levé.

⚠️ **Ces valeurs ne sont pas encore dans `src/app/globals.css`.** Un document ne change pas une
feuille de style : chaque token entre dans le code avec la story qui le consomme en premier — les
deux corrections ci-dessus avec **s07**, `--destructive-text` avec **s08**, `--overlay` avec **s09**,
la zébrure et le survol avec la première story qui touche un tableau du bureau. Le document de design
de chacune porte la tâche.

**`--overlay` est entré dans le code avec s09** : posé dans `:root` et `.dark` de
`src/app/globals.css`, exposé en `bg-overlay`, il remplace le `bg-black/50` écrit en dur dans
`alert-dialog.tsx` **et** `dialog.tsx` — un seul voile dans le produit. La boîte garde son filet
`border` en sombre.

**Règles de forme arrêtées par les mêmes planches** (détail en §3.9) : épaisseur de bordure d'une
alerte, compteur de caractères, champ date, portrait de personne, cadrage des images de contenu, deux
badges sur une ligne. Les jumelles sombres des couleurs d'email sont en §5.2.

---

## 2 · Composants

### 2.1 Les 37 du socle — conventions d'usage

| Composant                                                                    | Usage imposé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `button`                                                                     | Variantes `default` `outline` `secondary` `destructive` `link`. Tailles `sm` 40 px (**jamais côté membre**), `default` 48 px, `lg` 56 px. **Un seul bouton `default` par écran** ; les autres en `outline`. Libellés à l'infinitif explicite : « Publier la page », pas « OK ». Chargement : libellé remplacé, bouton désactivé, **largeur conservée**. Survol de `outline` et `ghost` en `secondary`, **jamais en accent** (§1.2, corrigé dans `button.tsx` par s02).                                       |
| `form` `label` `input` `textarea` `select` `checkbox` `radio-group` `switch` | Une colonne, un champ par ligne. Libellé au-dessus, toujours visible. Champs 48 px (56 mobile), texte 17-18 px. « Facultatif » écrit en clair, **jamais d'astérisque**. Validation au _blur_ puis à la soumission. 2-3 options courtes → `radio-group`. `switch` réservé aux réglages à effet immédiat, avec libellé d'état.                                                                                                                                                                                 |
| `table` `pagination` `badge`                                                 | Lignes 56 px, texte 17 px, en-tête sur `muted` en 15 px / 600. Zébrure `oklch(0.99 0.002 250)`. **Une seule action par ligne, en clair.** Chiffres en `font-mono` + `tabular-nums`. 25 lignes par page (**10 sous 640 px**), « Précédent / Suivant » écrits, **jamais de défilement infini**. `badge` = statut, jamais une action.                                                                                                                                                                           |
| `alert` `sonner` `toast` `alert-dialog` `dialog` `sheet`                     | **Rien d'important ne passe par un toast.** `sonner` réservé aux confirmations sans conséquence, 6 s. Erreur, échec de publication, donnée perdue → `alert` ancré dans la page. `alert-dialog` uniquement pour l'irréversible, le bouton nommant l'acte. `dialog` ≤ 2 champs. `sheet` pour tiroirs mobiles et aperçu, jamais empilé.                                                                                                                                                                         |
| `sidebar` `breadcrumb` `tabs` `card` `separator` `scroll-area`               | `sidebar` : **back-office uniquement**, deux groupes à terme (« Le site », « L'association ») ; **un groupe n'apparaît qu'avec sa première page**, jamais vide (s01b et s02 ont posé « L'association » › « Identité », « Réglages »). Item actif = fond `sidebar-accent` **+ libellé en 600**, **selon la route**, jamais codé en dur. `breadcrumb` dès le 2ᵉ niveau du back-office. `tabs` : 4 maximum, **jamais côté membre**. `card` : bordure 1px sans ombre par défaut. `scroll-area` jamais imbriquée. |
| `markdown-editor`                                                            | Le bloc « texte riche ». Barre réduite : gras, italique, titre 2, titre 3, liste, lien. **Pas de tableau, pas de code, pas de couleur de texte.**                                                                                                                                                                                                                                                                                                                                                            |
| `file-upload`                                                                | Zone de dépôt **et** bouton « Choisir un fichier ». Types et poids annoncés **avant** l'échec. **Au tactile, pas de zone de dépôt** : elle est masquée quand le pointeur n'est pas précis (`pointer: coarse`), il reste le bouton et les consignes.                                                                                                                                                                                                                                                          |
| `chart`                                                                      | Uniquement la consommation d'eau. **Barres, pas de courbe lissée** ; valeurs écrites sous les barres ; `chart-1` année courante, `chart-1` à 45 % pour l'historique.                                                                                                                                                                                                                                                                                                                                         |
| `progress` `skeleton`                                                        | `progress` : envoi de campagne et téléversement. **Pas de pourcentage inventé** : un téléversement par Server Action ne rend aucun avancement, la barre y est **indéterminée**, accompagnée du nom du fichier (« Envoi de logo.png »). Un pourcentage seulement quand la source compte vraiment (emails envoyés sur le total). `skeleton` : listes et tableaux, **jamais un formulaire**.                                                                                                                    |
| `command` `popover` `tooltip` `collapsible`                                  | `command` : back-office seulement. `tooltip` **jamais porteur d'information indispensable**. `collapsible` jamais pour cacher du contenu public.                                                                                                                                                                                                                                                                                                                                                             |
| `avatar` `code-block` `dropdown-menu` `separator`                            | Reste du socle, sans convention propre au-delà des règles générales.                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Une entrée n'apparaît qu'avec son module** (s35a, ADR 081, manque 6 du design) — prolongement de
« un groupe n'apparaît qu'avec sa première page » : une entrée de `sidebar` (« Petites annonces »,
sans icône, après « Questions des membres ») ou une carte de l'espace membre rattachée à un module
activable **n'existe pas** quand le module est inactif. Ni entrée ni carte grisée, ni carte vide.
s34 (ADR 083, manque 5 du design) l'étend au groupe « Le site » — entrée « Voirie », sans icône, après
« Analyses d'eau », active sur ses sous-routes — **et au site public** : une entrée libre du menu qui
vise la page d'un module inactif (`/voirie`, une sous-adresse, requête et ancre ignorées) n'est pas
rendue, et l'adresse sort du sitemap. L'entrée reste en base et reparaît à la réactivation.

### 2.2 Les cinq à construire

Tous se montent **sur les 37 existants, sans dépendance nouvelle**, et suivent la convention
shadcn `src/components/ui/<nom>.tsx`. Chaque état correspond à une story.

> **Déjà construit hors de cette liste** : `<AssociationMark />` (s01b), l'identité de l'association.
> Composant métier, pas primitive du socle : il vit dans `src/components/features/association/`.
> Voir §2.7.

> **`<MeterInput />` a été retiré** (arbitrage client du 8 septembre 2026). Il supposait une saisie
> de relevé au compteur, parcelle par parcelle, sur le terrain. **Il n'y a pas de saisie manuelle des
> relevés : la saisie est en masse, par tableur.** Le seul chemin est donc l'import Excel/CSV de s17,
> et aucune story ne portait ce composant — la revue du découpage l'avait relevé (F-08).
>
> Ses règles de validation, elles, restent nécessaires et vivent déjà **côté import** : le critère 2
> de s17 rejette ligne à ligne la parcelle inconnue, la valeur non numérique, l'**index en
> régression** et le doublon, avec rapport d'erreurs par email. Ne pas réintroduire le composant pour
> récupérer ces règles : elles ont un propriétaire.

| Composant              | Prio   | Rôle et contraintes clés                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<PreviewBar />`       | **P0** | Aperçu avant publication. `status: draft \| dirty \| live \| publishing \| error \| unpublished`. Fond sombre `oklch(0.24 0.02 250)` **hors palette de contenu**. Sticky 68 px (104 mobile). L'erreur s'affiche en 2ᵉ ligne de la barre, **jamais en toast** ; `errorAction` (s11) y ajoute, à la suite du message, le lien qui mène à la correction (« Décrire l'image »). Point d'état **+ libellé écrit** : jamais la couleur seule. |
| `<AlertBanner />`      | **P0** | Bandeau d'alerte global, au-dessus de l'en-tête public, **pousse la page, ne la recouvre pas**. Voir §2.3.                                                                                                                                                                                                                                                                                                                              |
| `<SortableList />`     | **P0** | Réordonnancement des blocs. Voir §2.4 — la contrainte d'accessibilité y est structurante.                                                                                                                                                                                                                                                                                                                                               |
| `<BlockPicker />`      | **P0** | Insertion d'un bloc à un rang précis. Voir §2.5.                                                                                                                                                                                                                                                                                                                                                                                        |
| `<ImpersonationBar />` | **P1** | Simulation de rôle SuperAdmin. Voir §2.6.                                                                                                                                                                                                                                                                                                                                                                                               |

### 2.3 `<AlertBanner />` — un seul niveau

> ✅ **Arbitrage rendu le 23/09/2026 : un seul niveau, non refermable par le visiteur.** Le bureau ne
> veut qu'un bandeau, le CDC n'en demande pas davantage, et `docs/prd.md` porte désormais la décision.
> C'est **ce que s07 livre**, et c'est la seule forme qu'une implémentation doit suivre.
>
> Le bandeau unique prend la palette `warning`, porte l'icône `AlertTriangle`, le mot « Alerte » écrit
> et un filet de 2 px — les quatre signaux décrits plus bas valent pour lui aussi : **jamais la couleur
> seule**. Il reste affiché tant que le bureau ne le retire pas : pas de fermeture par le visiteur,
> donc pas de `localStorage`, pas d'identifiant de version, pas de `endsAt`.
>
> **La suite de cette section décrit une extension documentée, hors périmètre V1** : les trois niveaux,
> la fermeture pendant 24 h, la désactivation en un clic depuis n'importe quelle page et le rappel à
> 48 h. Les rouvrir serait un élargissement de périmètre, qui repasserait par `docs/prd.md`. Le
> raisonnement est conservé parce qu'il reste juste — « une eau impropre à la consommation n'est pas
> une préférence d'affichage » — et parce que le bureau peut vouloir y revenir à l'usage.
>
> Le trio de tokens `warning` sert dans tous les cas : le bandeau unique l'utilise, et la deuxième
> relance de s29 en dépend aussi (§1.1). Ses valeurs **sombres** ont été **validées le 23/09/2026**
> (planche P3, texte 11,14:1, filet 3,40:1) — c'est la valeur **claire** de `--warning-border` qui a
> dû être corrigée, voir §1.9. Le bandeau en est le premier consommateur visible.

#### Règles du niveau unique — arrêtées par s07 (25/09/2026)

Trois manques du design de s07 (`docs/designs/s07-bandeau-alerte.md`, manques n° 3, 4 et 5) sont
tranchés par son plan et valent pour toute évolution du bandeau :

- **Le message est affiché en entier, même en mobile** (écart assumé au « trois lignes maximum » de
  l'extension ci-dessous). 280 caractères non refermables occupent sept à huit lignes à 390 px ;
  tronquer cacherait l'alerte sans rien pour la rattraper. L'intention reste : **jamais la moitié
  de l'écran**, c'est le plafond de 280 caractères qui la tient. Texte brut, sans lien ni mise en
  forme, rendu comme du texte — jamais comme du HTML.
- **Rôle ARIA : `<section role="region" aria-label="Alerte de l'association">`**, sans
  `aria-live` et sans `role="alert"`. Présent sur toutes les pages, le bandeau serait sinon
  réannoncé à chaque chargement ; l'annonce impérative reste réservée à l'entrée et à la sortie de
  simulation de rôle (§2.6). Sur l'écran du bureau, l'`alert` de succès porte `role="status"`,
  celle d'échec d'une soumission `role="alert"`.
- **Placement : une seule fois pour tout le produit, en premier enfant de `<body>`** (gabarit
  commun `BaseLayout`), dans le flux, **sans `position` ni `z-index`** : il pousse toute la page,
  barres latérales comprises, et ne recouvre rien. Dans les gabarits à barre latérale, la colonne
  desktop de `sidebar` est **`sticky top-0`** et non plus `fixed` (ADR 027) : elle commence sous le
  filet du bandeau et s'épingle en haut dès qu'il a défilé. Elle garde la hauteur de la fenêtre
  (`100svh`) — écart assumé à la maquette, qui la voulait à la hauteur restante. Conséquence à
  tenir : aucun ancêtre d'un `SidebarProvider` ne porte `overflow-x-hidden` (qui neutralise
  `sticky`) ; `overflow-x-clip` le remplace. Le bandeau disparaît à l'impression (§6.2).

#### Extension documentée — trois niveaux (hors périmètre V1)

```
id · level: "info" | "warning" | "critical" · message (280 car. max)
link?: {label, href} · endsAt?: Date · publishedAt · publishedBy
dismissible = level !== "critical" · onDismiss() · onDeactivate()
```

Les trois niveaux se distinguent par **quatre signaux** : la forme de l'icône (rond, triangle,
carré), le mot du niveau écrit, l'épaisseur du filet, la couleur. **Jamais la couleur seule.**

- **Niveau 1 · information** — réunion, rappel. Refermable.
- **Niveau 2 · avertissement** — coupure programmée. Refermable. Palette `warning`.
- **Niveau 3 · urgence** — eau impropre à la consommation. **Non refermable.**

**La décision sur le masquage**, et son raisonnement : les niveaux 1 et 2 sont refermables, mais
le masquage vaut pour _ce message_ (clé = `id`), dure **24 h**, et ne survit pas à une
modification du texte. _Un bandeau permanent qu'on ne peut pas écarter fait fuir le lecteur âgé
qui croit avoir cassé le site._ Le niveau 3 n'est pas refermable : _une eau impropre à la
consommation n'est pas une préférence d'affichage._

**Contrepartie assumée** : le bureau doit pouvoir désactiver **en un clic depuis n'importe quelle
page** du back-office, et un rappel « bandeau d'urgence actif depuis 3 jours » s'affiche à partir
de 48 h — sinon un niveau 3 oublié devient du bruit.

Un seul bandeau actif à la fois ; en activer un second remplace le premier, avec confirmation.
`endsAt` dépassé → désactivation automatique. Masquage en `localStorage` sous `alert:{id}`.
Mobile : trois lignes maximum, **jamais la moitié de l'écran**.

### 2.4 `<SortableList />` — le glisser-déposer n'est pas le chemin obligatoire

```
items: T[] · getId(item) · onReorder(nextItems, moved)
renderItem(item, {index, total, isDragging}) · labelFor(item)
showMoveButtons = true · undoWindowMs = 10000
```

**C'est la règle la plus importante du composant** : une main âgée ou tremblante ne fait pas de
_drag_. La poignée **et** les boutons « Monter / Descendre » sont donc de premier rang, visibles
en permanence, **jamais révélés au survol**. Les boutons sont la voie recommandée au bureau.

- Le premier bloc a « Monter » **désactivé et annoncé, jamais absent** : la barre d'actions ne
  bouge pas d'une ligne à l'autre.
- Poignée : `Espace` saisit, `↑ ↓` déplacent, `Espace` dépose, `Échap` annule.
- Cibles 44 × 44 ; zone de poignée de 44 px de large sur toute la hauteur de ligne.
- **Le focus suit le bloc déplacé**, jamais le rang libéré.
- Annulation : un seul niveau, 10 secondes, dans une **bande ancrée sous la liste** — pas un
  toast, pas un `Ctrl+Z` à deviner.
- Annonces en `aria-live="polite"` : « Image + légende, position 2 sur 4 ». Le rang est **écrit
  dans la pastille**, jamais porté par la seule position.
- **Deux listes sur une page** (s34, manque 4 du design) — chaque liste est sa propre instance :
  un élément ne se déplace que dans sa liste, la bande d'annulation est ancrée sous **la liste
  concernée**, l'annonce `aria-live` est propre à chaque liste, et un échec d'enregistrement de
  l'ordre s'écrit en `alert` `destructive` au-dessus de cette liste seule.

### 2.5 `<BlockPicker />` — comprendre « Encart » sans l'avoir essayé

```
types: BlockType[] {id, label, description, preview} · insertAt: number
onInsert(typeId, index) · trigger: "separator" | "footer" · searchable = true
```

L'insertion se fait **à un endroit précis** : un séparateur « + Insérer un bloc ici » apparaît
entre deux blocs, **visible en permanence** (jamais au survol seul), 44 px de haut. En bas de
page, le même composant en pleine largeur : « + Ajouter un bloc ».

Chaque type porte un nom en clair, **une phrase d'usage** et un aperçu miniature :

| Type            | Phrase d'usage                                                      |
| --------------- | ------------------------------------------------------------------- |
| Texte riche     | Un titre et des paragraphes, avec gras, listes et liens.            |
| Image + légende | Une photo et son texte explicatif en dessous.                       |
| Document PDF    | Un fichier à télécharger : analyse d'eau, statuts, compte rendu.    |
| Galerie         | Plusieurs photos en grille, agrandissables au clic.                 |
| Encart          | Une information mise à part, teintée aux couleurs de l'association. |

**Cinq types, jamais plus** : pas de catégories, pas d'onglets, aucun défilement caché. La
recherche est présente mais facultative — cinq lignes se lisent plus vite qu'elles ne se tapent.

### 2.6 `<ImpersonationBar />` — à ne jamais confondre avec `<PreviewBar />`

```
actor: {id, email} · subject: {id, name, role, parcel?}
startedAt · expiresAt · onExit() · onConfirmWrite(action) · writeGuard = true
```

**Distinction visuelle imposée** : `PreviewBar` est sombre et neutre, `ImpersonationBar` est
**rayée magenta**. Deux états dangereux à confondre, deux traitements que rien ne rapproche.

- `sticky; top: 0; z-index: 60` — **au-dessus de `AlertBanner`** et de tout le reste.
- **Jamais réductible, jamais refermable** : la seule sortie est de quitter la simulation.
- « Revenir à mon compte » est un **bouton plein blanc**, seul élément clair de la barre, donc le
  premier vu.
- **Avertissement avant une écriture, jamais après** : `writeGuard` ouvre un `alert-dialog`
  disant que l'action sera réellement effectuée et **tracée au compte prestataire**.
- Expiration automatique à **30 minutes**, compte à rebours dans les 2 dernières.
- `Échap` deux fois quitte la simulation, avec confirmation. Entrée et sortie annoncées en
  `aria-live="assertive"`.
- Les rayures sont décoratives : le texte « Simulation de rôle en cours » porte seul l'information.

**Sert aussi à s48 — agir à la place d'un compte** (`src/components/features/impersonation/`). Même
barre, même place, autre texte : « Vous agissez à la place de {nom} », détail « {rôle} · {association} ·
fin de la session à {hh:mm} » (heure en JetBrains Mono), sortie « Revenir à mon compte ». L'heure de fin
est `session.expiresAt` (ADR 042), jamais une durée écrite dans le composant ; le compte à rebours
remplace la ligne de détail dans les deux dernières minutes. Pas de `writeGuard` en s48 : chaque
écriture est tracée au SuperAdmin, pour le compte du compte vu (ADR 041). Mobile : deux lignes de texte,
bouton pleine largeur 56 px, sans icône.

### 2.7 `<AssociationMark />` — le logo ou le monogramme, le nom toujours écrit

Construit en s01b : `src/components/features/association/association-mark.tsx`. **Tout endroit qui
montre l'identité de l'association passe par lui** ; ne pas recomposer un carré et un nom à la main.

- **Deux tailles** : `public` (carré 44 px, nom en 20 px) et `backoffice` (carré 34 px, nom en 18 px),
  §1.8. L'email et le papier ont leurs propres règles (§5, §6) et n'utilisent pas ce composant.
- **Avec logo** : l'image, inscrite dans le carré sans rognage. **Sans logo** : le monogramme (règle
  des deux lettres, §1.8) en Source Serif 4 / 600, texte `primary-foreground` sur `accent-solid`.
- **Le nom est toujours écrit à côté**, en Source Serif 4 / 600, dans les deux cas.
- Accessibilité : le logo porte l'`alt` « Logo de l'association {nom} », le monogramme un
  `role="img"` annoncé « Monogramme de l'association {nom} ».
- ⚠️ **Contraste du monogramme à vérifier pour les six teintes** (§1.2) : seule la teinte 195 a été
  maquettée et vérifiée. À faire au plus tard par s02, qui rend la teinte choisissable.

---

## 3 · Patterns UI

### 3.1 Formulaires

Libellé au-dessus, 16 px / 500, toujours visible. Aide sous le champ en `muted-foreground`.
Erreur : bordure `destructive` 2 px **+** message sous le champ **+** résumé en tête de
formulaire avec liens d'ancrage. Validation au _blur_, puis à la soumission.

**Un type de réglage → un composant** (s02, planche C). Les réglages d'une association sont
déclarés dans un registre typé (ADR 016) et la page qui les modifie est **générée** depuis ce
registre ; chaque type a son rendu, et un réglage d'un type existant ne demande aucun écran
nouveau :

| Type du registre            | Composant                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| Adresse email               | `input` type email                                                                         |
| Nombre                      | `input` numérique en `data` (`font-mono`, `tabular-nums`), **unité écrite à droite**       |
| Booléen                     | `checkbox` + libellé explicite (pas de `switch` : l'effet attend l'enregistrement)         |
| Choix dans une liste fermée | `radio-group` jusqu'à 3 options, `select` au-delà                                          |
| Texte long (s11)            | `textarea` 3 lignes + **compteur** au plafond déclaré par la ligne du registre (§3.9)      |
| Code (s11)                  | `input` en `data` (`font-mono`), jeu de caractères restreint : lettres, chiffres, `-`, `_` |

Un réglage facultatif laissé vide dit sous le champ la valeur qui s'applique à sa place. La teinte
est une liste fermée, mais son rendu est le sélecteur de §1.2, pas le rendu générique.

Un réglage peut être rangé dans une **carte** de la page (s11 : « Référencement ») ; sans carte, il
reste dans la carte d'origine. Un code collé dans sa balise `<meta>` entière est réduit à son code
au _blur_, et la phrase le dit (« Nous avons gardé le code seul : k3Jd…NoPq. ») ; le serveur
applique la même réduction.

**Aperçu « Dans Google »** (s11, `search-preview.tsx`) — encadré `muted`, sans logo ni couleur de
marque : adresse en `meta` (`domaine › chemin`), titre en `link` 20 px, description en `body`
coupée à deux lignes, puis « Google peut raccourcir ces textes ou en choisir d'autres. ». Il montre
**toujours la valeur de repli**, jamais un champ vide ; sans description du tout : « Extrait choisi
par Google dans la page. »

Une **carte d'état** peut suivre la carte de sa section, et un texte long peut porter des lignes
« clé = valeur » (s20 : « Synchronisation Pennylane », « Libellés des statuts ») : voir §3.15.

**Carte « Nature des envois »** (s27b, gap 3 du design) — section du registre `campaign_nature`,
juste après la carte « Envois », même gabarit que les cartes générées. Un réglage « choix » par type
d'envoi (`radio-group` à deux options : « Facultatif — les désinscrits ne le reçoivent pas »,
« Statutaire — les désinscrits le reçoivent aussi ») ; un réglage jamais enregistré dit « Sans choix
enregistré : facultatif. ». Modifiable par le SuperAdmin seul ; le bureau la lit en lecture seule
(forme s52), avec l'aide propre « Réglé par l'équipe technique de la plateforme, après avis du
conseil RGPD : vous ne pouvez pas le modifier. ».

**Carte « Accès à l'espace membre »** (s57, gap 1 du design) — section du registre `member_access`,
juste après « Invitation des membres », même gabarit généré. Un réglage « Nombre » (délai d'accès après
la vente, unité « mois ») ; modifiable par le SuperAdmin seul, lu en lecture seule par le bureau avec la
même aide que « Nature des envois ».

**Groupe « au moins l'un des deux »** (s35a, manque 5 du design) — deux champs facultatifs dont un
au moins est requis (téléphone et email d'une petite annonce) : `fieldset` + `legend` (16 px / 600),
puis une phrase d'aide écrite d'avance (« Renseignez au moins l'une des deux. ») ; ni astérisque, ni
« Facultatif » sur l'un ou l'autre : la règle est celle du groupe. L'erreur « aucun des deux » porte
sur le groupe : bordure 2 px `destructive` du `fieldset`, message à la place de l'aide sous la
légende, lien d'ancrage vers le premier champ dans le résumé. Chaque champ garde sa propre erreur de
format sous lui.

### 3.2 États — vide, chargement, erreur, succès

| État           | Forme imposée                                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vide**       | Ce qui manque **et l'action pour le combler** : « Aucune actualité pour l'instant. → Écrire la première »                                                                                                                       |
| **Chargement** | `skeleton` sur listes et tableaux uniquement. Sur un bouton : libellé remplacé, largeur conservée. Téléversement : `progress` indéterminée + nom du fichier (§2.1), l'aperçu actuel reste visible.                              |
| **Erreur**     | Ce qui s'est passé, **ce qui est perdu**, l'action suivante : « La page n'a pas pu être publiée. Le bloc "Image" n'a pas de fichier. **Rien n'est perdu.** » Ancrée, ne disparaît pas seule.                                    |
| **Succès**     | Ce qui a eu lieu et où le vérifier : « Page publiée. Visible à l'adresse /nouvel-acquereur. » Ancré comme l'erreur : `alert` **neutre** avec `CircleCheck` en `primary` — il n'y a pas de token « succès », pas de vert (§3.3). |

### 3.3 `primary` ou accent ?

- **`primary`** : toute action, tout état de sélection, toute icône fonctionnelle. Commun aux six
  associations.
- **Accent tenant** : identité seulement.
- **Jamais d'accent sur un bouton** : sa teinte est inconnue à la conception.

### 3.4 Donnée personnelle

**Un seul marqueur, toujours le même** : `Lock` + « Espace personnel » + parcelle, en haut de
l'écran. Tout écran qui l'affiche ne contient **que** des données du membre connecté.

### 3.5 Le tableau sous 640 px — cartes empilées

**Patron unique retenu.** Une ligne devient une carte : la colonne d'identité en titre, les
autres en paires libellé / valeur, l'action en pleine largeur (56 px).

Les deux autres options ont été écartées, et il ne faut pas les réintroduire story par story :

- **Défilement horizontal** — un tableau qui se pousse latéralement est invisible pour qui ne l'a
  jamais fait, et les en-têtes sortent de l'écran.
- **Colonnes masquées par priorité** — l'information disparaît sans le dire, et le bureau croit
  que la donnée est absente.

Coût assumé : c'est vertical, donc long — d'où **10 cartes par page** au lieu de 25. Recherche et
filtres conservés, empilés en pleine largeur ; l'ordre des paires suit l'ordre des colonnes du
bureau, pour que les deux vues se lisent pareil.

### 3.6 Langue et libellés

- Vouvoiement, phrases courtes, **aucun jargon** : « Publier la page », pas « Déployer » ;
  « Espace membre », pas « Portail » ; « Signaler une fuite », pas « Créer un ticket ».
  **Jamais « lien magique », « token », « OTP » ni « authentification » à l'écran.**
- Dates en clair côté public (« 2 septembre 2026 »), `02/09/2026` en tableau et en champ.
- Unités toujours écrites : m³, €, Ko. Montants au format français (123,45 €).
- Typographie française : espace insécable avant `: ; ! ?`, guillemets « », apostrophe courbe.

### 3.7 Contrastes vérifiés — WCAG 2.1

| Paire                             | Ratio  | Verdict                                               |
| --------------------------------- | ------ | ----------------------------------------------------- |
| `foreground` / `background`       | 17,3:1 | AAA — corps de texte du site public                   |
| `muted-foreground` / `background` | 7,4:1  | AAA — corrige la limite AA du socle                   |
| `primary` / `background`          | 11,3:1 | AAA                                                   |
| `primary-foreground` / `primary`  | 11,0:1 | AAA — texte des boutons                               |
| `link` / `background`             | 7,1:1  | AAA — **souligné en plus de la couleur**              |
| `destructive` / `background`      | 6,5:1  | AA+                                                   |
| `accent-foreground` / `accent`    | 8,9:1  | AAA — texte des encarts                               |
| `accent-solid` / `background`     | 4,9:1  | AA **en ≥ 24 px seulement**                           |
| `input` / `background`            | 3,1:1  | AA — contour de champ (1.4.11)                        |
| `border` / `background`           | 1,4:1  | Décoratif uniquement — **jamais un contour de champ** |
| `ring` / `background`             | 4,6:1  | AA — anneau de focus                                  |
| `warning-foreground` / `warning`  | 8,2:1  | AAA — texte sur bandeau ambre                         |

### 3.8 Liste à cocher d'accessibilité — à passer à chaque story

- [ ] Corps de texte du site public ≥ 7:1
- [ ] Contour de champ et bordure de composant ≥ 3:1 (1.4.11)
- [ ] Zoom texte à 200 % sans perte de contenu ni de fonction (1.4.4)
- [ ] **Aucune information portée par la seule couleur** (1.4.1)
- [ ] Tout au clavier, focus visible partout (2.1.1, 2.4.7)
- [ ] Un seul `h1` par page, hiérarchie sans saut de niveau

### 3.9 Formes arrêtées par les planches du 23/09/2026

Six règles de forme, tranchées sur le canevas en même temps que les tokens de §1.9. Planches et
contre-exemples : `docs/designs/design-system-gaps.html`.

**Résumé d'erreurs ancré** (complète §3.1) — `alert` `destructive`, **bordure 2 px**, `role="alert"`,
cible de focus à la soumission : un titre en 700, puis la liste des liens d'ancrage vers chaque champ
fautif. 2 px est **l'épaisseur unique de « quelque chose ne va pas »** : alerte, champ fautif, filet
du bandeau d'alerte. Le message sous un champ est en 16 px / 500, couleur `--destructive-text`.

**Compteur de caractères** — `meta` aligné à droite sous le champ, `tabular-nums`,
`muted-foreground` en 400 **jusqu'au plafond inclus**. Au **dépassement seulement** : couleur
`--destructive-text`, graisse 600, bordure du champ à 2 px, **et un message écrit** (« 17 caractères
de trop. »). Colorer à l'approche transformerait un état normal en faute.

**Champ date** — saisie au clavier seule, **pas de calendrier déroulant** : les dates saisies dans le
produit sont proches d'aujourd'hui, et le champ est **pré-rempli à aujourd'hui**. Format `jj/mm/aaaa`,
`inputmode="numeric"`, barres insérées à la frappe, JetBrains Mono 500 (17 px desktop, 18 px mobile),
icône `Calendar` 20 px **décorative** en `muted-foreground`, jamais un bouton. 48 px desktop, 56 px
sous 1 024 px. Quatre états : vide (placeholder `jj/mm/aaaa`), pré-rempli, en saisie (`--ring` + halo
2 px), erreur (bordure 2 px + message).

**Portrait de personne** — carré 1:1, `object-cover`, rayon 8 px, rendu à **128 px** en public
desktop, **96 px** en public mobile, **56 px** dans une liste de back-office, **128 px** en aperçu de
formulaire ; source de 400 px de côté au minimum. **Sans photo, les initiales** : Source Serif 4 600,
taille = 0,375 × le côté, `muted-foreground` sur `muted` (6,84:1 en clair, 6,36:1 en sombre, mesurés).
Deux lettres, prénom + nom — jamais `<AssociationMark />`, dont la règle ignore un « ASL » en tête :
elle nomme une association, pas une personne. **Exception à §4** : sous 640 px le portrait **ne passe
pas en pleine largeur**, il reste un carré de 96 px à gauche du nom.

**Image de contenu** — largeur de la colonne de lecture (68 ch), ratio d'origine, **hauteur plafonnée
à 520 px**. Au-delà du plafond l'image est **contenue et centrée sur un bandeau `muted`, jamais
rognée** : une affiche doit rester lisible entière. Pas de hauteur minimale.

**Deux badges sur une même entité** — sur **une seule ligne**, `gap` 8 px, retour à la ligne permis ;
la ligne de tableau reste à 56 px. En carte mobile, les badges passent sous le titre. La variante
empilée est écartée : 88 px de hauteur pour la même information.

### 3.10 Formes retenues par s10 — signalements

Trois écarts de la maquette `docs/designs/s10-signalements-publics.html` (gaps 1, 2 et 5), versés ici
par le plan de s10. Aucun ne crée de token ni de composant : ils composent l'existant.

**Statuts d'un workflow** — **le mot porte
l'information**, la variante existante du `badge` la souligne, **aucune couleur nouvelle** : l'étape
qui demande une action en `outline` avec un point plein `primary` (« Signalé »), l'étape en cours en
`secondary` (« En cours »), l'étape close en `outline` texte `muted-foreground` (« Résolu »). Jamais
de rouge pour une étape normale : seule une vraie erreur porte `destructive` (« Notification non
envoyée »), sur la même ligne que le statut.

**Historique d'un objet** — liste ordonnée du plus ancien au plus récent : date et heure
en `data` (`jj/mm/aaaa hh:mm`, `tabular-nums`, `muted-foreground`), puis **une phrase écrite** qui dit
le changement et son auteur (« Passé en cours par Marie Delorme »). Le premier événement venu du site
se lit « depuis le site », jamais « Anonyme ». Réutilisable pour les factures, votes et documents.

**Action refusée parce qu'une limite est atteinte** — le bouton reste **visible et
actif** ; au clic, le refus arrive en `alert` `destructive` ancré sous le titre, qui dit la limite et
comment se remettre en règle (« Supprimez-en une avant d'en ajouter une autre. »). Un bouton
désactivé seul serait de l'information par l'absence.

**Vocabulaire de la modération** (s35a, manque 2 du design) — même règle que les statuts d'un
workflow, aucune couleur nouvelle : « En attente de modération » (étape en cours) en `secondary` ;
« Rejetée » (étape qui attend l'auteur) en `outline` avec le point plein `primary`, **jamais en
rouge** ; « Publiée » (étape close) en `outline` texte `muted-foreground`. Une annonce publiée après
modification par le bureau porte en plus la ligne `meta` « Publiée après modification par le
bureau. ».

**Motif d'une décision lu par un membre** (s35a, manque 3 du design) — dans sa liste, un paragraphe
à filet gauche 2 px `border` (« Motif du bureau : … ») sous le statut ; en tête de l'écran de
correction, une `alert` neutre `Info` fond `muted` (§3.16) qui donne la date et le motif, puis ce
qui se passe au renvoi.

**Liste publique groupée par catégorie sur une page dédiée** (s35a, manque 1 du design, variante
de §3.18) — une `card` par catégorie **non vide**, titre `h2` serif 20 px (le nom ; une catégorie
supprimée se lit « {nom} — catégorie supprimée » et vient en dernier), catégories par nom, éléments
du plus récent au plus ancien. Un élément : titre `h3` 17 px / 600, texte en `body` (retours à la
ligne conservés), paires `meta` 600 / valeur (liens `tel:` et `mailto:`), date en `data`. Aucune
identité de l'auteur ; pas de marqueur « Espace personnel » (§3.4).

### 3.11 Formes retenues par s12 — propriétaires et parcelles

Deux écarts de la maquette `docs/designs/s12-membres-parcelles.html` (gaps 3 et 4), versés ici par
le plan de s12. Aucun ne crée de token ni de composant : ils composent l'existant.

**Historique daté d'une parcelle** — vu depuis la fiche d'un propriétaire, en deux listes : les
**parcelles actuelles** (Parcelle · Propriétaire depuis · action) et, si elles existent, les
**anciennes parcelles** (Parcelle · Période · Vendue à). La période s'écrit « du 03/02/1998 au
14/06/2026 », en `data` : le « au » est **la veille** de la vente (ADR 029), jamais le jour de la
vente. L'acquéreur est un lien vers sa fiche, de sorte qu'une parcelle vendue se lit des deux côtés.
**Aucune action** sur une période close, et la phrase « Les périodes closes ne se modifient pas. » le
dit au-dessus de la liste. Sous 640 px, les deux listes passent en cartes empilées (§3.5).

**`dialog` sur mobile** — sous 640 px, un `dialog` de saisie est **ancré en bas**, pleine largeur,
coins bas droits ; ses boutons font 56 px, **empilés, le principal en premier**. « Annuler » est
écrit, il n'y a pas de croix ; Échap ferme. Limite inchangée : deux champs — au-delà, c'est une page
(la vente d'une parcelle en est une).

### 3.12 Formes retenues par s46 — l'en-tête de l'espace membre

Le gabarit de l'espace membre (§1.6) n'avait ni en-tête ni moyen de se déconnecter. Réponse arrêtée
sur le canevas de s46 le 13/10/2026 (`docs/designs/s46-comptes-herites-minimum.md`, écran 0). Elle
ne crée ni token ni composant : elle compose l'existant. Elle vaut pour tout écran de l'espace membre
(`/dashboard`, `/account`, et ceux que le bloc B y ajoutera).

- **Deux éléments seulement** : `<AssociationMark size="public" />` à gauche, lien vers le site
  public (`/`) ; bouton `outline` « Se déconnecter » à droite, icône `LogOut` 20 px **+ libellé**,
  48 px (56 px sur mobile). C'est une action secondaire : elle ne prend jamais le `default` de
  l'écran.
- **Rien d'autre** : ni menu, ni avatar, ni cloche, ni sélecteur, ni tiroir. **Pas de nom de
  l'utilisateur** dans l'en-tête : le contenu le porte (« Bonjour {prénom nom} », s12d). La
  navigation entre les écrans de l'espace membre passe par des **liens dans le contenu** (« Revenir à
  mon espace », icône `ArrowLeft` + libellé).
- Fond `background`, filet 1 px `border`, sans ombre ; padding vertical 16 px (12 px sur mobile) ;
  intérieur aligné sur la colonne `max-w-[1000px]`, marges 16 px sous 1 024 px.
- **Mobile** : le nom de l'association passe à la ligne (deux lignes au plus, puis points de
  suspension) ; le bouton garde toujours son libellé (`flex-shrink: 0`).
- **« Aller au contenu »** : premier élément focalisable, visible au focus, vers `<main id="contenu">`
  (§1.5).

### 3.13 Formes retenues par s26 — l'envoi étalé d'une campagne

Écarts de la maquette `docs/designs/s26-envoi-echelonne.md` (gaps 1 à 7), versés ici par le plan de
s26. Aucun ne crée de token ni de composant : ils composent l'existant.

- **Filtre de tableau** (§3.5) — un `select` « Afficher », libellé visible au-dessus, 48 px (56 px
  sur mobile), le **décompte dans chaque option** (« À vérifier (2) ») ; sous le champ, un résumé
  écrit en `meta` annoncé (`aria-live="polite"`) : « 2 destinataires — à vérifier ». Changer de
  filtre **revient à la page 1**. Implémenté avec le `select` du socle ; la maquette dessinait un
  `select` natif.
- **`alert` neutre sans icône** — pour annoncer l'avenir (« Les envois continuent seuls… ») : fond
  `muted`, **aucune icône** (`CircleCheck` est réservé au succès, aucune icône autorisée ne dit « à
  venir »). C'est la même variante que l'`alert` « muted » de s48 (§9, avec `Lock`) : **une seule
  variante à décrire pour les deux**, encore composée à la main.
- **`alert` `warning` pour un report** — « plafond du jour atteint, la première part partira demain »
  n'est pas un refus : la campagne part. Palette `warning` + `AlertTriangle`, jamais `destructive`. La
  règle de §3.10 (« limite atteinte → `destructive` ») vaut pour une action **refusée** seulement.
- **Compteur** — `dl` de paires libellé `meta` (15 px, `muted-foreground`) / valeur `data` 17 px ;
  quatre colonnes en bureau, **une paire par ligne** sous 640 px. Pas de composant « statistique ».
- **Plan écrit** — une liste de lignes « 100 membres le 12/11/2026 », nombres et dates en `data`,
  filet gauche 2 px `border`. Ni calendrier ni frise. Les mots « aujourd'hui, demain, après-demain »
  ne servent que sur trois jours consécutifs depuis aujourd'hui ; au-delà, les dates `jj/mm/aaaa`.
- **« Précédent » inactif en page 1** — rendu comme le bouton `outline` du socle, désactivé et
  annoncé (`aria-disabled="true"`) : le bureau lit qu'il est au bout de la liste.
- **États d'un envoi** — composition de §3.10 nommée pour s29 et s30 : terminé (« Reçue »,
  « Envoyée », « Désinscrit ») en `outline` texte `muted-foreground`, la date de réception écrite en
  `data` **hors du badge** ; à venir ou en cours (« Programmée pour le 13/11 », « En cours d'envoi »)
  en `secondary` ; « À vérifier » en `outline` + point plein `primary` ; « En échec » en
  `destructive`. Une part programmée pour demain n'est **jamais** « Bloquée » ni « Interrompue ».
- **Aucune sortie de « À vérifier »** dans l'application : le bureau est renvoyé à l'équipe
  technique. Un écran de résolution est à décider si le besoin apparaît.

**Versés par s52** (budget d'envoi, gaps 1, 2, 4 et 5 de `docs/designs/s52-budget-envoi-adaptateur.md`) :

- **`progress` pour la consommation d'un quota** — la carte « Aujourd'hui » de `/bureau/envois` montre
  « 222 sur 300 emails envoyés aujourd'hui » : même règle que l'envoi de campagne (§2.1), la source
  compte vraiment ; **aucun pourcentage écrit**, la phrase porte le décompte.
- **Vide d'une file d'attente, sans action** — « Aucun envoi en attente. Tous les emails sont partis. » :
  rien à combler, donc pas d'action. Exception assumée à la règle du vide (§3.2), réservée aux files
  qui se vident seules.
- **Part entamée** — sa ligne garde son jour et son nombre ; sous le numéro, en `meta`, le partage
  « 60 reçues · 40 reportées au 15/11 » ; son badge dit l'état de ce qui reste (« Programmée pour le
  15/11 », `secondary`). Jamais « Bloquée », « Interrompue » ni « En échec » : la part n'a pas échoué.
- **Nature d'un envoi** — vocabulaire fixé dans `messages/fr.json` (`EmailSendingBureau.pending.natures`) :
  « Campagne », « Notification au bureau » ; s29 ajoutera « Relance », s42 « Invitation ». Libellé en
  texte simple dans sa colonne, jamais un badge (le badge est réservé à l'état).

**Versés par s29** (relances des impayés, gaps 1 à 3 de `docs/designs/s29-relances-impayes.md`,
ADR 070) :

- **« Non programmée »** — état d'un rang futur quand la relance automatique est désactivée :
  `outline` texte `muted-foreground` (la forme « terminé » des états d'un envoi), sans nouveau badge.
  À ne pas confondre avec « À venir » (`secondary`), rang futur d'une relance activée.
- **Calendrier des relances** — le « plan écrit » ci-dessus, une carte par **échéance** (`h2` serif
  20 px « Échéance du `jj/mm/aaaa` »), une ligne par rang « Relance 1 — `jj/mm/aaaa` » à filet gauche
  2 px, suivie du badge d'état. Un rang créé reprend l'état de sa campagne (« Envoyée », « En cours
  d'envoi »…) et, en `meta` `data`, « 212 adresses · 4 courriers » ou, reporté par le budget, « 100
  reçues · 112 reportées au 22/04 » (« Part entamée ») ; le prochain rang dit « Programmée pour le
  `jj/mm` », les suivants « À venir ». Ni calendrier ni frise.
- **Publipostage par rang** — le courrier d'une relance se génère depuis la carte « Courrier postal »
  de la campagne du rang (lien « Courrier postal (n) » de la ligne, ancre `#courrier` du détail),
  jamais par ligne du tableau : une lettre porte le contenu d'une relance. Une fiche « Courrier » est
  donc présente et marquée (badge `outline` « Courrier »), sans action par ligne.
- **Nature « Relance automatique »** — le type d'envoi `unpaid_reminder` a sa ligne dans la carte
  « Nature des envois » (réservée au SuperAdmin) et sur la page de désinscription quand il est
  statutaire. Ce n'est pas un modèle du composeur.

### 3.14 Formes retenues par s27 — la cible d'une campagne et les groupes

Écarts de la maquette `docs/designs/s27-groupes-destinataires.md` (gaps 1 à 3), arbitrés le 18/11/2026
et versés ici par le plan de s27. Aucun ne crée de token ni de composant : ils composent l'existant.

- **Sélection de lignes d'un tableau + barre d'action groupée** (gap 1) — une `checkbox` en première
  colonne, la case de l'en-tête vaut pour **la page affichée** (pas de sélection entre pages) ; dès
  qu'une ligne est cochée, une barre bordée 2 px `primary` paraît au-dessus du tableau, le décompte
  annoncé `aria-live="polite"` (« 2 fiches sélectionnées »), actions `outline`. En mobile, la case
  est dans le titre de la carte (§3.5), la barre empilée pleine largeur. La case n'est pas une
  action de ligne : « une seule action par ligne » (§2.1) reste tenue. s28 et s29 peuvent la
  reprendre.
- **Option de `radio-group` à contenu révélé** (gap 2) — le champ révélé (le `select` « Groupe » sous
  « Un groupe ») suit son option, en retrait de 48 px en bureau, pleine largeur sans retrait sous
  640 px ; il suit l'option dans l'ordre de tabulation, le focus ne saute pas.
  **Généralisé par s36** (manque 5 du design) : la même forme vaut pour le contenu révélé par une
  `checkbox` (« Déposer aussi dans le dossier de la fiche » révèle Catégorie et Titre) — retrait de
  48 px en bureau, pleine largeur sous 640 px, à la suite de la case dans l'ordre de tabulation.
- **« Groupes » dans la barre latérale** (gap 3) — item propre du groupe « L'association », juste
  avant « Campagnes », route `/bureau/groupes`, actif sur un groupe ouvert. Pas un sous-niveau de
  « Campagnes » : les groupes se composent depuis « Propriétaires » et serviront au courrier (s28).
- **Décompte d'une cible** — deux `dl` de la forme du compteur (§3.13), en lignes : **Fiches** (avec
  au moins une adresse email active, sans adresse email active, filet, total), puis **Adresses**
  (qui recevront la campagne, désinscrites). Le même décompte vaut pour les trois cibles et pour la
  composition d'un groupe.
- **Nature d'un modèle écrite dans un `radio-group`** (s27b, gap 4 du design) — sous la phrase
  d'usage de chaque choix du composeur, une ligne `meta` « Envoi statutaire : les membres
  désinscrits le reçoivent aussi. » ou « Envoi facultatif : les membres désinscrits ne le reçoivent
  pas. », reliée au choix par `aria-describedby`. Elle se lit, elle ne se change pas : aucun
  contrôle de nature dans le composeur. Le décompte suit le modèle (`skeleton` pendant la
  relecture) ; en statutaire, la ligne « Adresses désinscrites » compte celles qui recevront
  l'envoi, avec la note « Elles reçoivent celle-ci : c'est un envoi statutaire. ».

### 3.15 Formes retenues par s20 — les factures Pennylane

Écarts de la maquette `docs/designs/s20-factures-pennylane.md` (gaps 1 à 3), versés ici par le plan de
s20. Aucun ne crée de token ni de composant : ils composent l'existant.

- **Carte d'état après la carte de sa section** (gap 1) — une carte qui n'est pas un réglage du
  registre (« Synchronisation Pennylane ») se place **juste après** la carte de la section qu'elle
  éclaire (« Factures »), et n'est rendue que lorsque le réglage qui la justifie est actif
  (`billing.provider` = Pennylane). Même gabarit que les cartes générées (§3.1). Son bouton
  (« Mettre à jour maintenant », `outline`, icône `RefreshCw`) n'envoie jamais le formulaire des
  réglages : il appelle sa propre action. Pendant l'action, les nombres passent en `skeleton`.
  Précédent : l'aperçu « Dans Google » de s11.
- **Réglage « clé = valeur » par ligne** (gap 2) — rendu comme le texte long existant (§3.1 :
  `textarea` en `data`, compteur), l'aide donne la syntaxe (« le statut tel que Pennylane l'écrit,
  « = », puis le mot que lisent les membres »). Une ligne sans « = » est ignorée ; une valeur sans
  libellé s'affiche telle quelle.
- **Bouton de téléchargement par ligne** (gap 3) — dans « Mes factures », la colonne « Facture » porte
  un bouton `outline` « PDF » (icône `Download`, nom accessible complet : « PDF de la facture 2026,
  parcelle 12 ») ; sous 640 px, « Télécharger le PDF » pleine largeur, 56 px. C'est l'**unique**
  action de la ligne : « une seule action par ligne » (§2.1) reste tenue. Sans PDF, la cellule dit
  « PDF non disponible » en `muted`, **sans bouton** : jamais un lien mort. L'adresse du PDF est
  demandée au clic, jamais écrite dans la page ; un échec se dit par une alerte ancrée
  `role="alert"`.

### 3.16 Formes retenues par s21 — payer sa facture

Écarts de la maquette `docs/designs/s21-redirection-paiement.md` (gaps 1 à 3), versés ici par le plan
de s21. Aucun ne crée de token ni de composant : ils composent l'existant.

- **Une action par colonne** (gap 1) — quand une ligne porte deux actions (« Payer » et « PDF »),
  chacune vit dans **sa** colonne (« Règlement », puis « Facture ») : une seule action par cellule, et
  « une seule action par ligne » (§2.1) se lit « une seule par colonne » pour ce cas. La colonne
  « Règlement » n'est rendue que si une facture de la liste est impayée. Sous 640 px, l'action
  principale d'abord (« Payer cette facture », `default`, pleine largeur, 56 px), puis le PDF
  (`outline`, 56 px).
- **Lien qui quitte le site** (gap 2) — il s'ouvre dans un **nouvel onglet**, annoncé dans le nom
  accessible (« … (s'ouvre dans un nouvel onglet) ») et par l'icône `ExternalLink` (16 px, §1.7) ;
  `rel="noopener noreferrer"`, aucun paramètre ajouté à l'adresse. Bouton `default` en `asChild` sur
  un `<a>` : c'est un lien, pas un formulaire.
- **Mention à la place d'une action** (gap 3) — sans lien valable, la cellule dit « Par virement » en
  `muted`, **sans bouton** (forme de « PDF non disponible », §3.15) ; sous 640 px, « À régler par
  virement. ». Une seule phrase pour la carte, sous l'introduction : `alert` neutre (`Info`, fond
  `muted`), qui renvoie au bureau par la page Contact. Aucune coordonnée bancaire écrite par le site.

### 3.17 Formes retenues par s28 — le courrier postal d'une campagne

Écarts de la maquette `docs/designs/s28-publipostage-pdf.md`, versés ici par le plan de s28. Aucun ne
crée de token ni de composant : ils composent l'existant.

- **Carte « Courrier postal »** — dans le détail d'une campagne, après « Destinataires » et avant le
  « Résumé » : phrase d'usage, compteur `dl` (forme du §3.13 : fiches sans adresse email, dont sans
  domicile, date portée sur les lettres), homonymes en `alert` `warning` + `AlertTriangle` avec la
  liste écrite à filet gauche 2 px, fiches sans domicile en `alert` neutre fond `muted` (chaque nom en
  lien vers sa fiche), puis le bouton `default` « Télécharger le PDF du courrier » et le bouton
  `outline` « Télécharger la page de calage » (icône `Download` 20 px, 48 px en bureau, pleine largeur
  56 px empilés sous 640 px). Vide (aucune fiche sans email) ou campagne antérieure au courrier : une
  `alert` neutre fond `muted`, **sans bouton ni compteur**. Chargement : bouton désactivé « Préparation
  du PDF… ». Succès : `alert` neutre + `CircleCheck`, pas de toast.
- **`radio-group` sans valeur par défaut** (gap 7) — permis quand la story interdit de choisir à la
  place de l'utilisateur (« rien n'est regroupé d'office », s28 critère 2) : aucune option cochée à
  l'ouverture. Le bouton reste actif ; un clic sans choix affiche le résumé `destructive` (bordure
  2 px, lien d'ancrage vers le groupe, focus porté sur le résumé), les options en bordure 2 px
  `destructive` et le message de champ (§3.1, §3.10).
- **Polices de la lettre** (ADR 066 §3) — corps et adresse en Public Sans Regular (instance du woff2
  du site) ; en-tête, objet et titres du corps en Source Serif 4 / 600 (le TTF du dépôt) : le moteur
  PDF ne sait pas embarquer deux instances du même woff2 variable. Le gras écrit par le bureau dans le
  corps est la Regular au trait épaissi, l'italique une oblique : la police du site n'a pas d'italique.

### 3.18 Formes retenues par s31 — les documents partagés

Écarts de la maquette `docs/designs/s31-documents-partages.md` (manques 1 et 2), versés ici par le
plan de s31 (ADR 069). Aucun ne crée de token ni de composant : ils composent l'existant.

- **Carte groupée par catégorie** — « Documents de l'association » dans l'espace membre, rendue dans
  les **trois** états de l'espace (avec parcelles, sans parcelle, sans fiche) : titre `h2`, `meta`,
  puis un groupe par catégorie (`h3` 17 px / 600, ordre alphabétique), documents du plus récent au plus
  ancien. Ligne : `FileText`, titre écrit par le bureau (jamais le nom du fichier), `meta` « Déposé le
  `jj/mm/aaaa` · PDF · `poids` » (`data`), **une seule action** `outline` « Télécharger » (`Download`
  20 px, nom accessible complet, pleine largeur 56 px sous 640 px). Le lien mène à la route authentifiée
  **par identifiant** (`/api/documents/{id}`), jamais à un chemin de stockage. Pied de carte vers la
  page Contact. Chargement : trois lignes `skeleton`, `aria-busy`.
- **Écran des catégories sans adresse de routage** (manque 1) — l'écran générique de s10/s23
  (`ReportCategoriesManager`) reçoit le paramètre `showRoutingEmail` (défaut : affichée). Pour un
  domaine qui n'envoie rien (les documents), la colonne et le champ du `dialog` disparaissent ; le
  `dialog` n'a plus qu'un champ, et le serveur n'écrit aucune adresse.

### 3.19 Formes retenues par s32 — les documents nominatifs

Écarts de la maquette `docs/designs/s32-documents-nominatifs.md` (manques 1, 2 et 5), versés ici par
le plan de s32 (ADR 073). Aucun ne crée de token ni de composant : ils composent l'existant.

- **Rapport ligne à ligne d'un dépôt de fichiers** (manque 1) — un lot part **un fichier par appel** ;
  pendant l'envoi, `progress` **déterminée** sans pourcentage écrit, la phrase porte le décompte
  (« 5 fichiers traités sur 12 », `aria-live="polite"`) puis « Envoi de {nom} », et le rapport se
  remplit sous la barre. À la fin : `alert` neutre `CircleCheck` (« Lot terminé : … »), compteur `dl`
  (Déposés · Écartés · Total, §3.13), `meta` « Ce rapport n'est pas conservé », tableau **Fichier**
  (`data`) · **Résultat** (`badge` « Déposé » `outline` / « Écarté » `destructive`) · **Fiche ou
  raison**, **écartés en tête** ; cartes empilées sous 640 px (§3.5). Le rapport reprend les réponses
  du serveur telles quelles : le navigateur ne rapproche rien.
- **Garde de sortie pendant un envoi** (manque 2) — `alert` `warning` + `AlertTriangle` (palette
  `warning`, §3.13 : un report, pas un refus) « Restez sur cette page jusqu'à la fin… », doublée d'un
  écouteur `beforeunload` posé **pendant l'envoi seulement** : le navigateur affiche sa propre
  confirmation, sans dialogue maison.
- **Titre commun d'un lot** (manque 5) — un champ « Titre des documents » partagé par tout le lot :
  le titre reste écrit par le bureau, jamais tiré du nom du fichier.
- **Règle de nommage écrite avant le formulaire** — `alert` neutre `muted` + `Info`, l'exemple en
  `data` montre la vraie forme de l'identifiant client Pennylane (« 3f2a…_facture-2026.pdf »).

### 3.20 Formes retenues par s50 — les entrées libres du menu

Écarts de la maquette `docs/designs/s50-navigation-liens-libres.md` (manques 1, 3 et 4), versés ici
par le plan de s50 (ADR 078). Aucun ne crée de token ni de composant : ils composent l'existant.

- **Entrée libre ajoutée et modifiée dans un `dialog` à deux champs** (manque 1) — sous la liste,
  deux boutons `outline` : « Ajouter une page » (le `popover` + `command` de s04b, inchangé) et
  « Ajouter une adresse », qui ouvre **le même `dialog`** que « Modifier » (Libellé, Adresse : la
  limite du `dialog` au §2.1). Pas de champ dans un `popover`. En modification, une phrase `meta` sous
  le titre rappelle qu'une adresse reste une adresse. Erreurs : §3.1 et §3.9 (résumé ancré à la
  soumission, message sous le champ, rendu aussi par le serveur) ; un échec sans champ s'écrit en tête
  du `dialog`, qui reste ouvert.
- **Ligne d'une entrée libre** — libellé 17 px / 500, **sans badge** (un badge est un statut). Une
  ligne `meta` **écrit** le type : « Adresse du site : » ou, précédé de `ExternalLink` 16 px décoratif,
  « Autre site : », puis l'adresse en `data`, coupée n'importe où (`overflow-wrap: anywhere`).
  `ExternalLink` ne paraît que **côté bureau**.
- **Menu public sans indice externe** (manque 3) — le §1.7 attache `ExternalLink` au lien qui ouvre un
  nouvel onglet ; un lien libre externe reste dans l'onglet (`rel="noopener noreferrer"`, aucun
  `target`) : rien à annoncer, rendu public inchangé.
- **Plafond du libellé : 40 caractères** (manque 4), mesuré après `trim()`, compteur du §3.9 ; adresse
  plafonnée à 2 048 caractères, sans compteur.

### 3.21 Formes retenues par s35b — la modération des petites annonces

Dernier des six manques du design `docs/designs/s35a-annonces-socle-membre.md` (manque 4), versé ici
par le plan de s35b (§3.18 est pris par s31). Aucun ne crée de token ni de composant : ils composent
l'existant.

- **File de modération** (écran E) — deux `card` : « À modérer (n) », la plus ancienne d'abord, et
  « Publiées (n) », la plus récente d'abord, 25 par page, « Précédent / Suivant » écrits. Colonnes
  **Reçue le** / **Publiée le** (`data`) · Catégorie · Titre (+ `meta` « Renvoyée après correction »)
  · Auteur (nom de la fiche) · **une seule action** `outline` : « Examiner » dans la file,
  « Supprimer » (`alert-dialog` qui nomme l'auteur) dans les publiées. Cartes empilées sous 640 px
  (§3.5). File vide : une phrase, pas d'action ; aucune catégorie : la phrase le dit et propose
  « Créer les catégories ». Une annonce rejetée n'attend rien du bureau : elle n'est dans aucune carte.
- **Examen** (écran F1) — `breadcrumb`, `h1` « Examiner l'annonce », liste de définitions Auteur (lien
  vers la fiche) · Catégorie · Reçue le (`jj/mm/aaaa hh:mm`) · Historique (§3.10) quand l'annonce a été
  renvoyée : « Rejetée le … : « motif », puis renvoyée après correction », **sans le nom du décideur**,
  qui n'est pas stocké. Puis une `card` « Ce que les membres liront » qui rend l'annonce **avec le
  composant de la page des membres** (§3.10, liste publique), sans identité. Trois décisions : un seul
  `default` « Accepter telle quelle », `outline` « Modifier puis accepter » et « Rejeter » ; empilées
  56 px sous 640 px, le principal en premier. « Supprimer l'annonce » sous un filet, comme la
  correction de l'auteur.
- **Rejet** (F2) — `dialog` à un champ, « Motif du rejet » (`textarea` + compteur sur 500), aide
  écrite ; motif vide : résumé ancré en tête et message sous le champ, `dialog` ouvert. Bouton
  `default` « Rejeter l'annonce », **pas `destructive`** : rien n'est perdu. Ancré en bas sous 640 px
  (§3.11).
- **Modifier puis accepter** (F3) — une page, pas un `dialog` (cinq champs) : le formulaire du membre
  pré-rempli, mêmes règles et mêmes erreurs, légende « Coordonnées de l'auteur dans l'annonce » ;
  `alert` neutre `Info` fond `muted` qui dit ce que l'auteur verra ; un seul `default` « Accepter avec
  ces modifications », `outline` « Annuler » vers l'examen.
- **Retour sur la file** (E3) — après une décision, `alert` neutre `CircleCheck` ancrée sous le titre
  (« Annonce acceptée : « … ». Elle est visible … dans « … ». » / « Annonce rejetée : … »), pas de
  toast ; une annonce déjà traitée ou supprimée entre-temps : `alert` `destructive` « Cette annonce
  n'est plus à modérer … Rien n'a été modifié. ».

### 3.22 Formes retenues par s34 — la voirie

Les cinq manques du design `docs/designs/s34-module-voirie.md`, versés ici par le plan de s34 (choix
16). Aucun ne crée de token ni de composant : ils composent l'existant.

- **Statut administrable** (manque 1) — un statut d'**état** d'un objet dont les libellés sont
  administrés par l'association (statuts de la voirie, ADR 082) n'a **qu'une seule forme** pour
  toutes ses valeurs : `badge` `outline`, texte `foreground`, sans point ni couleur. Aucune sémantique
  n'est attachée à un libellé que le bureau peut renommer. Les statuts de workflow (§3.10) gardent
  leurs formes par étape.
- **Image de contenu plus haute que 520 px** (manque 2, arbitrage A1) — sous l'image plafonnée à
  520 px, un **lien texte** « Ouvrir le plan en taille réelle (PNG, 1,8 Mo) » vers le fichier
  lui-même, dans le même onglet, format et poids écrits. Ni `dialog` d'agrandissement (la
  « visionneuse » reste un manque, §9), ni carte interactive, ni plan cliquable.
- **Liste publique en sections ordonnées à la main** (manque 3) — sur la colonne de lecture, un `h2`
  serif 26 px par section (« Chemins », puis « Portails »), éléments séparés par un filet, sans carte,
  dans l'ordre du bureau : nom 18 px / 600, badge sur la même ligne (dessous si la place manque), puis
  le message en `body-lg`, retours à la ligne conservés. Sans message, l'élément s'arrête au badge.
  Une section vide n'est pas rendue ; rien de publié : une phrase sans action.
- **Deux `<SortableList />` sur une page** (manque 4) — voir §2.4.
- **Entrée de barre et entrée libre du menu filtrées par module** (manque 5) — voir §2.1.
- **Plan dans la carte du bureau** (écran D) — aperçu réduit contenu sur bandeau `muted`, `meta`
  « Déposé le jj/mm/aaaa · PNG · 1,8 Mo », la description lue par les lecteurs d'écran déduite du nom
  de l'association (rien à saisir, forme s06), puis `file-upload` avec consignes **avant** l'échec et
  la limite réellement appliquée (5 Mo). Envoi : `progress` indéterminée et nom du fichier, l'aperçu
  actuel reste visible ; échec et succès en `alert` **dans la carte**.

### 3.23 Formes retenues par s38 — l'export des données

Les trois manques du design `docs/designs/s38-export-donnees.md`, versés ici par le plan de s38
(tâche 11). Aucun ne crée de token ni de composant : ils composent l'existant.

- **État d'une tâche de fond** (manque 1) — la composition « États d'un envoi » de §3.13 devient la
  forme générale de l'état d'un traitement en arrière-plan, hors envoi d'email : `badge`
  `secondary` « En préparation » (en cours), `outline` texte `muted-foreground` « Prête » (terminé),
  `destructive` « En échec » ; `outline` « Expirée » pour un résultat supprimé à échéance. Paires
  libellé / valeur en `dl` (forme « Compteur »), aucune barre de progression quand la source ne
  compte rien (§2.1). Pas de rafraîchissement automatique : un rechargement relit l'état.
- **`skeleton` sur une carte d'état** (manque 2) — exception à §2.1 : une carte qui attend une
  lecture derrière `<Suspense>` rend son titre et des lignes `skeleton`, `aria-busy="true"`, **aucun
  bouton** tant que l'état n'est pas lu ; le reste de la page est rendu d'emblée.
- **Entrée « Export des données »** (manque 3) — item sans icône du groupe « L'association » de la
  barre du bureau, après « Droits par rôle », filtré par l'action `association.data.export` comme
  les autres entrées (s37a).

### 3.24 Formes retenues par s40 — la copie des données d'un membre

Les manques du design `docs/designs/s40-export-membre.md`, versés ici par le plan de s40 (tâche 12).
Aucun ne crée de token ni de composant : ils composent l'existant.

- **État « livré » d'une tâche de fond** (manque 1) — après « Prête », la forme « terminé » de
  §3.23 s'étend à « Remise » : `badge` `outline` texte `muted-foreground`. « Remise » n'est pas un
  statut de la tâche : c'est un fait daté (une copie remise peut ensuite expirer). Côté membre, la
  paire « Téléchargée le » (date seule) suit le premier téléchargement.
- **Statut saisi à la main avec sa date** (manque 2) — « Marquer comme remise » : `dialog` à deux
  champs (§2.1, §3.11), champ date (§3.9, ni futur ni avant la date de départ, aide écrite) puis
  `radio-group` à deux options ; une seule saisie, la trace est une preuve. Forme générale pour le
  manque « Suivi du courrier » du §9.
- **Ordre des cartes de l'espace membre** (manque 6) — une carte métier nouvelle se place **juste
  avant** « Sécurité du compte », qui reste la dernière carte de l'espace.

---

## 4 · Le contenu — rendu public des cinq blocs

Le back-office compose des blocs typés ; voici ce que chacun **donne sur le site public**.

| Bloc                    | Rendu public                                                                                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Texte riche**     | Titres `h2`/`h3` seulement, gras, italique, listes, liens. Paragraphes 18 px / 1.65. Pas de tableau, pas de couleur de texte.                                                                                             |
| **2 · Image + légende** | `<figure>` + `<figcaption>`. **La légende est du texte, jamais incrustée dans l'image.** Ratio libre, hauteur plafonnée à 520 px, `loading="lazy"`. **`alt` obligatoire à la saisie — sinon la publication est refusée.** |
| **3 · Document PDF**    | Support des **analyses d'eau**. Titre écrit par le bureau (**jamais le nom du fichier**), résultat en clair, poids annoncé. Consultable sans compte, ouverture en nouvel onglet annoncée au lecteur d'écran.              |
| **4 · Galerie**         | Grille de 3 (2 sous 900 px, 1 sous 640 px), vignettes 1:1. Au clic, `dialog` avec « Précédente / Suivante » **écrits**. Au-delà de 6 vignettes, une tuile de report.                                                      |
| **5 · Encart**          | **Le seul bloc où la teinte s'exprime** : `accent-foreground` sur `accent` (8,9:1). Un titre facultatif, du texte, des liens. **Jamais de bouton dedans. Deux encarts consécutifs interdits.**                            |

### L'état « le fichier est absent » — la règle à ne pas rater

- **Vue du bureau** : « Ce bloc PDF n'a pas de fichier. Il n'apparaît pas sur le site public tant
  qu'un document n'est pas déposé », avec « Déposer le document » et « Supprimer le bloc ».
- **Vue du public** : **rien.** Un bloc incomplet est **omis du rendu**, jamais affiché en boîte
  vide ni en icône cassée. Même règle pour une image sans fichier et une galerie vide.
  _La page ne montre jamais son propre échec à un visiteur._

### Mobile

Gouttière 18 px, **sauf l'image et la galerie qui passent pleine largeur, sans marge**.
Espacement entre blocs ramené à 24 px. Galerie en une colonne, vignettes 4:3, report après deux
photos. Bloc PDF : bouton pleine largeur sous le titre. **Texte long : aucune troncature, aucun
« lire la suite »** — le déroulé est plus simple qu'un pli.

---

## 5 · L'email — un médium à part

`react-email`, envoi via Brevo. **Les règles du web ne s'y appliquent pas.**

### 5.1 Contraintes du médium

- Largeur **600 px**, tables imbriquées, `role="presentation"`, styles en ligne uniquement.
  **Aucune variable CSS, aucun utilitaire Tailwind.** Une seule colonne, pas de flex ni de grid.
- ⚠️ **Aucun OKLCH** : chaque couleur en hexadécimal, figée dans une constante partagée.
- **Pas de police web** : `Georgia, serif` pour les titres, `Helvetica, Arial, sans-serif` pour le
  texte — repli assumé de Source Serif 4 et Public Sans. Corps **17 px**, interlignage 1,6,
  titres 24 px.
- Images bloquées par défaut : **rien d'indispensable dans une image**. Le logo porte un `alt` qui
  est le nom de l'association, et l'en-tête reste lisible sans lui.
- Boutons **en tables** (pas de `<button>`), hauteur ≥ 48 px, et **toujours doublés d'une URL en
  clair juste dessous** — un lien qui ne se clique pas doit pouvoir se recopier.

### 5.2 Mode sombre forcé (Outlook, Gmail Android)

Le web s'affiche en clair seul (ADR 033), mais l'email reste un cas à part :
**certains clients l'imposent**, sans rapport avec le thème choisi sur le site.

- **Doit rester lisible** : texte du corps, libellé du bouton, URL en clair, pied de page — donc
  en encre sur blanc, jamais en gris clair sur gris.
- **Peut être sacrifié** : fond ambre, teinte de l'association dans l'en-tête, filets. Aucun ne
  porte d'information.
- Pas de texte blanc sur fond coloré **sauf** dans le bouton, qui reçoit
  `color:#ffffff !important` et un fond hérité en table.
- Logo fourni en PNG transparent **et** en variante sur pastille blanche : une inversion ne doit
  pas l'effacer.

**Jumelles sombres — arrêtées le 23/09/2026 (planche P9).** Tant qu'on subit l'inversion du client,
le rendu est hors de contrôle : un fond forcé en sombre sous un bouton `#193E57` tombe à ≈ 1,6:1.
Ces sept valeurs reprennent la main, servies par `@media (prefers-color-scheme: dark)` **et**
`[data-ogsc]` (Outlook). Elles n'existent pas encore dans `src/lib/emails/theme.ts` : la story qui
envoie le premier email concerné les y porte.

| Clé          | Clair     | Sombre    | Contraste sombre         |
| ------------ | --------- | --------- | ------------------------ |
| `background` | `#FFFFFF` | `#171A1E` | —                        |
| `text`       | `#151B21` | `#E8EBEF` | 14,69:1                  |
| `textMuted`  | `#4C5760` | `#9DA6AE` | 7,07:1                   |
| `rule`       | `#DFE1E5` | `#32363A` | —                        |
| `buttonBg`   | `#193E57` | `#2063B0` | —                        |
| `buttonText` | `#FFFFFF` | `#FFFFFF` | 6,05:1 — **blanc forcé** |
| `link`       | `#00579A` | `#8CC3FC` | 9,43:1                   |

Le bouton reste **toujours doublé de l'URL en clair** : c'est ce qui sauve l'envoi quand le client
réécrit les couleurs malgré tout.

### 5.3 Table de transposition OKLCH → hexadécimal

Ces valeurs sont les **jumelles canoniques** des tokens. Elles vivent dans **un seul fichier**
(`src/lib/emails/theme.ts`) et ne sont jamais retapées dans un modèle. Toute évolution d'un token
impose la mise à jour de sa jumelle — **c'est le seul endroit du produit où une couleur est
dupliquée, et c'est assumé**.

| Token                       | OKLCH                    | Hex email | Usage dans l'email                          |
| --------------------------- | ------------------------ | --------- | ------------------------------------------- |
| `background`                | `oklch(1 0 0)`           | `#FFFFFF` | fond du corps                               |
| `foreground`                | `oklch(0.22 0.015 250)`  | `#1B1E26` | texte courant, titres                       |
| `muted`                     | `oklch(0.972 0.005 240)` | `#F6F7F8` | fond du pied, encarts neutres               |
| `muted-foreground`          | `oklch(0.45 0.02 245)`   | `#52565E` | mentions du pied, tailles de fichier        |
| `border`                    | `oklch(0.90 0.008 245)`  | `#DFE1E5` | filets, bordures de table                   |
| `input`                     | `oklch(0.66 0.014 245)`  | `#8E939C` | contour du bouton secondaire                |
| `primary`                   | `oklch(0.35 0.06 240)`   | `#2C3F63` | fond du bouton principal                    |
| `primary-foreground`        | `oklch(0.985 0.003 240)` | `#FDFDFE` | libellé du bouton principal                 |
| `link`                      | `oklch(0.45 0.13 250)`   | `#2B57A8` | liens, URL en clair                         |
| `destructive`               | `oklch(0.48 0.17 27)`    | `#B32317` | filet du dernier rappel                     |
| `warning`                   | `oklch(0.94 0.06 75)`    | `#F7E6C4` | fond du deuxième rappel, encart d'attention |
| `warning-border`            | `oklch(0.72 0.12 70)`    | `#C9922F` | filet du deuxième rappel                    |
| `warning-foreground`        | `oklch(0.30 0.08 60)`    | `#5A3B12` | texte sur fond ambre                        |
| `accent-solid` (h 195)      | `oklch(0.55 0.10 195)`   | `#17849B` | filet de l'en-tête                          |
| `accent` (h 195)            | `oklch(0.958 0.024 195)` | `#E8F5F8` | fond de l'en-tête, encart                   |
| `accent-foreground` (h 195) | `oklch(0.38 0.08 195)`   | `#185A66` | nom de l'association                        |

Les six teintes d'accent sont **précalculées** (§1.2) ; le serveur injecte le triplet de
l'association au moment du rendu.

### 5.4 ⚠️ Deux pieds de page, pas un

Point structurant, et juridique autant que visuel.

| Nature          | Envois                                              | Pied de page                                                                     |
| --------------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Facultative** | actualité, campagne libre, publication après AG     | **Bouton de désinscription visible** — pas un lien perdu dans une ligne de 12 px |
| **Statutaire**  | convocation, mise à disposition de facture, relance | Une phrase qui explique pourquoi l'envoi continue, **puis le bouton conservé**   |

**Troisième cas — le transactionnel** (lien de connexion, s03) : ni désinscription ni renvoi aux
préférences, puisque l'envoi répond à une demande de la personne elle-même. Le pied dit **pourquoi
l'email arrive** : « Cet email vous est envoyé parce qu'une connexion a été demandée avec votre
adresse sur le site de {nom}. » Fond `muted`, texte `muted-foreground`.

**Quatrième nature — la notification interne au bureau** (message reçu depuis `/contact`, s08) :
personne ne l'a demandée, mais elle est adressée à une **adresse de fonction** que l'association a
choisie dans ses réglages, pas à un membre. Elle **reprend telle quelle la forme du pied
transactionnel** — ni désinscription ni renvoi aux préférences, fond `muted`, texte
`muted-foreground` — et dit pourquoi elle arrive à cette adresse : « Cet email vous est envoyé parce
qu'un visiteur a écrit au bureau depuis la page Contact du site de {nom}, et que cette adresse est
celle que l'association a choisie pour être avertie. » Changer l'adresse se fait dans les réglages
de l'association, pas depuis l'email. C'est une **nature** d'envoi, pas un gabarit nouveau.

**Cinquième nature — la notification à un membre** (`member_notification`, s40) : un email qui
répond à une demande du membre hors campagne (sa copie de données prête). Décomptée du budget et
reportable, comme la notification au bureau ; pied **transactionnel** qui dit pourquoi l'email
arrive (« … parce que vous avez demandé une copie de vos données sur le site de {nom}. »). Elle
porte un bouton en table doublé de l'URL en clair (§5.1) vers l'écran, jamais vers un fichier.

**Le ton de la phrase statutaire est décisif** : elle dit _pourquoi_ (« vous êtes propriétaire
d'une parcelle du domaine »), pas _que c'est comme ça_. **Interdit : « vous ne pouvez pas vous
désinscrire ».** La nature d'un envoi se lit dans les réglages de l'association, par type d'envoi,
et se fige sur la campagne à l'envoi (s27b, ADR 064).

**Le bouton de désinscription reste sur un envoi statutaire** (s27b, gap 1 du design ; PRD : un
lien de désinscription sur tout envoi de masse). Il ne désinscrit que des envois facultatifs, et son
libellé le dit : « Ne plus recevoir les campagnes facultatives ». Il remplace le renvoi à des
« préférences » qui n'existent pas. Au-dessus du bouton, la phrase statutaire : « Ce message vous
parvient même si vous vous êtes désinscrit des campagnes : votre appartenance à {association} vous
engage à en être informé. » Le pied facultatif garde son bouton « Ne plus recevoir ces campagnes »
et, sur les deux natures, la phrase « Se désinscrire ne vous prive d'aucune information
obligatoire ». L'URL en clair et l'en-tête `List-Unsubscribe` restent sur les deux natures.

### 5.5 Les huit envois maquettés

> s40 (manque 4) : le gabarit de notification de s38 reçoit, pour la copie de données prête, le
> **bouton en table doublé de l'URL en clair** du §5.1 entre le corps et le pied
> (`src/lib/emails/member-data-copy-ready-email.tsx`) ; jumelles sombres de §5.2 par les classes du
> thème. Forme décrite, à reprendre pour toute notification qui mène à un écran.

| Envoi                      | Nature         | Ce qui le caractérise                                                                                                                                                                                                                                                                                 |
| -------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Lien magique**           | transactionnel | Une seule action, centrée, 19 px, au-dessus de la ligne de flottaison mobile. **Aucune actualité, aucun rappel de cotisation : rien qui puisse détourner le clic.** C'est la porte d'entrée de 300 personnes âgées.                                                                                   |
| **Invitation initiale**    | statutaire     | Explique le fonctionnement en trois étapes numérotées, insiste sur « aucun mot de passe à retenir », donne le téléphone du bureau.                                                                                                                                                                    |
| **Convocation à l'AG**     | statutaire     | Date, lieu, modalités de vote en table ; ordre du jour numéroté ; pièces jointes avec poids.                                                                                                                                                                                                          |
| **Facture disponible**     | statutaire     | **Doublon volontaire assumé** de l'envoi du comptable : le corps dit explicitement « il s'agit bien du même document : cet email ne demande pas un second règlement ».                                                                                                                                |
| **Relance d'impayé**       | statutaire     | Trois niveaux — 15 j, 45 j, 90 j. Voir ci-dessous.                                                                                                                                                                                                                                                    |
| **Publication après l'AG** | facultative    | Liste de documents avec poids ; mention « aussi disponibles en version papier sur demande ».                                                                                                                                                                                                          |
| **Campagne libre**         | facultative    | Même habillage, image facultative dont le texte se passe, pied avec désinscription.                                                                                                                                                                                                                   |
| **Confirmer une adresse**  | transactionnel | Gabarit du lien magique (s54) : une seule action « Confirmer cette adresse », doublée de l'URL en clair ; qui l'a ajoutée, pour quelle fiche et quelles parcelles, jusqu'à quand. « Sans confirmation, l'adresse ne reçoit rien et ne donne accès à rien. » Pied transactionnel, sans désinscription. |

**Les trois relances — ferme, jamais humiliant.** Elles se distinguent par le **filet supérieur**
(gris → ambre → rouge), l'étiquette de rang écrite en clair, et la fermeté du texte — **jamais
par la taille du titre ni par des majuscules**. Aucune n'emploie « mauvais payeur », « mise en
demeure » ni le tutoiement du reproche. **Chacune propose au moins une porte de sortie** : « si
vous avez déjà payé, écrivez-nous », « un échelonnement est possible, il suffit de le demander »,
« un appel suffit ». Le destinataire est un voisin et un adhérent.

### 5.6 Variables et objets

Variables : `{prénom} {nom}` · `{parcelle}` · `{montant}` · `{échéance}` · `{date_ag}` ·
`{lien_magique}` · `{nom_association}`. Chaque modèle déclare sa liste **et un jeu de valeurs de
repli : un email dont une variable manque ne partira pas.**

**`{factures}` — la variable de liste de la relance automatique (s29, ADR 070 §9)**. Reconnue dans le
**texte** de la relance seulement (refusée dans son objet, dans le composeur et partout ailleurs). Elle
rend une **liste à puces** Markdown, une puce par facture impayée de l'échéance des fiches du
destinataire : « Facture 2026, parcelle 12 : 320,00 €, à régler avant le 31/03/2026 » (objet de la
facture selon le modèle du tenant, montant en euros, date `jj/mm/aaaa` ; sans parcelle, la mention est
omise). Elle est relue à l'envoi et à la génération d'une lettre, et se place seule sur sa ligne.
Aucun lien de paiement dans la liste.

**Les variables des documents (s36, ADR 074 §2)** : `{nom}` · `{parcelle}` · `{date}` ·
`{association}`. Ce sont celles des campagnes plus `{association}` (nom affiché de l'association),
propre aux modèles de documents : elle n'est pas reconnue dans les emails. `{date}` vaut la date
choisie à la génération (aujourd'hui par défaut). Un modèle qui contient une autre variable n'est pas
enregistré ; le message de champ nomme chaque variable fautive et rappelle les quatre possibles.

**Les objets — la moitié du travail** : toujours préfixés « ASL La Fourche — » (une boîte
encombrée doit trier au premier mot). Le préfixe est posé **une seule fois, par le gabarit de
campagne** (`finalSubject`) : l'objet saisi ou figé d'un envoi s'écrit sans le nom de
l'association (s42b : « Votre espace membre vous attend ») · 60 caractères maximum, l'information d'abord
(« Convocation à l'AG du 10 octobre », pas « Information importante ») · **jamais de majuscules,
jamais d'emoji, jamais « URGENT »** · pré-en-tête obligatoire de 90 caractères qui complète
l'objet sans le répéter · réponse dirigée vers une boîte **réellement lue** par le bureau.

---

## 6 · Le papier — l'autre médium

**100 propriétaires sur 400 n'ont aucune adresse email.** Le publipostage les réintègre dans le
même flux, sans double saisie : le bureau écrit une fois, le moteur choisit l'email ou la lettre
selon le mode de contact. **La lettre dit la même chose que l'email** — là où l'email a un lien,
la lettre a l'information écrite.

### 6.1 La lettre de publipostage — A4 recto, noir et blanc

```
format   A4 portrait, recto seul
marges   20 mm gauche/droite · 15 mm haut · 20 mm bas (zone non imprimable)
fenêtre  100 × 35 mm (enveloppe DL 110 × 220)
         x = 20 mm · y = 45 mm (NF Z 11-011)
adresse  cadre 90 × 25 mm dans la fenêtre, garde de 5 mm sur les 4 côtés
         4 lignes max, 12 pt, sans gras
corps    12,5 pt / 1.7 — plancher 11 pt
objet    13 pt / 600
```

⚠️ **Mesures à confirmer avant la première impression** — c'est une contrainte physique qui ne se
rattrape pas. Une **page de calage** imprimable (repères de fenêtre en traits fins) est fournie
avec le premier lot : le bureau la glisse dans une enveloppe réelle avant de lancer 100 pages.

**Page de calage et décalage (s28, ADR 067)** — la page de calage se télécharge **à part du lot**,
toujours disponible depuis la carte « Courrier postal » : contour de la fenêtre (filet 0,5 pt), cadre
de l'adresse en tirets (0,5 pt), une adresse d'exemple à sa place réelle, les deux plis en trois, et
le décalage appliqué écrit en clair. Deux réglages d'association, « Décalage horizontal » et
« Décalage vertical » de l'adresse (carte « Courrier » des Réglages), en mm entiers de −10 à +10,
0 par défaut, déplacent **le seul cadre de l'adresse**, sur les lettres et sur la page de calage. Les
mesures ci-dessus restent des constantes de code (`src/lib/letters/letter-geometry.ts`) : le décalage
est le moyen de les corriger sans livraison. Bloc à 4 lignes au plus : le libellé d'entreprise est
omis s'il égale le nom, le complément rejoint la ligne d'adresse (« , complément ») si le bloc
dépasserait 4 lignes. Une fiche sans domicile reçoit sa lettre au **terrain**, sinon au **nom seul**,
signalée au bureau avant la génération.

**Ligne d'adresse plus large que le cadre (s28, arbitrage du 20/11/2026)** — chaque ligne du bloc
est mesurée sur la police embarquée contre la largeur du cadre (90 mm) : le corps se réduit de 12 pt
par demi-point jusqu'à **10 pt au plus petit** ; si une ligne ne tient toujours pas, elle est
**coupée après une virgule**, la virgule restant en fin de ligne, dans la limite de 4 lignes. Si cela
ne suffit pas, la lettre est produite au plancher et **signalée dans la carte** avec un lien vers la
fiche, comme les lettres adressées au terrain : l'adresse est à raccourcir sur la fiche. Le bord droit
de chaque ligne reste dans le cadre, décalage compris.

**Lettre plus longue qu'une page (s28, arbitrage du 20/11/2026)** — le lot est une **suite de
lettres**, plus « une page par lettre » : chaque lettre commence sur une nouvelle page. Le corps est
borné, sur chaque page, de son début jusqu'à **4 mm au-dessus du filet du pied** ; il prend d'abord la
plus grande taille qui tient sur la première page (12,5 pt, plancher 11 pt), et ce qui déborde encore
continue sur une **page de suite** : mêmes marges (20/20/15/20 mm), pied redessiné à l'identique,
repère en tête à la marge haute « <Nom du destinataire> — suite, page n/N » (10 pt), corps 10 mm
sous le repère. Aucun texte du corps sous le haut du pied, aucun texte hors des marges ; une
citation coupée garde ses bords sur chaque page. Le nombre de pages est connu à la génération : la
carte annonce « N lettres, M pages » quand le lot compte plus de pages que de lettres.

**Textes du pied, de l'en-tête et du repère (s28, revue du 20/11/2026)** — aucun texte ne dépasse
la largeur utile, 170 mm entre les marges de 20 mm. Le pied tient dans ses 16 mm, au-dessus de la
marge basse : la phrase postale (9 pt) sur une ligne, 2 mm sous le filet, puis les **mentions
légales passées à la ligne** sur la largeur utile, à 8 pt, réduites par demi-point jusqu'à **6 pt
au plus petit** si elles ne tiennent pas dans la hauteur restante (500 caractères y tiennent) ; au
plancher, ce qui déborde encore est coupé en « … ». Le nom de l'association dans l'en-tête (14 pt)
se réduit jusqu'à **11 pt**, puis se coupe en « … ». Le repère de suite (10 pt) se réduit jusqu'à
**8 pt**, puis **seul le nom du destinataire** se coupe en « … » : « suite, page n/N » reste
toujours lisible.

**Noir et blanc — l'information ne passe jamais par la couleur.** Aucun aplat, aucune trame grise
sous du texte : filets noirs 0,5 pt, cadres 1 pt. Logo en version **monochrome**, testé à 300 dpi.
Les niveaux de relance se distinguent par l'**objet écrit** (« Deuxième rappel »), pas par un
filet coloré comme en email. **Pas de QR code seul** : toute adresse web est aussi écrite en
clair, en 12 pt.

**Équivalences email → lettre**

| Email                      | Lettre                                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bouton « Voir ma facture » | La facture **jointe au courrier** + l'adresse du site en clair                                                                                                          |
| Lien magique de connexion  | **Rien** — ces membres n'ont pas de compte et n'en auront pas : ni lien, ni promesse d'accès. Le courrier de lancement (s42b) donne l'adresse publique du site en clair |
| Liste de PDF cliquables    | Liste des pièces + « disponibles sur demande auprès du bureau »                                                                                                         |
| Pied avec désinscription   | « Courrier envoyé par voie postale, faute d'adresse email connue »                                                                                                      |
| Encart teinté              | Cadre noir 1 pt, même texte                                                                                                                                             |

### 6.2 Règles d'impression du site

Une seule feuille de style couvre les trois documents imprimés par les membres : une **facture**,
un **document nominatif ou partagé**, une **analyse d'eau**.

- **Disparaît** — navigation, barre latérale, pied de site, boutons et champs, bandeau d'alerte,
  bandeau de simulation, fils d'Ariane, blocs « voir aussi », images décoratives.
- **Apparaît** — en-tête avec logo monochrome et nom de l'association, **URL en clair sous chaque
  lien** (`a[href]:after`), date d'impression et adresse de la page en pied, mention « document
  personnel » sur les pièces nominatives, numérotation « page x/y ».
- **Se transforme** — texte 12 pt / 1.5, titres 16 et 14 pt, tout en noir sur blanc, fonds
  supprimés, encarts en cadres 1 pt, tableaux avec en-tête répété
  (`thead` + `display:table-header-group`).
- **Ne se coupe jamais** — `break-inside: avoid` sur les lignes de tableau, les encarts, les blocs
  signature et les cartes de document. Marges de page 15 mm.

### 6.3 Gabarit de document institutionnel

> **Cible non réalisée** (s36, manque 1 du design, ADR 074 §3). Les modèles de documents de s36
> impriment la **lettre de publipostage** (§6.1) du moteur de s28 : en-tête au nom de l'association,
> bloc adresse, « Le {date} », « Objet : … », corps, pied « Document établi par le bureau de
> l'association. » puis mentions légales. Aucun réglage ne porte un signataire, des coordonnées, un
> lieu ni un numéro de pièce ; le lot de s36 dépose un PDF par fiche (critère 3), sans fichier
> regroupé ni bordereau. Ce gabarit reste à amender ou à réserver à une story ultérieure.

Un seul gabarit couvre convocation, procès-verbal et courrier type, généré à l'unité **ou en
lot** : **1.** en-tête (logo monochrome, nom et statut, coordonnées, date et lieu) · **2.**
références (numéro de pièce, objet en une ligne, destinataire si nominatif) · **3.** titre 16 pt
Source Serif 4, **jamais en capitales** · **4.** corps 12,5 pt / 1.7, listes numérotées pour les
ordres du jour et les résolutions · **5.** signature (nom, fonction, zone de 52 px, **jamais
coupée entre deux pages**) · **6.** pied (coordonnées, « page x/y », date de génération).

**En génération de lot** : un **seul fichier** PDF, une page par destinataire, **trié par nom pour
suivre l'ordre de mise sous pli**, avec un bordereau récapitulatif en ouverture (nombre de plis,
date, campagne).

---

## 7 · La connexion — lien magique seul

Pas de mot de passe à retenir pour les membres, pas d'inscription libre : les comptes sont créés par le
bureau. (Le mot de passe existant reste disponible, au moins pour le SuperAdmin — arbitrage du 19 septembre
2026.) Le membre
saisit son adresse, reçoit un lien valable **20 minutes**, clique, il est connecté. _(4 heures jusqu'à l'arbitrage du 19 septembre 2026.)_

| Écran                               | Ce qui le caractérise                                                                                                                                                                                                                                                                           |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Saisie de l'adresse**         | Un seul champ. « Il n'y a **aucun mot de passe** à retenir. » Un encart bas de page : « Vous n'avez pas d'adresse email ? Les documents vous sont envoyés par **courrier** — appelez le bureau. »                                                                                               |
| **2 · Consultez votre boîte mail**  | **L'écran le plus important.** Dit quoi faire, que le lien vaut 20 minutes, et **« Rien n'arrive ? »** en trois étapes numérotées (patienter, regarder les indésirables, vérifier l'adresse). « Renvoyer un lien » **désactivé 60 s avec compte à rebours écrit**. Puis le téléphone du bureau. |
| **3 · Lien expiré ou déjà utilisé** | « **Vous n'avez rien fait de mal** : il suffit d'en demander un nouveau. » Explique que l'usage unique est ce qui protège l'espace.                                                                                                                                                             |
| **4 · Adresse inconnue**            | Voir ci-dessous.                                                                                                                                                                                                                                                                                |
| **5 · Déjà connecté**               | « Inutile de demander un nouveau lien : votre espace est ouvert. »                                                                                                                                                                                                                              |
| **6 · Déconnexion**                 | « Vos documents restent disponibles… **Il n'y a pas de mot de passe à retrouver.** »                                                                                                                                                                                                            |

**Une page publique à bouton** (s54, ADR 056 §5) : un lien reçu par email qui doit **écrire**
(confirmer une adresse, comme se désinscrire en s25) ouvre une page qui **montre** l'action et ne
l'exécute qu'au clic sur un bouton : les anti-virus de messagerie ouvrent les liens tout seuls.
Lien inutilisable (expiré, annulé, déjà servi) : un seul message, sur le ton de l'écran 3
(« Ce lien ne sert plus. Vous n'avez rien fait de mal. »), aucune cause devinable de l'extérieur.

**L'écran 4 — sécurité sans dureté.** Le message ne dit **jamais** « cette adresse est inconnue » :
il dirait à un inconnu qui est adhérent. Il est donc **conditionnel** (« Si cette adresse est
enregistrée, le lien est parti ») et **strictement identique à l'écran 2 en durée d'affichage et
en temps de réponse serveur**.

La compensation est humaine : au lieu d'un échec sec, l'écran **explique les deux causes
possibles** — l'adresse enregistrée est une autre, ou bien _aucune adresse n'est enregistrée pour
votre parcelle, vous recevez vos documents par courrier, et c'est normal_ — puis offre un vrai
secours, le téléphone du bureau. **Personne n'est renvoyé à une impasse.**

**Règles du parcours** — un seul champ `type="email"`, `autocomplete="email"`, `inputmode="email"`,
sans majuscule automatique · **aucun captcha visible**, limitation par débit côté serveur
(3 demandes / 15 min / adresse) · le lien ouvre l'espace **directement**, aucune page
intermédiaire « connexion en cours » · session de **30 jours** — un membre qui revient deux fois
par an ne recommence pas à chaque visite · **zéro jargon à l'écran**.

---

## 8 · Do / Don't

- ✅ Sobre, aéré, très lisible. Registre de service public local, pas de startup.
- ✅ **Le mot porte l'information ; la couleur ne fait que renforcer.**
- ✅ Icône **+** libellé. Cibles 44 × 44 minimum.
- ✅ Une seule action attendue par écran, en `default` ; le reste en `outline`.
- ✅ Un message d'erreur dit ce qui est perdu — et le plus souvent, que rien ne l'est.
- ✅ Toute voie d'interaction fine (glisser-déposer) a **une alternative de premier rang**.
- ✅ Un échec n'est jamais montré au visiteur : un bloc incomplet est omis, pas affiché cassé.
- ❌ Dégradés spectaculaires, verre dépoli, ombres portées lourdes, animations d'apparition.
- ❌ Densité de tableau de bord SaaS, surtout côté membre : il vient chercher une chose.
- ❌ Texte courant sous 17 px. Placeholder en guise de libellé. Astérisque pour l'obligatoire.
- ❌ `tabs` ou `sidebar` côté membre. Menu d'icônes en bout de ligne de tableau.
- ❌ Une information importante dans un toast, un tooltip ou un `collapsible`.
- ❌ L'accent du tenant sur un bouton, ou comme unique porteur d'un statut.
- ❌ Défilement infini. Action au survol seul. `outline: none`.
- ❌ En email : OKLCH, police web, flex/grid, bouton sans URL en clair dessous.
- ❌ Sur papier : couleur porteuse d'information, QR code seul, adresse web non écrite en clair.
- ❌ Le jargon technique à l'écran : « lien magique », « token », « OTP », « authentification ».

---

## 9 · Manques signalés — à combler, jamais à deviner

Aucun de ces points n'a été comblé par une invention : ce sont des **décisions à prendre**, pas
des composants à improviser. À traiter en `/ks-design` ou `/ks-research` de la story concernée.

### ⚠️ Deux bloquent une story entière

- **Page de préférences d'envoi** — cible du lien de désinscription. Il doit bien mener quelque
  part : sans cet écran, le pied facultatif de tous les emails est un lien mort. _(s25, s27)_
- **Écran « préparer l'envoi papier »** — aperçu du lot, nombre de plis, réimpression d'une page
  isolée, marquage « envoyé le… ». Aucun des 37 composants ne le couvre. _(s28)_ **Partiellement
  couvert par s28** (§3.17) : la carte « Courrier postal » compose la génération du PDF, le
  signalement des homonymes et l'état « pas de courrier ». Restent ouverts la réimpression d'une
  page isolée, le marquage d'envoi, le suivi du courrier et les retours PND (tableau ci-dessous).

### Les autres

| Domaine   | Manque                                                                                                                                                                                                                                                                                                                                                                                                                                | Story            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Email     | **Version texte brut** de chaque modèle — exigée par les filtres anti-spam, à écrire en même temps que le HTML                                                                                                                                                                                                                                                                                                                        | s25              |
| Email     | **Journal des envois par membre** (quoi, quand, ouvert ou non) — nécessaire au bureau pour savoir qui relancer par courrier                                                                                                                                                                                                                                                                                                           | s30, s29         |
| Papier    | Composant de **prévisualisation PDF paginée** en back-office                                                                                                                                                                                                                                                                                                                                                                          | s28, s36         |
| Papier    | **Suivi du courrier** — un envoi papier n'a ni ouverture ni clic : le journal doit accepter un statut saisi à la main (« posté le 12/09 »)                                                                                                                                                                                                                                                                                            | s28              |
| Papier    | **Retours de courrier (PND)** — où le bureau les note, et ce que devient le membre concerné                                                                                                                                                                                                                                                                                                                                           | s28, s12         |
| Blocs     | **Visionneuse de galerie** — `dialog` couvre la coquille, pas la navigation entre images (flèches, balayage, compteur « 3 sur 10 »)                                                                                                                                                                                                                                                                                                   | s04              |
| Blocs     | ~~**Bloc « analyses d'eau » dédié** ou réemploi du bloc PDF~~ — **tranché le 23/09/2026** : ni l'un ni l'autre. Une analyse est un modèle à champs fixes (ADR 007) avec son écran de saisie et sa page publique ; le bloc PDF ne sait ni trier par date ni publier en une soumission                                                                                                                                                  | s09              |
| Édition   | Les **cinq aperçus miniatures** du sélecteur de blocs (dessins à maintenir avec la charte)                                                                                                                                                                                                                                                                                                                                            | s04              |
| Connexion | **Téléphone du bureau** — demandé par les écrans de connexion (§7), le lien magique et l'invitation initiale (§5.5, s42a, s42b), mais aucun réglage ne le porte. Depuis s03, les phrases se lisent sans numéro (« appelez le bureau de votre association ») ; le numéro viendra avec une clé dédiée du registre des paramètres                                                                                                        | à désigner, s42b |
| Connexion | ~~**Changement d'adresse email par le membre**~~ — **tranché le 23/10/2026** (ADR 040), **rouvert et retranché le 16/11/2026** (ADR 056) : le membre ajoute des adresses et modifie la sienne depuis « Mes adresses email » ; chacune n'est active qu'après confirmation par lien, l'ancienne restant valable d'ici là ; il ne retire rien et écrit au bureau pour cela                                                               | s16, s54         |
| Connexion | **Lien cliqué après suppression du compte** par le bureau                                                                                                                                                                                                                                                                                                                                                                             | s03, s14         |
| Relevé    | **Relevé en série hors ligne** (s17) : stockage local avec synchronisation, ou simple tolérance aux coupures ?                                                                                                                                                                                                                                                                                                                        | s17              |
| Tenant    | **Icônes d'application par association** (écran d'accueil mobile, manifeste) — aucune couverture. Le **favicon**, lui, est couvert depuis s01b : fichier distinct fourni par l'association, monogramme par défaut (§1.8)                                                                                                                                                                                                              | s11              |
| SEO       | ~~**Image de partage social**~~ — **tranché par s11** : image propre à la page, sinon gabarit de repli généré **1200 × 630** (1,91:1), marges 64 px, logo ou monogramme de `<AssociationMark />` 240 × 240, écart 40 px, nom en Source Serif 4 / 600 à 72 px, centré, deux lignes au plus ; fond **surface** et encre de la teinte (hex du §1.2, `src/lib/seo/share-image-colors.ts`). Rien d'autre sur l'image                       | s11              |
| Divers    | **Page 404** — évoquée dans la livraison n° 1 (« renvoie vers l'accueil, les actualités et le contact »), jamais maquettée                                                                                                                                                                                                                                                                                                            | s11              |
| Divers    | ~~**Photo manquante sur une fiche du bureau**~~ — **tranché le 23/09/2026** : les initiales de la personne, jamais une silhouette ni le monogramme de l'association. Règle complète en §3.9                                                                                                                                                                                                                                           | s06              |
| Tableau   | **Deux actions sur une ligne** (s48, écran 1) — la règle dit « une seule action par ligne ». Proposition de la maquette : « Agir à sa place » (`outline`, icône `UserRoundCog`) puis « Retirer » ; en mobile, 56 px puis 44 px. Même composition sur la ligne d'une entrée libre du menu (s50) : « Modifier » puis « Retirer du menu », deux `outline`, empilés pleine largeur 56 px sous 640 px. À trancher, puis à inscrire au §3.5 | s48, s50         |
| Alert     | **Variante `alert` « muted »** (s48, écran 5 ; s26, écran 2 ; s42b, états 1d, 1h, 2c, 2d, 6a) — fond `muted`, bordure `border`, icône `Lock` en s48, `Info` ou **sans icône** ailleurs : non listée (seuls succès neutre et échec existent). Composée pour l'instant à la main dans `security-section.tsx`, `campaign-detail.tsx` et les écrans des invitations ; une seule variante à décrire pour tous (§3.13)                      | s48, s42b, s40   |
| Couleur   | **Magenta de l'`<ImpersonationBar />`** — aucun token. Valeurs maquettées `oklch(0.5 0.21 345)` / `oklch(0.44 0.2 345)`, rayures à 135°, pas de 12 px, posées dans le composant (pas dans `globals.css`). Contraste du blanc mesuré : 6,8:1 et 8,4:1 (AA)                                                                                                                                                                             | s48, s41         |
| Barre     | **`<ImpersonationBar />` en mobile** — titre sur deux lignes, détail, puis bouton pleine largeur 56 px, icône retirée (≈ 170 px, sous le quart de 844 px)                                                                                                                                                                                                                                                                             | s48, s41         |
| Barre     | **Compte à rebours** — emplacement non spécifié au §2.6 ; en s48 il remplace la ligne de détail, annoncé en `aria-live="polite"`                                                                                                                                                                                                                                                                                                      | s48, s41         |
| Bouton    | **Bouton qui est un lien** (s48, boîte « autre domaine ») — style `default` appliqué à un `<a>` (`Button asChild`), non décrit                                                                                                                                                                                                                                                                                                        | s48              |
| Relances  | **Booléen des réglages en `switch`** (s29, écran 2) — la maquette dessinait un `switch` pour « Relancer automatiquement les impayés » ; le §3.1 réserve le `switch` aux réglages à effet immédiat et prescrit `checkbox` + libellé explicite pour un booléen enregistré avec le formulaire. Implémenté en `checkbox`, comme le §3.1 le veut                                                                                           | s29              |
| Relances  | **Historique d'une échéance au-delà de sa série** (s29) — la page de suivi montre les trois rangs de la série en cours ; aucune forme pour les séries closes des années passées, ni pour une relance manuelle d'une seule fiche                                                                                                                                                                                                       | s29              |
| Documents | **Document retiré entre-temps** (s31, manque 2) — la route rend un 404 nu, le navigateur affiche sa page d'erreur. Aucune forme pour « ce document n'est plus disponible » hors de la page ; acceptable en V1, la page se recharge après un retrait                                                                                                                                                                                   | s31              |
| Email     | **Contenu d'invitation dans l'habillage de campagne** (s42b, écran 3) — `CampaignMail` n'avait pas d'emplacement pour une action (bouton + URL en clair + étapes + échéance). Composé avec les pièces du gabarit transactionnel (§5.1, §5.5) : à verser au §5 comme forme décrite                                                                                                                                                     | s42b             |
| Suivi     | **Taux d'adoption** (s42b, écran 2) — pas de `progress` (réservé à l'envoi et au quota, §2.1, §3.13) : compteur seul. Une barre « n sur N adresses connectées » serait une extension de §2.1 à décider                                                                                                                                                                                                                                | s42b             |
| Barre     | **Entrée « Invitations »** de la barre du bureau (s42b) — item sans icône, après « Relances », avant « Envois » : à inscrire avec les autres entrées du groupe « L'association »                                                                                                                                                                                                                                                      | s42b             |
| Documents | **« Fiche sans référence » dans un lot** (s32, manque 3) — un fichier ne peut pas nommer une fiche sans identifiant client Pennylane : ce n'est pas une raison de rejet détectable. Rendu par un encart du rapport (et l'état 5e) qui compte ces fiches ; le lien « Voir les propriétaires » mène à la liste entière, faute d'un filtre « sans identifiant Pennylane » à décider                                                      | s32              |
| Barre     | **Entrée « Documents nominatifs »** de la barre du bureau (s32, manque 7) — item sans icône du groupe « L'association », juste après « Documents », actif sur ses sous-routes : à inscrire avec les autres entrées du groupe                                                                                                                                                                                                          | s32              |
| Barre     | **Entrée « Modèles de documents »** de la barre du bureau (s36, manque 6) — item sans icône du groupe « L'association », juste après « Documents nominatifs », actif sur ses sous-routes (liste, éditeur, lot)                                                                                                                                                                                                                        | s36              |
| Documents | **Reprise d'un lot interrompu** (s36, manque 7) — un lot séquentiel depuis le navigateur peut s'arrêter (page quittée, connexion perdue) ; le relancer redépose les documents déjà servis (aucune unicité sur `member_document`). Seul l'état 4f dit ce qui est fait et ce qui ne l'est pas, sans action de reprise                                                                                                                   | s36              |
| Documents | **Prévisualisation d'un document généré** (s36, manque 9) — aucun aperçu avant téléchargement ni avant un lot de 400 fiches (même manque que la prévisualisation PDF paginée ci-dessus). Contournement : générer d'abord un document unitaire sans dépôt pour le relire                                                                                                                                                               | s36              |
| Badge     | **« Désactivée par l'import »** (s42b, écran 2) — **utilisé depuis s56** (ADR 076) sur la carte « Adresses email » de la fiche du bureau : `badge` `outline` + ligne `meta` « Absente du dernier fichier Pennylane », seule action « Retirer » ; le suivi des invitations (s42b) écarte ces adresses                                                                                                                                  | s42b, s56        |
| Accès     | **Refus d'une page du back-office, barre latérale conservée** (s56, 1f) — `BureauAccessDenied` reçoit un texte et un lien de retour facultatifs (« Cette page ne vous est pas accessible », « Revenir aux propriétaires ») : même forme que l'écran B de s01b, rendue dans une page sous le layout du bureau                                                                                                                          | s56              |
| Rapport   | **Section « Adresses à corriger à la main »** (s56, décision B) — carte de section du rapport de mise à jour, même forme que les autres (titre + décompte, phrase, tableau Fiche · Adresse titulaire · Dans le fichier) : fiches dont la titulaire porte un rôle, que l'import ne touche pas                                                                                                                                          | s56              |
| Plan      | **Plan écrit d'un envoi du système** (s42b, écran 1) — la ligne « Lancement — date » + badge + liens reprend la ligne de rang de s29 (§3.13) hors des relances d'impayés ; à noter comme forme générale                                                                                                                                                                                                                               | s29, s42b        |
| Technique | **Échelle de `z-index`** — seules deux valeurs sont posées (`PreviewBar` 50, `ImpersonationBar` 60). Avec trois bandes persistantes, les dialogues, les popovers, les tiroirs et les toasts, une échelle explicite évite les conflits au cas par cas                                                                                                                                                                                  | s04, s07, s41    |

### Point d'implémentation à vérifier

Le support de l'`attr()` typé pour l'injection de la teinte de tenant (§1.2) — le repli
documenté (style en ligne sur `<html>`) est celui qu'applique s02.

---

## 10 · Conséquences sur le socle

Ces dettes sont ouvertes par les décisions du design system. Elles appartiennent à la story qui
applique le système au boilerplate.

### Le mode sombre — clair seul, voir ADR 033

> **Historique.** La première version de ce document actait l'abandon du mode sombre ; l'arbitrage
> du 9 septembre 2026 l'avait renversé ([ADR 012](decisions/012-mode-sombre-conserve.md)). Celui du
> 7 octobre 2026 tranche à nouveau : **le produit ne s'affiche qu'en clair**, acté par
> [ADR 033](decisions/033-mode-clair-seul.md) (s45), qui remplace l'ADR 012.
>
> Conséquences pratiques :
>
> - Le thème clair est **forcé** au niveau de `next-themes` (`forcedTheme="light"`) ; le sélecteur
>   de l'en-tête public, les bascules des menus utilisateur et le choix du thème des réglages
>   de compte sont retirés. Un navigateur réglé en sombre voit le produit en clair.
> - **Rien n'est retiré en dessous** : le bloc `.dark` de `src/app/globals.css`, les classes
>   `dark:`, l'enum `theme_type` et la colonne `user.theme` restent, inertes (aucune migration).
> - Tout nouvel écran se dessine et se vérifie **en clair seul** : une livraison de conception ne
>   fournit plus de jeu sombre.

⚠️ **L'exception email reste vraie**, et pour une autre raison : certains clients de messagerie
imposent le mode sombre quoi que fasse le web. Voir §5.2.

### Ce qui change dans le socle

- **Trois tokens ajoutés** (`warning`, `warning-border`, `warning-foreground`) : ils n'existaient
  pas dans le thème du boilerplate.
- **`--radius` passe de 0.625rem à 0.5rem**, et `--radius-md` vaut désormais `var(--radius)` au
  lieu de `calc(var(--radius) - 2px)`.
- **Trois polices à installer**, servies depuis le dépôt via `next/font/local` (s51, ADR 046) —
  aucune n'était configurée.
- **`primary` et `input` sont remplacés**, pas ajustés : voir §1.1.
