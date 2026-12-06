/**
 * Bonus catalogue, client list of 6 Dec 2026: eight bonuses, one playable per matchday, each paying the same share
 * (Barèmes → Bonus, default +10 %) of the starters' primes when its event happens. The per-season maximum lives in
 * the Barèmes. The rules themselves are in src/rules/bonus.ts (`isBonusSuccessful`).
 * Artwork: public/images/bonus/<image>.png, built by scripts/build-bonus-images.mjs from the client's source set in
 * public/images/bonus/Bonus/.
 */
export const bonusCatalogue = [
  { id: "football-champagne", image: "football-champagne", title: "Football champagne", text: "Au moins 4 buts inscrits par l’ensemble de tes titulaires." },
  { id: "caviar-en-stock", image: "caviar-en-stock", title: "Caviar en stock", text: "Au moins 3 passes décisives offertes par l’ensemble de tes titulaires." },
  { id: "la-chatte-a-dede", image: "la-chatte-a-dede", title: "La chatte à Dédé", text: "Un de tes titulaires inscrit un pénalty." },
  { id: "here-we-go", image: "here-we-go", title: "Here we go", text: "Un de tes titulaires que tu as acheté au dernier mercato inscrit un but." },
  { id: "sorti-du-frigo", image: "sorti-du-frigo", title: "Sorti du frigo", text: "Un de tes titulaires est remplaçant et inscrit un but." },
  { id: "prime-time", image: "prime-time", title: "Prime time", text: "Un de tes titulaires inscrit un but lors du match du dimanche soir." },
  { id: "draps-propres", image: "draps-propres", title: "Draps propres", text: "Ton gardien titulaire n’encaisse aucun but et réalise au moins 4 arrêts." },
  { id: "cholismo", image: "cholismo", title: "Le Cholismo", text: "Au moins deux titulaires gagnent leur match sur le score de 1-0." },
] as const;
export type BonusId = (typeof bonusCatalogue)[number]["id"];

/** Bonuses retired on 6 Dec 2026: kept only so plays stored before then still show in histories (closest new artwork). */
const retiredBonuses = [
  { id: "turpin", image: "la-chatte-a-dede", title: "Le Turpin", text: "Un joueur de ta compo inscrit un pénalty." },
  { id: "clean-sheets", image: "draps-propres", title: "Clean Sheets", text: "Ton gardien gagne son match sans encaisser de but." },
  { id: "fergie-time", image: "prime-time", title: "Fergie Time", text: "Un joueur de ta compo marque dans le temps additionnel." },
] as const;

/** Display entry of any stored bonus id, current or retired. */
export function bonusEntry(id: string | null | undefined): { id: string; image: string; title: string; text: string } | undefined {
  return [...bonusCatalogue, ...retiredBonuses].find((bonus) => bonus.id === id);
}
