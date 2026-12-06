import type { ReactNode } from "react";

import { ActionForm, ConfirmAction } from "@/components/admin/client";
import { Card, NumberField, PageHeader, PillTabs } from "@/components/admin/ui";
import { bonusCatalogue } from "@/lib/bonus-catalogue";
import { formatDateTime } from "@/lib/admin/format";
import { restoreBaremes, saveBaremes } from "@/features/admin/baremes-actions";
import { ensureRulesSettings, listRulesVersions } from "@/services/rules-settings";
import { honoursBandKeys, honoursCategories, positionKeys, type RulesSettings } from "@/rules/settings";
import { marketfootRulesConfig } from "@/rules/config";
import { trophyImage, trophySections } from "@/rules/honours";
import { TrophyImageEditor } from "@/features/admin/trophy-image-editor";

const tabs = [
  { id: "general", label: "Général", href: "/admin/baremes?tab=general" },
  { id: "primes", label: "Primes", href: "/admin/baremes?tab=primes" },
  { id: "palmares", label: "Palmarès", href: "/admin/baremes?tab=palmares" },
];
const positionLabels: Record<string, string> = { GK: "Gardien", DF: "Défenseur", MF: "Milieu", FW: "Attaquant" };
const bandLabels: Record<string, string> = { "1": "1er", "2": "2e", "3": "3e", "10": "4e – 10e", "20": "11e – 20e", "30": "21e – 30e", "50": "31e – 50e", "100": "51e – 100e" };
const categoryLabels: Record<string, string> = { overall: "Général", first_half: "Phase aller", primes: "Primes", predictions: "Pronos", matchday_primes: "Journée primes", matchday_predictions: "Journée pronos" };
const euro = (value: number) => Math.round(value * 100) / 100;
const pct = (ratio: number) => Math.round(ratio * 10000) / 100;

function Hidden({ tab }: { tab: string }) { return <input type="hidden" name="tab" value={tab} />; }

