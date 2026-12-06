# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Gamers:** French-speaking Ligue 1 fans who manage a virtual squad of real players. They come back around each matchday to set their line-up, captain, bonus and pronostics before the next kick-off, then check what the real matches earned them.
- **New visitors** (confirmed 6 Dec 2026): the public landing page is mainly for people who don't have an account yet, including those arriving from the Play Store listing. Their job is to understand the game quickly and create an account.

## Product Purpose

MARKETFOOT is a free, recreational football simulation and virtual trading game on the French Championship (Ligue 1, 2026/2027 season: 18 clubs, 34 matchdays). A gamer:

- builds a 19-player squad within a virtual budget;
- buys and sells players through transfers and the Mercato order book;
- earns or loses virtual euros (primes and malus) from real player performances;
- makes 1/N/2 predictions;
- climbs rankings, trophies and the Hall of Fame by total wealth (squad value + budget + blocked account).

No real money is paid out. Success means gamers return every matchday and stay engaged across the season.

## Positioning

Player values move like a market. They move with real Ligue 1 performances and with what every gamer buys and sells, so a squad is a portfolio driven by real matches, not a points-only fantasy team.

## Operating Context

- **Game loop** (Game Rules v2): 1 Recruit → 2 Prepare (line-up, captain, bonus, pronostics) → 3 Cash in (real matches produce primes and malus) → 4 Adjust (free transfers or Mercato orders) → 5 Climb (rankings, trophies, Hall of Fame).
- **Countdown:** a "Prochain match dans…" countdown is shown in the app: choices lock at the next kick-off.
- **Data entry:** match results and player statistics are entered by an administrator.

## Capabilities and Constraints

- **Language:** French UI. Terminology includes Mon équipe, Classements, Ligue 1, Joueurs, Hall of Fame, Mercato, Effectif, Primes, Pronostics and Palmarès.
- **Accounts:** sign-up needs a pseudo (3–32 characters), an e-mail and a password; Google sign-in is supported. The login page offers a show/hide password toggle (confirmed 6 Dec 2026). There is no password-reset flow yet.
- **Logged-out landing page:** it may show live public data from the database (confirmed 6 Dec 2026): the next-match countdown, the Ligue 1 table, top players by value, and the top 3 of the general gamer ranking (pseudo, avatar, wealth). It never shows squads or private gamer data.
- **Devices:** the app ships on desktop and mobile web, with mobile frames in `UI/Responsiveness`.

## Brand Commitments

- **Name:** MarketFoot / MARKETFOOT.
- **Player-side app theme** (binding for the landing and login redesign, per the user): the logged-in app's look, defined in code (`src/app/shell.css`) and the Figma exports in `UI/`.
- **Assets on hand:** club jerseys (`public/images/jerseys`), bonus illustrations (`public/images/bonus`), trophies (`public/images/trophies`, `UI/Trophies`), Hall of Fame imagery (`public/images/hof`) and player images (`public/images/player`, `public/images/players`).

## Evidence on Hand

- **Live data:** real Ligue 1 2026/27 results J1–J13, 500 real players with values, a seeded community of test gamers.
- **No social proof:** there are no testimonials, user counts, press or partnerships. None may be invented.

## Product Principles

1. **Real football drives everything.** Every number traces back to real Ligue 1 matches or real market moves.
2. **The matchday rhythm is the heartbeat.** Prepare before kick-off, cash in after.
3. **Wealth is the score.** Rankings compare total virtual wealth, so money language stays precise (M€, k€, primes, malus).
4. **Free and recreational.** No real money, ever. Copy must not suggest betting or gambling.
