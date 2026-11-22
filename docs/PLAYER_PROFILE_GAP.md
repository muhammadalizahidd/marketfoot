# Player profile: gap against the new designs (`UI/Player/`, 2026-11-22)

Sources: the 5 PNGs in `UI/Player/` (2880 px = 1440 @2x), PRD `MARKETFOOT_PRODUCT_FUNCTIONAL_PRD_v1.2.md` §11.8, §15.2, §20.9, §20.10, §26, §27.
Current code: `src/app/(app)/joueurs/page.tsx`, `src/features/players/{player-profile,prime-history,value-chart}.tsx`,
`src/data/repositories/player-profile-repository.ts`, `src/components/club/club-profile.tsx`, `src/components/team/player-panel.tsx`.
Screenshots of the current build were taken from `/dev-preview/player?variant=other|owned|activity` and `/dev-preview/club`.

## 1. Screens, routes and how they open

| Screen | Route (exists) | Opened from |
|---|---|---|
| Player Form, not in my team | `/joueurs?player={id}` | any player name; "Voir la fiche complète" in the quick panel |
| Player Form, in my team | same URL; state chosen server-side from the signed-in squad (no URL flag) | same |
| Player Form, activity details | `/joueurs?player={id}&detail=activity[&filter=achats|ventes|primes|mercato]` | "Voir les détails" / "Voir l'activité en détail" on the profile |
| Team Form (club) | `/ligue-1/clubs/{clubId}` | shirt, club code tag (PSG) or club name anywhere; breadcrumb club crumb |
| Quick profile (panel, §20.9) | in-page panel | eye icon (PRD §26.1: eye = "voir le profil rapide") |

Breadcrumb: home → `/joueurs` (keeps catalogue filters), club → club page, player → profile, "Détails" on the activity view.

## 2. Player Form, not in my team: what changes

Current layout is the older Figma: banner, 3 cards (Valeur / Performances / Activité), value-evolution chart, primes history. The new design is:

1. **Banner**: already matches. Missing: shirt and the `PSG` tag link to the club page with the tooltip "voir le profil de [Club]" (§26.1).
2. **New stat strip (9 tiles)** replaces the "Performances" card: Matchs joués · Titulaires · Non joué · Buts inscrits · Passes décisives · Pénalty réussi · Pénalty manqué · CSC · Jaunes + Rouge (one double tile). Each tile has an icon (reuse `/images/players/*.png`, `/images/club/*.png`) and a tooltip. Data: add `penaltiesMissed` and `ownGoals` totals to `perf` (stats already fetched).
3. **Two cards instead of three**:
   - *Valeur Marketfoot*: Valeur initiale · Effectifs (compos initiales) · Primes · Marché (blue).
   - *Activité sur le marché* + "Voir les détails": Total mercato · Total primes, then a blue-tinted **Aujourd'hui** block: `↗ N achats … X sur la saison` / `↘ N ventes … Y sur la saison`.
   - The buys/sells ratio bar and "Dernier mercato" row go away.
4. **No value-evolution chart** on this state (it is in the owned state only, see §3).
5. **Primes history**: column labels become `Bonus/Malus` and `Primes` (currently "Performances" / "Dotations"). Full-match rows show no minutes (J1 in the design); only sub-in (↗) or sub-out (↘) rows show minutes.

## 3. Player Form, in my team: two variants exist

