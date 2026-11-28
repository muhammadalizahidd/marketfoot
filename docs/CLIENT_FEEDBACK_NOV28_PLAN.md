# Client feedback, 28 Nov 2026: implementation plan

The source is the client's document of 28 Nov. All UI text stays in French. The visual reference is `UI/` (PNG exports). Figma is only needed where noted in §9.

Work is grouped into phases. Each phase ends with a type-check, lint and a visual check with the dev-preview fixtures and `authshot.mjs`.

---

## Phase 0: global design tokens (§1 "General comments")

| # | Comment | Change | Files |
|---|---|---|---|
| 0.1 | Corner radius 8 everywhere | Add `--radius: 8px` to `:root`. Point `--radius-control` and `--radius-panel` at it. Replace the hard-coded radii (4/6/10/12/16/24px, rem values) on panels, cards, inputs, chips, dropdowns and buttons with `var(--radius)`. Keep `50%`/`999px` only on true circles (avatars, dots, the captain "C" badge). Keep partial radii (e.g. `12px 12px 0 0`), set to 8. | `globals.css`, `shell.css`, `team.css`, `ranking.css`, `players.css`, `profile*.css`, `player-profile.css`, `club.css`, `competition.css`, `hall-of-fame.css` |
| 0.2 | Horizontal padding 8 inside panels | Add `--panel-pad-x: 8px`. Apply it to the panel bodies and heads: sidebar cards, bonus, captain, transfer, prediction and player panels, profile boxes, rank cards, standings and players tables. | same CSS files |
| 0.3 | Text colour `#090909` | Set `--color-ink: #090909`. Replace the near-black literals (`#121212`, `#171b24`, `#111827`, `#0F172A`, `#1b2029`, `#121720`) with `var(--color-ink)`. Grey/muted and coloured text (blue, green, red) are unchanged. | all player-facing CSS |
| 0.4 | Dropdown: the grey outline turns blue, with no second outline | Use one shared select style. The grey 1px border becomes `--color-primary` on `:hover`/`:focus`/open, with `outline: none` and no box-shadow ring. Apply it to every `<select>` and custom dropdown (championship, page size, matchday). | `globals.css`, `ranking-controls.tsx` (`NavSelect`), the players view, the profile season selector |
| 0.5 | "Effectifs" = number of owners | The **Effectif** pitch mode and every "Effectifs" column/figure shows **the number of squads that own the player**, not the number of starters (this reverses the 22 Nov "Effectifs = holders (starters)" decision). Drop the "· N tit." suffix. | `components/team/pitch.tsx` (`Metric`), `player-panel.tsx`, `club-profile.tsx`, `player-profile.tsx` |
| 0.6 | Expand/collapse all rows from the arrow in the table header | Make the header chevron a button that opens every row, or closes them all when every row is open. Change the state from `number \| null` to a `Set`. | `features/profile/history-table.tsx`, `features/players/prime-history.tsx`, `features/profile/season-history.tsx` |
| 0.7 | Another manager's profile: no transfers or line-ups | `HistoryTable` receives `owner`. When it is false, hide the Transfers section and the Composition pitch in the expanded row. The data is also not sent to the client: the repository skips it for non-owners. | `profil/[gamerId]/page.tsx`, `performance-view.tsx`, `history-table.tsx`, `performance-repository.ts` |
| 0.8 | Keep the player profile with the chart and the "game flow" above it | This is already the owned layout ("Flux du jour" card above `ValueChart`). Leave it as is and check it against `UI/Player/Player Form (in my team)@2x-1.png`. | `features/players/player-profile.tsx` (check only) |

A shared helper is also added: `src/lib/club-names.ts` → `clubShortName(name)`. It returns the names used on the Ligue 1 ranking page: Paris SG, Lens, Lille, Lyon, Marseille, Rennes, Monaco, Strasbourg, Toulouse, Lorient, Paris FC, Brest, Angers, Le Havre, Auxerre, Nice, Nantes, Metz, Troyes, Le Mans. Phases 3 and 5 use it.

A second helper, `initialSurname(name)`, gives "O. Dembélé". Phase 3 uses it.

