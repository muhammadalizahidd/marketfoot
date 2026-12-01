# Responsive (mobile) layout: analysis and plan

The source is `UI/Responsiveness/` (21 frames, 393 px wide, 1× PNG). It mirrors the Figma "Responsiveness" page. All UI text stays in French. The desktop layout (≥ 1100 px, scaled by `fitScript`) must not change.

---

## 1. What the frames define

### 1.1 A new mobile shell, shared by every player screen

| Element | Desktop today | Mobile (Figma) |
|---|---|---|
| Top | Blue banner + 5-item nav + Hall of Fame | **Blue header**: "MarketFoot" left, **round avatar** right (→ my profile). The screen's **sub-navigation lives inside the header**: tabs (Classement / Résultats, Général / Performances / Marché…) or, on the Team screens, 5 icon tiles. |
| Navigation | Top nav | **Fixed bottom tab bar**: Équipe · Classements · Ligue 1 · Joueurs · Hall Of Fame. The active item is blue. |
| Left sidebar | Account card, Classement général, Top Achats / Ventes | **Removed.** Effectif / Budget move to the manager-profile header. The standings live in Classements. Top Achats / Ventes live in Joueurs → Marché. |
| Footer | Blue footer | Hidden; the bottom bar replaces it. |
| Content | Fixed 922 px column | Full width, **16 px side gutter**, white cards with 8 px radius on the grey background. |

### 1.2 Screen by screen

| Frame(s) | Route | Mobile pattern |
|---|---|---|
| Team Compo | `/mon-equipe` | Header with 5 tiles: **Compo · Capitaine · Transfert · Pronos · Bonus**. "Bonus" becomes its own tile (on desktop it is the right-hand panel). Full-width pitch; the bench (8) below as a 4 × 2 grid of cards. |
| Team Captain / Bonus / Transfert / Prono | `?tab=capitaine`, Bonus, `/transferts`, `/pronostics` | The pitch stays at the top and the panel opens as a **bottom sheet** (grab handle, rounded top, about 75 % of the height, scrolls inside). A **blue confirmation bar** shows at the bottom ("Vous avez désigné « … » comme votre capitaine", "Votre bonus « … » est activé"). Transfert: steps 1 and 2 collapse like an accordion; the catalogue has sortable Club / Nom / Valeur headers. Pronos: "Journée 32 · 28/08 – 30/08" with ‹ ›, then 1 / N / 2 rows. |
| Players / -1 / -2 / -3 | `/joueurs` | Header tabs Général / Performances / Marché. A search field plus a **filter icon** that opens a filter sheet. Active filters show as **removable blue chips** (Défenseurs ×, Le Havre ×, Lens ×, 6,1 – 9,2 M€ ×). Fewer columns per tab (Général: Valeur, Détenteurs, Primes, Mercato; Perf: Valeur, J, Tit., buts, passes, cartons; Marché: Valeur, Achats, Ventes, Détenteurs). Compact pagination. |
| Ranking Manager | `/classements` | **Horizontally scrolling** header tabs (Général, Primes, Pronos, Spéculation, Palmarès, Banc…). Control row: ‹ Saison ⌄ › · season ⌄ · J ⌄ · search icon. "Mes ami.es" checkbox. Rows show rank, trophy, avatar, name, value; my row is highlighted. |
| Ligue 1 – ranking / results | `/ligue-1` | Header tabs Classement / Résultats. The table keeps Pts J G N P +/- and Forme. Results: a **3-column grid** of match cards, a **home / away team toggle**, then one team's sheet (starters, substitutes, "Hors groupe") with events and primes. |
| Team Form / -1 | `/ligue-1/clubs/[id]` | Header: club name, rank chip, form (V/N/D), shirt on the right; tabs Effectif / Calendrier. Effectif: roster table (J, Tit., goals, assists, cards, Valeur) plus "Voir tout l'effectif". Calendrier: a stack of match cards (crest – score – crest). |
| Player form in / not in my team | `/joueurs?player=` | Compact banner (first name, SURNAME, chips, value + %, shirt). Stats as a **5 × 2 tile grid**. Cards stacked: Valeur dans mon effectif / Valeur Marketfoot, Activité sur le marché (with the buy / sell bar), Historique de primes (chart, then a table whose expanded row shows a 3-column grid of detail cards). |
| Hall of Fame | `/hall-of-fame` | Dark blue page. Category tiles in a 3-column grid (Managers: Perfs, Banc, Mercato; Joueurs: Perfs, Achats, Ventes). Title plus a Par journée / Par saison toggle. 3 podium cards, then the "Classement 4e–10e" list with my row highlighted. |
| Manager form – Perf / Palmarès / Amis | `/profil/[id]` | Header: avatar, username, #rank chip, **Effectif** and **Budget** tiles; tabs Performances / Palmarès / Amis. Perf: rank cards **3 × 2**, chart, Historique table (the expanded row has a card grid, transfers and the starters list). Palmarès: info line, 3 summary tiles, trophy grids **4 columns**, season history accordion. Amis: filters plus the friends table. |
| My Settings | `/mon-espace` | Header holds the avatar (with ×), Pseudo (with "Disponible ✓") and Club de cœur. Cards: Mon profil, Connexion & sécurité (Modifier links), Thème (3 radios), Données personnelles (links). |

