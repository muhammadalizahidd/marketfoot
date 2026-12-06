---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/(auth)/connexion/page.tsx"]
---

# Surface brief: landing page (/) and login (/connexion)

Mode: Persuade (landing), Operate (login). Audience: French Ligue 1 fans without an account, including Play Store arrivals. Action: create an account (pseudo, e-mail, mot de passe, or Google). Proof: live public data only (next match countdown, real fixtures and scores, Ligue 1 table, most valuable players, top 3 managers). Constraint: identical visual system to the logged-in app; no invented social proof; no real-money or betting language.

## Direction contract

FORM: seed:ef80cabcda1fff67 (assigned structure "Your team on the pitch")
THESIS: The visitor sees the game before reading about it: a real eleven on the app's green pitch, every jersey card carrying today's market value and its last move, beside the working sign-up card. Refuses the centred headline over a row of feature cards.
OWN-WORLD: The app's own shell: striped #0b5fff/#054ac3 header with white uppercase nav and the yellow Hall of Fame pill, #FCFAFA canvas, white cards with 1px #e3e6ee and 8px radius, DM Sans, up/down green/red deltas, grey fixture band, app tables with grey heads and blue chevrons, the composition pitch with jersey PNGs.
STORY: Value moves with real matches -> how a matchday works (5 steps) -> the live market and Ligue 1 table -> who leads (top 3 managers) -> sign up.
FIRST VIEWPORT: App header with live countdown and the J13 fixture band; left: headline + the working sign-up card (tabs, pseudo, e-mail, mot de passe with eye toggle, Google); right: the Composition screen itself, pitch plus bench, holding the most valuable legal 19-man squad (3-6-5-5, max 4 per club) with jersey images, current values and club, and its total value. No value deltas until real matchday moves exist.
SIGNATURE: The squad cards drop onto the pitch and bench in formation order on load (one staggered ease-out, from a visible state; off under reduced motion).