## Phase 1: panel help text (§2)

Replace the `HelpTip` text with the client's exact wording:

| Panel | File |
|---|---|
| First line-up (player selection) | `features/onboarding/team-builder.tsx` (add a `HelpTip` if missing) |
| Bonus | `components/team/bonus-panel.tsx`. The 10 % and the 6 uses stay interpolated from settings (`gainPct`, `maxPerSeason`) so the admin barèmes stay the source |
| Captain | `components/team/captain-panel.tsx` (also fixes the "doublées" → "doublés" wording to match the client exactly: *ses primes seront doublés pour la prochaine journée*) |
| Transfer | `features/transfers/transfer-manager.tsx` (normal mode; the mercato mode keeps its own text) |
| Predictions | `features/predictions/prediction-workspace.tsx` |

## Phase 2: home sidebar, standings and Top Achats / Top Ventes (§3)

File: `components/layout/app-shell.tsx` + `shell.css`.
- All three cards use one row grid, so the figures sit in the same column at the same font size.
- Names are 12px.
- The rank change is 10px, and the arrow shrinks from 9 to 5px wide. The general standings row also gets its real ▲/▼ + delta (it is an empty `<span className="dl">` today). The delta comes from `getLatestRankings` (add the previous rank if it is not already exposed).
- Manager names link to `/profil/{gamerId}`. `SidebarRankingRow` gains `gamerId`.

## Phase 3: My Team (§4)

**Menu** (`components/team/team-tabs.tsx`): "Line-up" → **Composition**. The tabs are Composition – Capitaine – Transfert – Pronostics.