function GeneralTab({ s }: { s: RulesSettings }) {
  return (
    <ActionForm action={saveBaremes} className="ad-stack" submitLabel="Enregistrer les barèmes">
      <Hidden tab="general" />
      <div className="ad-grid-3">
        <Card title="Budget">
          <div className="ad-form">
            <NumberField name="budget.initial" label="Budget de départ (€)" defaultValue={euro(s.budget.initial)} step="100000" hint="Budget d’un nouveau manager (montant fixe, Figma)" />
            <NumberField name="budget.positiveShareToBudgetPct" label="Part des primes au budget" suffix="%" defaultValue={s.budget.positiveShareToBudgetPct} step="1" />
            <NumberField name="lockedShare" label="Part du compte bloqué" suffix="%" defaultValue={100 - s.budget.positiveShareToBudgetPct} disabled hint="Calculée : 100 % − part des primes au budget" />
          </div>
        </Card>
        <Card title="Transferts">
          <div className="ad-form">
            <NumberField name="quota" label="Nombre de transferts entre 2 journées" defaultValue={marketfootRulesConfig.transfers.quotaPerMatchday} disabled hint="Règle structurelle appliquée par la base de données (PRD §23)" />
            <NumberField name="clubLimit" label="Joueurs d’un même club" defaultValue={marketfootRulesConfig.squad.maxPlayersPerClub} disabled hint="Règle structurelle appliquée par la base de données (PRD §23)" />
            <NumberField name="freeze" label="Gel avant le coup d’envoi (heures)" defaultValue={s.freeze.hoursBeforeKickoff} disabled hint="Appliqué par la base de données (PRD §7.2)" />
            <NumberField name="transfers.fixedMercadoCommission" label="Commission fixe par ordre Mercato (€)" defaultValue={euro(s.transfers.fixedMercadoCommission)} step="1000" />
          </div>
        </Card>
        <Card title="Impacts">
          <div className="ad-form">
            <NumberField name="transfers.impactBuy" label="Impact achat (€)" defaultValue={euro(s.transfers.impactBuy)} step="1000" />
            <NumberField name="transfers.impactSale" label="Impact vente (€)" defaultValue={euro(s.transfers.impactSale)} step="1000" />
            <NumberField name="transfers.mercadoSharePct" label="Part appliquée au mercato" suffix="%" defaultValue={s.transfers.mercadoSharePct} step="1" />
            <NumberField name="market.directDemandReal" label="Impact sur la valeur réelle (€)" defaultValue={euro(s.market.directDemandReal)} step="1000" hint="Achat ou vente en transfert libre" />
            <NumberField name="market.valueFloor" label="Valeur minimale d’un joueur (€)" defaultValue={euro(s.market.valueFloor)} step="10000" hint="Aucune valeur MarketFoot ne descend en dessous" />
          </div>
        </Card>
      </div>

      <Card title="Taxe de transfert (PRD §8.4, selon la période et la journée)">
        <div className="ad-table-scroll">
          <table className="ad-table">
            <thead><tr><th>Contexte</th>{[0, 1, 2].map((i) => <th key={i}>Tranche {i + 1} — jusqu’à la journée / taux</th>)}</tr></thead>
            <tbody>
              {(["direct", "mercado"] as const).map((mode) => (
                <tr key={mode}>
                  <td>{mode === "direct" ? "Transfert libre (hors fenêtre)" : "Transfert Mercato"}</td>
                  {s.transfers.tax[mode].map((step, i) => (
                    <td key={i}><div className="ad-pair">
                      <NumberField name={`transfers.tax.${mode}.${i}.throughMatchday`} label="Journée" defaultValue={step.throughMatchday} step="1" />
                      <NumberField name={`pct:transfers.tax.${mode}.${i}.rate`} label="Taux %" defaultValue={pct(step.rate)} step="0.01" />
                    </div></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="ad-grid-3">
        <Card title="Capitaine">
          <div className="ad-form">
            <NumberField name="captain.multiplier" label="Multiplicateur" defaultValue={s.captain.multiplier} step="0.5" />
            <NumberField name="captainMax" label="Maximum par joueur" defaultValue={marketfootRulesConfig.captain.maxUsesPerChampionship} disabled hint="Règle structurelle (PRD §6.3)" />
          </div>
        </Card>
        <Card title="Pronostics">
          <div className="ad-form">
            <NumberField name="predictions.rewardPerCorrect" label="Gain par bon pronostic (€)" defaultValue={euro(s.predictions.rewardPerCorrect)} step="1000" hint="Versé une fois pour chaque bon pronostic, jamais négatif" />
            <NumberField name="predictions.shareToBudgetPct" label="Part des pronostics au budget" suffix="%" defaultValue={s.predictions.shareToBudgetPct} step="1" />
            <p className="ad-muted">Part du compte bloqué : <b>{100 - s.predictions.shareToBudgetPct} %</b>.</p>
          </div>
        </Card>
        <Card title="Bonus">
          <div className="ad-form">
            <NumberField name="bonus.gainPct" label="Gain d’un bonus réussi (par rapport aux primes des titulaires)" suffix="%" defaultValue={s.bonus.gainPct} step="1" />
          </div>
        </Card>
      </div>

      <Card title="Liste des bonus (PRD §6.4)" flush>
        <div className="ad-table-scroll">
          <table className="ad-table">
            <thead><tr><th>Statut</th><th>Nom</th><th>Condition</th><th>Max / saison</th></tr></thead>
            <tbody>
              {bonusCatalogue.map((bonus) => {
                const index = s.bonus.list.findIndex((item) => item.id === bonus.id);
                const row = s.bonus.list[index];
                return (
                  <tr key={bonus.id}>
                    <td><input type="hidden" name={`bool:bonus.list.${index}.enabled`} value="false" /><input type="checkbox" name={`bool:bonus.list.${index}.enabled`} value="true" defaultChecked={row.enabled} aria-label={`Activer ${bonus.title}`} /></td>
                    <td><b>{bonus.title}</b></td>
                    <td>{bonus.text}</td>
                    <td style={{ width: 160 }}><NumberField name={`bonus.list.${index}.maxPerSeason`} defaultValue={row.maxPerSeason} step="1" hideLabel label={`Maximum ${bonus.title}`} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </ActionForm>
  );
}

type PrimeKey = "appearance" | "goal" | "penaltyScored" | "assist" | "cleanSheet" | "hatTrick" | "save" | "eightSaves" | "yellow" | "red" | "penaltyMissed" | "ownGoal" | "conceded";
const minuteBands = ["0′ – < 10′", "10′ – < 20′", "20′ – < 30′", "30′ – < 40′", "40′ – < 50′", "50′ – < 60′", "60′ – < 70′", "70′ – < 80′", "80′ – < 90′", "≥ 90′"];

function Tag({ kind }: { kind?: "PH" | "PB" }) {
  if (!kind) return null;
  return <span className={`ad-weight-tag ad-weight-tag--${kind}`} title={kind === "PH" ? "Soumis à la pondération haute" : "Soumis à la pondération basse"}>{kind}</span>;
}
function PrimeRow({ title, path, kind, s }: { title: string; path: PrimeKey; kind?: "PH" | "PB"; s: RulesSettings }) {
  return (
    <tr>
      <td><span className="ad-prime-name"><Tag kind={kind} />{title}</span></td>
      {positionKeys.map((pos) => <td key={pos}><NumberField name={`primes.${path}.${pos}`} defaultValue={euro(s.primes[path][pos])} step="1000" hideLabel label={`${title} ${positionLabels[pos]}`} /></td>)}
    </tr>
  );
}

function PrimesTab({ s }: { s: RulesSettings }) {
  const head = <thead><tr><th>Événement</th>{positionKeys.map((pos) => <th key={pos}>{positionLabels[pos]}</th>)}</tr></thead>;
  return (
    <ActionForm action={saveBaremes} className="ad-stack" submitLabel="Enregistrer les barèmes">
      <Hidden tab="primes" />
      <Card title="Pondération (temps de jeu)" flush>
        <div className="ad-table-scroll"><table className="ad-table ad-weights">
          <thead><tr><th />{minuteBands.map((band) => <th key={band}>{band}</th>)}</tr></thead>
          <tbody>
            {([["high", "Pondération haute", "PH"], ["low", "Pondération basse", "PB"]] as const).map(([key, label, kind]) => (
              <tr key={key}>
                <td><span className="ad-prime-name">{label} <Tag kind={kind} /></span></td>
                {s.primes.weighting[key].map((value, i) => <td key={i}><NumberField name={`primes.weighting.${key}.${i}`} defaultValue={value} step="0.05" hideLabel label={`${label} ${minuteBands[i]}`} /></td>)}
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="ad-muted ad-card-body" style={{ fontSize: 12 }}>Exemple : un attaquant titulaire joue 62′, marque, son équipe gagne 1–0 à domicile → 80 000 × 0,7 + 150 000 × 1,3 + 80 000 × 0,7 + 20 000 × 0,7 = 321 000 €.</p>
      </Card>
      <Card title={<span className="ad-prime-name"><Tag kind="PB" />Performance d’équipes – soumises à la pondération basse</span>}>
        <div className="ad-grid-3" style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))" }}>
          {([["away_win", "Victoire à l’extérieur"], ["home_win", "Victoire à domicile"], ["away_draw", "Nul à l’extérieur"], ["home_draw", "Nul à domicile"], ["away_loss", "Défaite à l’extérieur"], ["home_loss", "Défaite à domicile"]] as const).map(([key, label]) => (
            <NumberField key={key} name={`teamResult.${key}`} label={label} defaultValue={euro(s.teamResult[key])} step="1000" />
          ))}
        </div>
      </Card>
      <div className="ad-grid-2" style={{ alignItems: "start" }}>
        <Card title="Primes positives" flush>
          <div className="ad-table-scroll"><table className="ad-table ad-primes">{head}<tbody>
            <PrimeRow title="Temps de jeu" path="appearance" kind="PB" s={s} />
            <PrimeRow title="But" path="goal" kind="PH" s={s} />
            <PrimeRow title="Pénalty réussi" path="penaltyScored" kind="PH" s={s} />
            <PrimeRow title="Passe décisive" path="assist" kind="PH" s={s} />
            <PrimeRow title="Clean Sheet" path="cleanSheet" kind="PB" s={s} />
            <PrimeRow title="Bonus 3 buts" path="hatTrick" s={s} />
            <PrimeRow title="Arrêts du gardien" path="save" s={s} />
            <PrimeRow title="Bonus 8 arrêts" path="eightSaves" s={s} />
          </tbody></table></div>
        </Card>
        <Card title="Primes négatives" flush>
          <div className="ad-table-scroll"><table className="ad-table ad-primes">{head}<tbody>
            <PrimeRow title="Carton jaune" path="yellow" kind="PH" s={s} />
            <PrimeRow title="Carton rouge" path="red" kind="PH" s={s} />
            <PrimeRow title="Pénalty raté" path="penaltyMissed" kind="PH" s={s} />
            <PrimeRow title="CSC" path="ownGoal" kind="PH" s={s} />
            <PrimeRow title="Par but encaissé" path="conceded" s={s} />
            <tr><td><span className="ad-prime-name">Match non joué</span></td><td colSpan={4}><div style={{ maxWidth: 200 }}><NumberField name="primes.notPlayed" defaultValue={euro(s.primes.notPlayed)} step="1000" hideLabel label="Match non joué" /></div></td></tr>
          </tbody></table></div>
        </Card>
      </div>
      <p className="ad-muted">Temps de jeu : versé à tout joueur qui joue, titulaire ou entré en jeu (90′ = 100 %, 68′ = 70 %, 42′ = 50 %, 15′ = 20 %). Match non joué : joueur de ta compo qui ne joue pas. Bonus 3 buts : au moins 3 buts dans le match. Bonus 8 arrêts : au moins 8 arrêts dans le match. Les primes sans étiquette ne sont pas pondérées.</p>
    </ActionForm>
  );
}

/** Category header of the points table, with its trophy (client, 29 Nov: "trophy image next to the corresponding category"). */
function TrophyHead({ category }: { category: string }) {
  return (
    <span className="ad-trophy-head">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={trophyImage(`${category}:1`) ?? ""} alt="" width={26} height={26} />
      {categoryLabels[category]}
    </span>
  );
}

function TrophyImages({ s }: { s: RulesSettings }) {
  return (
    <Card title="Images des trophées" flush>
      <p className="ad-muted ad-card-body" style={{ paddingBottom: 0 }}>Cliquez sur une image pour la remplacer (PNG, JPG, WebP ou SVG, 1,5 Mo max). Elle change partout : Palmarès, carte du manager, classements.</p>
      <div className="ad-trophy-grid">
        {trophySections.flatMap((section) => section.rows).map((row) => (
          <div key={row.key} className="ad-trophy-row">
            <b>{categoryLabels[row.category]}</b>
            <div className="ad-trophy-list">
              {row.bands.map((band) => {
                const key = `${row.category}:${band}`;
                return <div key={key}><TrophyImageEditor trophyKey={key} src={trophyImage(key) ?? ""} label={`${categoryLabels[row.category]} – ${bandLabels[String(band)]}`} custom={Boolean(s.trophyImages[key])} /><small>{bandLabels[String(band)]}</small></div>;
              })}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function PalmaresTab({ s }: { s: RulesSettings }) {
  return (
    <>
    <ActionForm action={saveBaremes} className="ad-stack" submitLabel="Enregistrer les barèmes">
      <Hidden tab="palmares" />
      <Card title="Points palmarès (PRD §16.1)" flush>
        <div className="ad-table-scroll">
          <table className="ad-table">
            <thead><tr><th>Rang</th>{honoursCategories.map((category) => <th key={category}><TrophyHead category={category} /></th>)}</tr></thead>
            <tbody>
              {honoursBandKeys.map((band) => (
                <tr key={band}>
                  <td>{bandLabels[band]}</td>
                  {honoursCategories.map((category) => <td key={category} style={{ minWidth: 120 }}><NumberField name={`honours.${category}.${band}`} defaultValue={s.honours[category]?.[band] ?? 0} step="1" hideLabel label={`${categoryLabels[category]} ${bandLabels[band]}`} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </ActionForm>
    <div className="ad-section"><TrophyImages s={s} /></div>
    </>
  );
}

export default async function BaremesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const requested = (await searchParams).tab;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "general";
  const [{ settings, version }, versions] = await Promise.all([ensureRulesSettings(), listRulesVersions(6)]);
  return (
    <main>
      <PageHeader title="Barèmes" actions={<span className="ad-chip ad-chip--info">{version ? `Version ${version}` : "Valeurs par défaut"}</span>} />
      <PillTabs tabs={tabs} active={tab} />
      {tab === "general" && <GeneralTab s={settings} />}
      {tab === "primes" && <PrimesTab s={settings} />}
      {tab === "palmares" && <PalmaresTab s={settings} />}
      {versions.length > 0 && (
        <Card title="Historique des versions" className="ad-section" flush>
          <table className="ad-table">
            <thead><tr><th>Version</th><th>Date</th><th>Note</th><th /></tr></thead>
            <tbody>
              {versions.map((item) => (
                <tr key={item.id}>
                  <td>v{item.version} {item.isActive && <span className="ad-chip ad-chip--ok">Active</span>}</td>
                  <td>{formatDateTime(item.createdAt)}</td>
                  <td>{item.note ?? "—"}</td>
                  <td className="ad-actions">{!item.isActive && <ConfirmAction action={restoreBaremes} fields={{ version: String(item.version) }} label="Restaurer" variant="outline" message={`Restaurer la version ${item.version} ? Elle deviendra une nouvelle version active.`} confirmLabel="Restaurer" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </main>
  );
}
