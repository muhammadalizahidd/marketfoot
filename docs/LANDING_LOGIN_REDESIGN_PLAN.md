# Plan: redesign the landing page and the login page in the player-side theme

Status: **built on 6 Dec 2026 with structure A (Your team on the pitch).** The hero shows the app's Composition screen itself: pitch plus bench, holding the most valuable legal 19-man squad. The rest is as planned below. Step 6, the DESIGN.md refresh, is still open and waits for your OK.

Files:
- `src/app/page.tsx` and `src/app/landing.css`;
- `src/app/(auth)/connexion/page.tsx` and `src/app/(auth)/layout.tsx`;
- `src/features/auth/auth-form.tsx`;
- `src/components/layout/public-header.tsx`;
- `src/data/repositories/landing-repository.ts`.

## 1. What is wrong today

- **`/` (landing)** is a near-black page with Arial type, an eyebrow, a headline and two blue buttons that both lead to `/connexion`. It shares nothing with the app: no header, no DM Sans, no cards, no real content.
- **`/connexion` (login)** is a generic white card on a dark gradient. It has a system font, flat grey secondary buttons, no brand header and no illustration. The sign-in / sign-up switch is a text link at the bottom.
- Both pages still use the old dark DESIGN.md world (`--color-canvas #05070B`, Arial), which the app itself abandoned. The app's real system lives in `src/app/shell.css` and the per-page CSS.

## 2. The theme both pages will reuse (from the logged-in app)

| Element | Source in the app | Used for |
|---|---|---|
| Striped blue header: 102 px, 8 px radius, `#0b5fff` / `#054ac3` stripes, white uppercase nav, yellow `#ffc400` "Hall of Fame" pill | `.ms-header` in `shell.css` | top of both pages, same position and size as in the app |
| Canvas `#FCFAFA`, white cards, `1px #e3e6ee` border, 8 px radius | sidebar cards, tables | sign-up card, data cards, login card |
| DM Sans (`--mf-font`), ink `#090909`, muted `#687182`, up `#00c84e` / down `#ff2b2b` | everywhere | all type and value deltas |
| Grey fixture band with match cards (`VEN 20:45 / Lille 2 – Paris SG 2`) | Ligue 1 page | live J13 fixtures on the landing page |
| Ranking tables (grey `#f5f5f5` header, chevrons, blue active tab) | Ligue 1 / Joueurs / Classements | player market and Ligue 1 table blocks |
| Pitch green with jersey cards (name + value) | Mon équipe → Composition | example team on the pitch |
| Assets: jerseys, bonus art, trophies, Hall of Fame imagery | `public/images/*` | illustrations instead of invented graphics |

Nothing new is invented: no new colours, fonts or component styles. Where a new piece is needed (a password field with an eye toggle, a podium block), it is built from these same parts.

## 3. Landing page: three structures (one to choose)

All three are public, use live data (approved): the next-match countdown, real J13 fixtures and scores, the Ligue 1 table, the most valuable players and the top 3 managers. They show no squads or private data. All three put a working sign-up action in the first viewport.

- **A. Your team on the pitch** (lead). The sign-up card sits next to a full pitch with a real 11 (Dembélé 18,862 M€ ▲ …). Below come the 5-step loop (Recruter → Préparer → Encaisser → Ajuster → Grimper), the live player market, the Ligue 1 table plus the Hall of Fame top 3, and a closing sign-up band.
- **B. The player market board.** The real fixture strip runs under the header, with the headline "La Ligue 1 se joue aussi en bourse" next to a live table of the most valuable players and their last-matchday moves. Then the loop and the other blocks.
- **C. The race for the Hall of Fame.** The blue header grows into a stage with the live podium of the top 3 managers. Below come three live cards: Ligue 1 table, most valuable players, next match.

Sketches: `.impeccable/mocks/decision/pitch.html`, `market.html`, `podium.html`.

## 4. Login / sign-up page

- **Layout:** the same striped header as the app (logo + "Retour à l'accueil"). Below it sits a two-column layout on the `#FCFAFA` canvas:
  - left: the auth card;
  - right: a visual from the chosen landing structure (pitch, market or podium), kept small and quiet.
- **Mode switch:** "Connexion / Créer un compte" becomes two tabs at the top of the card, styled like the app's Général / Domicile / Extérieur tabs. It is no longer a text link at the bottom.
- **Fields:** app-style inputs (40–44 px, 8 px radius, `#e3e6ee` border, blue focus ring). A **show/hide password** eye toggle is added (approved). On sign-up, the pseudo rules are shown inline.
- **Buttons:** primary blue "Se connecter" / "Créer mon compte". Google appears as a white bordered button with the G logo, below an "ou" divider.
- **Messages:** errors and success messages use the app's red / green tones. The dev-only "compte test" button stays and stays dev-only.
- **Mobile:** it follows `UI/Responsiveness`: blue gradient top band with the logo, the card full width, 48 px touch targets, 16 px inputs so iOS does not zoom.

## 5. Build steps (after the choice)

1. Add `src/app/landing.css` and `src/app/auth.css`, built only from the `shell.css` tokens. Retire the dark `.foundation-page` / `.auth-page` styles in `globals.css`.
2. Add a public data loader, `src/data/repositories/landing-repository.ts`. It uses the admin client, server-side and read-only, and reads:
   - the next match and the current matchday's fixtures;
   - the Ligue 1 table (`calculateStandings`);
   - the top players by value;
   - the top 3 gamers from the last completed settlement.

   The page revalidates every few minutes.
3. Rebuild `src/app/page.tsx` in the chosen structure. Logged-in visitors still go to the app (the current redirect is kept).
4. Rebuild `auth-form.tsx`: tabs, show/hide password, Google button, inline pseudo rules. The server actions in `actions.ts` stay unchanged.
5. Responsive pass at 1440, 1280 and 390 px, plus keyboard and focus checks. Headless screenshots go to `.figma-cache/landing/`.
6. Run the design detector and fix its findings. Update DESIGN.md to record the real app theme, which replaces the stale dark/Arial description.