**Pitch, Marché mode** (`features/squad/lineup-manager.tsx`, `team.css`):
- Remove the `<select>`. Use a two-option segmented selector: **Depuis le dernier mercato** | **Depuis le**. Choosing "Depuis le" shows the date picker inline.
- The selector sits on the same row as the Valeur / Marché / Effectif switch, to its right, so the pitch never moves down.
- The switch label becomes **Effectif** (singular, as in the client's text).

**Pitch, Effectif mode**: shows the owners count only (0.5).

**Transfer** (`features/transfers/transfer-manager.tsx` + its CSS in `globals.css`):
- Fix the help bubble display: it is clipped or misplaced today. Check it against `UI/My Team and Navigation Components/Help transferts.png`. The likely cause is `overflow:hidden` on the panel, so the pop-up needs to escape it (positioning or a z-index fix in `.tm-help-pop`).
- "Choisis ton joueur à vendre": remove "sur le terrain". Use regular weight, left-aligned, background `#F5F5F5`.
- "Choisis ton joueur à acheter": regular weight, left-aligned, background `#F5F5F5`.
- The search input and the Poste / Prix / Club chips use the app font (DM Sans, same size and weight as the design) and radius 8.
- "Dans mon budget": no outline, regular weight.
- Player names use the "O. Dembélé" format (`initialSurname`).
- Prix de vente / Prix d'achat / Taxe (10 %): regular weight, 10px, `#090909`.
- The Valider button text is bold, 12px.

**Predictions** (`features/predictions/prediction-workspace.tsx`, `prediction-choice.tsx`, `pronostics/page.tsx`):
- Club names use the short form (`clubShortName`): "Toulouse – Le Mans", "Auxerre – Paris SG".
- The 1 / N / 2 buttons use regular weight.
- My pick shows in **blue** (not black).
- After the match:
  - My pick turns **green** if correct, **red** if wrong.
  - The correct outcome shows in **black** when my pick was wrong.
  - This works on past matchdays through the existing ‹ J › navigation.
- No separator under the last match.

## Phase 4: Standings page (`/classements`)

Files: `app/(app)/classements/page.tsx`, `components/ranking/*`, `ranking.css`.
- The championship dropdown gets radius 8 and 8px horizontal padding, the same as the J stepper.
- The first period tab "Général" gets a rounded top-left corner.
- The sort arrow points right (›) on every column and points down only on the sorted column. This reuses the players page logic (`sort === key ? caret : arrow`).
- Palmarès tab: restore the vertical gap between the championship dropdown row and the table. It collapses today because the period row is hidden.

## Phase 5: Player Rankings, Market menu, Player profile

**Player rankings** (`features/players/players-view.tsx`, `players.css`):
- The first position tab "Tous" gets a rounded top-left corner.
- The Tous / Gardiens / Défenseurs / Milieux / Attaquants menu sits flush against the "Valeur" rectangle: remove the gap/padding.
- The championship dropdown gets radius 8 and 8px horizontal padding.
- The club sort and the club cells use `clubShortName` ("Toulouse", "Paris SG").
- Radius 8 on the remaining controls (covered by 0.1).

**Market menu** (same file): "Depuis le début" gets a rounded top-left corner and the same flush fit against the Valeur rectangle.

**Player profile** (`player-profile.tsx`, `player-profile.css`): move `.pf-name` to the right so it no longer overlaps the jersey. Check against the `UI/Player` PNGs.

## Phase 6: Manager profile (`/profil/[id]`)

Files: `performance-view.tsx`, `profile-tabs.tsx`, `history-table.tsx`, `performance-repository.ts`, `profile.css`, `profile-extra.css`.

1. The championship selector (`.gp-season`) gets radius 8 and 8px horizontal padding.
2. Remove the "Valeur de (mon) l'effectif" and "Résultats" boxes (`.gp-pair`).
3. Rank cards:
   - The rank and the ▲/▼ delta go on one line.
   - The metric **value** goes underneath (squad value, total primes, predictions, market, bench, palmarès points).
   - `RankCard` gains `value` and `href`.
4. Each rank card links to its standings: `/classements?tab=general|primes|predictions|marche|bench|honours&season=…`.
5. Expanded history row, new layout:
   - **a. Card strip:**
     - Résultat
     - Banc
     - Bonus (with the bonus name underneath)
     - Pronostics
     - Points Palmarès earned
     - Nombre de transferts

     Each card shows its value, with **the matchday ranking for that metric** underneath. The repository computes per-matchday ranks from the same settled data the `/classements?period=day` table uses.
   - **b. Transfers made** on that matchday (owner only, see 0.7).
   - **c. Pitch** with the line-up, where each player who came in through a transfer gets a "replacement" badge (owner only).
   - The existing per-player primes lists stay below.

## Phase 7: Palmarès and Hall of Fame

- **Palmarès** (`honours-view.tsx`): remove the `gp-tile is-empty` filler rectangles. This affects the "Phase aller" row and the "Journée" badge row.
- **Hall of Fame** (`hall-of-fame.tsx`, `hall-of-fame.css`): the active records card (`.hof-card.is-active`) loses its rounded corners because an override sets the radius or a border clips it. Fix it so the active state keeps radius 8.

## Phase 8: check and wrap up

- `npx tsc --noEmit`, `npm run lint`, the existing tests.
- Screenshot every touched screen (dev-preview fixtures + `authshot.mjs` with the QA gamer) and compare with `UI/` PNGs.
- Update the memory notes: the Effectifs meaning has changed, and there are new radius/colour tokens.

---

## 9. Figma / design needs

Already covered by `UI/`: the Ligue 1 ranking names, the help bubbles, the transfer panels, the prediction screens, the player form, the Hall of Fame, the ranking/player tables.

**Not in `UI/`, to fetch from Figma (or the client) if a frame exists:**
1. The **expanded history row with the card strip** (Phase 6.5): the card layout and the "replacement player" marker on the pitch.
2. The **"Depuis le dernier mercato | Depuis le" segmented selector** (Phase 3): whether the client redrew it.

If Figma has no frames for these, they will be built in the existing card style (same as the rank cards).

## 10. Open points / assumptions

- **A1.** The radius / padding / `#090909` rules apply to the player-facing app only, not the admin console.
- **A2.** Matchday ranking for "Points Palmarès" and "Nombre de transferts" has no standings today. These two are ranked on the fly among the managers settled that matchday; ties share a rank.
- **A3.** "Effectif" shows the owners count. The starters count ("tit.") is removed everywhere.