- `Player Form (in my team)@2x.png` (A): same layout as §2. Left card becomes **Valeur dans mon effectif** (Achat le dd/mm/yy à HHhMM · Effectifs (compos initiales) · Primes · Mercato). The right card gains Valeur initiale on top.
- `Player Form (in my team)@2x-1.png` (B): a new layout.
  - Left column: **Valeur dans mon effectif** (Achat le … · Primes · Mercato), then **Marketfoot** + "Voir l'activité en détail" (Effectifs (compos initiales) · Valeur initiale · Total mercato · Total Primes).
  - Right column: **Flux du jour** (today's buys/sells + season totals), then a **value line chart by matchday** (J1…Jn, green line with a light green area, last point dot, and a blue "Mon achat : 12,274 M€" marker with a dashed drop line at the purchase point).

In both variants, the "Primes" and "Mercato" figures in "Valeur dans mon effectif" are **since my purchase** (B shows +2,131 there against +4,247 season total). The code currently sends total primes for owned players. Add `primesSincePurchase` (sum of rows whose kickoff ≥ `acquired_at`).

Value chart work for B: build a per-matchday series (value at each matchday close, from `player_value_history`), draw the green area/line, and add the purchase marker (`owned.acquiredAt` → interpolated position, label = `acquired_value`). Replace the current blue step chart.

## 4. Player Form, activity details

This is almost done (tabs, day groups, chips, impact, value). Remaining:
- Pixel pass: tab bar/header row tints, row height (design ~57 px @1x), chip colours.
- Ledger data: `getPlayerActivity` caps at 500 rows with no paging. Add "load more" or paging.
- The "Pirimes" tab label in the design is a typo. Keep "Primes".

## 5. Team Form (club)

| Item | Design | Current |
|---|---|---|
| Column order | Matchs, Tit., ⚽ goals, 👟 assists, pen. réussi, pen. manqué, CSC, 🟨, 🟥, **Effectifs**, Valeur, 👁 | Matchs, Titulaires, ⚽, CSC, 👟, pen ✓, pen ✗, 🟨, 🟥, Valeur |
| Effectifs column | yes, sortable | missing. Must use `getSquadCounts` + `squadCountsVisible()` (show "—" before the end of the MD1 Mercato) |
| Header "Tit." | short label | "Titulaires" |
| Player name | link to the full profile | plain text |
| Eye | quick profile panel (§26.1) | navigates to the full profile |
| Calendar header | grey card head bar "Calendrier", same as other cards | plain heading |
| Table frame | card with grey header row | close; needs a pixel pass |

## 6. Quick profile panel (§20.9, plan item B3)

`player-panel.tsx` shows position/club/value/squads only. The PRD requires club, name, position, goals, assists, cards, value and last scores. Plan: a server action `getPlayerQuick(id)` built on `getPlayerProfile` that returns totals plus the last 5 matches with their primes. Render it in the panel with "Voir la fiche complète". Reuse it from the club-page eye, the pitch, transfers and onboarding.

## 7. Links still missing (§26.2: every player name opens the profile)

Missing on: sidebar Top Achats / Top Ventes names (`app-shell.tsx` `Movers`), the gamer-profile history list (`history-table.tsx`), the club page name cell, transfer lists, rankings/HoF where players appear, and the banner shirt/club tag.
Already linked: the catalogue, the Ligue 1 match sheet, the quick panel CTA and the club eye.

## 8. Other PRD items on the profile

- §11.8: a player who has left Ligue 1 shows "Ce joueur n'est plus en Ligue 1, sa valeur ne peut plus évoluer" and counts as 0. Not implemented. Drive it from `players.is_active` / the season roster.
- §26.1 tooltips on every icon of the stat strip and the primes table.

## 9. Open questions for the client

1. Owned state: variant A or B (`@2x` vs `@2x-1`)? B looks newer (it adds the purchase-marked chart).
2. "Effectifs (compos initiales) 34 (112)": what is the bracket? It is larger than the first number, so it cannot be "starters among holders" (the current rule). Candidates: squads now (initial squads), or squads (all line-ups).
3. Money precision: the designs show 2 decimals (18,62 M€) on the not-owned state and 3 decimals (14,013 M€) on B. The app uses 3 everywhere.
4. The not-owned state has no value chart. Should the chart be owned-only?
5. "Marché" vs "Mercato" row label on the not-owned card. The Nov 20 wording rule renamed Spéculation → Marché; this card uses both.

## 10. Order of work

1. Data: `perf.penaltiesMissed/ownGoals`, season buy/sell totals, `primesSincePurchase`, per-matchday value series, club squad counts. (S)
2. Not-owned layout: stat strip + 2 cards + table labels; drop the ratio bar and the chart. Pixel-match against `Player Form (not in my team)@2x.png` with `.figma-cache/shot.sh` + `crop.js`. (M)
3. Owned layout (after Q1), including the matchday value chart with the purchase marker. (M)
4. Club page: column order, Effectifs, name link, eye → quick panel, calendar header. (S)
5. Quick panel B3. (S–M)
6. Link and tooltip sweep (§7, §26.1), plus the left-Ligue-1 message. (S)
7. Activity paging + pixel pass. (S)

Update the dev-preview fixtures (`src/app/dev-preview/player`, `/club`) first, so each step can be compared to the PNGs without logging in.

## 11. Decisions and status (2026-11-22)

Decisions: money stays at the platform standard (3 decimals, as in the gamer profile). Owned state = variant B (`@2x-1`). "Effectifs (compos initiales)" = squads holding the player (starting line-ups), same gate as before. Value chart = owned only. "Marché" (not-owned card) = all market moves (direct buys/sells + Mercato).

Done:
- Repository: `perf.penaltiesMissed/ownGoals`, season-scoped buy/sell totals, `primesSincePurchase`, `marketTotal`, `matchdayValues`, `owned.chartIndex`, `active`.
- Profile: 9-tile stat strip, not-owned two-card layout, owned variant B (Flux du jour + green matchday chart with "Mon achat" marker), primes table labels/minutes, banner shirt + club tag link to the club, left-Ligue-1 notice, tooltips.
- Club page: design column order, Effectifs column (gated), names link to the profile, eye opens a quick-profile drawer (`?apercu=`), "Calendrier" card header.
- Quick panel (B3): goals, assists, cards, last 5 scores with primes (`getPlayerQuick` server action), used by the club drawer, line-up and transfers.
- Links: sidebar Top Achats/Ventes names, gamer-profile history primes list.

Left: activity ledger paging (500-row cap), transfer-list names (kept as selection rows; the quick panel links to the profile), a check on real data once the hosted DB is reachable.