### 1.3 Screens with no frame (best practice, same design language)

| Screen | Plan |
|---|---|
| Login / sign-up `/connexion` | One centred card, full width with a 16 px gutter, 48 px-tall inputs, no bottom bar (signed out). |
| First line-up `/onboarding` | Same as Team Compo: the pitch, with the player picker as a bottom sheet. |
| Ligue 1 match detail, legal pages, `/historique` | The generic rule: full-width cards, tables scroll horizontally inside their card, header tabs as in 1.1. |
| Tablet 768–1099 px | The mobile shell (header + bottom bar), with content centred at most 720 px wide. Wider tables show their extra columns. Team sheets keep the bottom-sheet pattern. |
| Admin console | Out of scope. It is a desktop tool and the client sent no frame. Only a fix so nothing overflows below 1100 px. |

---

## 2. Approach

- **Breakpoints:** `≤ 767 px` phone (the Figma frames). `768–1099 px` tablet, with the same shell and a wider column. `≥ 1100 px` desktop, **untouched**.
- **CSS first.** All mobile rules sit in `@media (max-width: 1099px)` blocks, in a new `src/app/mobile.css` plus small per-screen sections. No desktop selector changes.
- **New shared components:**
  - `MobileHeader`: logo, avatar, and a slot for the tabs or tiles.
  - `BottomNav`: 5 items, active state from the path.
  - `BottomSheet`: handle, max height, inner scroll, focus trap, Esc / swipe-down to close.
  - `FilterSheet`, `FilterChips` for Joueurs.
  - Both shells are rendered; CSS shows one per breakpoint, so the server markup is the same on every device and nothing flashes.
- **Data and logic do not change.** Mobile reuses the same pages, server actions and queries. Only the layout changes.
- **Sub-navigation:** each page passes its tabs to the header. They are the same links as on desktop (same URLs), so deep links and the back button keep working.

## 3. Phases

| # | Phase | Content | Estimate |
|---|---|---|---|
| 0 | Tooling | `authshot.mjs` gains `WIDTH` (393 / 768) with mobile emulation (touch, DPR 3). Desktop **baseline screenshots** are taken of every player page at 1500 px, for the pixel comparison. | 0.5 d |
| 1 | Shell | MobileHeader, BottomNav, sidebar and footer hidden, gutters, card radius, safe-area insets (iPhone notch / home bar). | 1 d |
| 2 | Team screens | Tiles (incl. Bonus), pitch and bench grid, BottomSheet for Captain / Bonus / Transfert / Pronos, confirmation bars, transfer accordion. | 2 d |
| 3 | Joueurs + Classements | Header tabs, search + filter sheet + chips, reduced columns per tab, horizontal tab scroll, compact pagination. | 1.5 d |
| 4 | Ligue 1 + club page | Header tabs, standings table, results grid + team toggle, club header, Effectif / Calendrier. | 1 d |
| 5 | Player form + Manager form | Compact banners, stat tile grids, stacked cards, history detail grids, trophy grid 4 columns, Effectif / Budget tiles. | 1.5 d |
| 6 | Hall of Fame + Mon espace | Dark page tiles / podium / list; settings header and cards. | 1 d |
| 7 | No-frame screens + tablet | Login, onboarding, match detail, legal, historique; 768–1099 column; admin overflow fix. | 1 d |
| 8 | Check | Every screen at 393 / 768 / 1500 px. **Desktop pixel-diff against the phase-0 baseline must be 0.** `tsc`, lint (baseline), `test:rules`, `test:database`. | 0.5 d |

About 10 working days. Each phase is one commit on a `responsive` branch.

## 4. How we keep the desktop safe

1. All new CSS sits under `max-width: 1099px`. The mobile components are `display: none` at ≥ 1100 px.
2. A desktop screenshot baseline is taken before Phase 1. After every phase, each page at 1500 px is compared pixel by pixel with it, and any difference blocks the phase.
3. No change to data loading, server actions or rules. Existing tests must stay green.
4. Interactions that exist only on mobile (sheets, filter chips) call the same handlers as the desktop controls.

## 5. Questions / needs

1. **Figma details:** the PNGs are 1×, which is enough for layout but approximate for exact sizes. If you can export the Responsiveness page at 2× (or keep the Figwright plugin open in Figma), spacings and icons can be taken exactly. Otherwise they are measured from the 1× frames.
2. **Composition switch:** the Valeur / Marché / Effectif switch does not appear in the mobile Compo frame. Proposal: keep it as a small segmented control above the pitch (the function already exists). Hide it if the client wants exactly the frame.
3. **Sidebar content on mobile:** "Classement général" and "Top Achats / Ventes" disappear, as in the frames. The same data stays in Classements and Joueurs → Marché.
4. **Admin console:** confirm that it stays desktop-only (overflow fix only).
5. **Dev server:** it was stopped for low memory. Visual checks need it running on :3100.
