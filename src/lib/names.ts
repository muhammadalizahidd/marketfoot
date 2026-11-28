/**
 * Display names shared across the player-facing app (client feedback, 28 Nov).
 */

/** Club names as on the "Ligue 1 – Classement" page: "Toulouse", not "Toulouse FC"; "Paris SG", not "Paris Saint-Germain". */
const clubShortNames: [string, string][] = [
  ["paris fc", "Paris FC"], ["paris saint", "Paris SG"], ["psg", "Paris SG"], ["paris sg", "Paris SG"],
  ["monaco", "Monaco"], ["lille", "Lille"], ["losc", "Lille"], ["lens", "Lens"], ["toulouse", "Toulouse"],
  ["marseille", "Marseille"], ["lyon", "Lyon"], ["lyonnais", "Lyon"], ["nice", "Nice"], ["rennes", "Rennes"], ["rennais", "Rennes"],
  ["strasbourg", "Strasbourg"], ["brest", "Brest"], ["nantes", "Nantes"], ["auxerre", "Auxerre"], ["angers", "Angers"],
  ["havre", "Le Havre"], ["lorient", "Lorient"], ["troyes", "Troyes"], ["estac", "Troyes"], ["le mans", "Le Mans"], ["metz", "Metz"],
];

export function clubShortName(name?: string | null): string {
  if (!name) return "";
  const n = name.toLowerCase();
  for (const [key, short] of clubShortNames) if (n.includes(key)) return short;
  return name;
}

/** "Ousmane Dembélé" → "O. Dembélé" (initial of the first name, then the surname). A single name is returned unchanged. */
export function initialSurname(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name.trim();
  if (/^[A-ZÀ-Ý]\.$/.test(parts[0])) return parts.join(" ");
  return `${parts[0][0].toUpperCase()}. ${parts.slice(1).join(" ")}`;
}
