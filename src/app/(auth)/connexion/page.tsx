import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";

import { PublicHeader } from "@/components/layout/public-header";
import { getLandingData } from "@/data/repositories/landing-repository";
import { AuthForm } from "@/features/auth/auth-form";
import { getJerseyImage } from "@/lib/jersey-map";
import { clubShortName } from "@/lib/names";

import "../../landing.css";

export const metadata: Metadata = { title: "Connexion" };

/**
 * Development only: when the local QA fixture exists (scripts/qa-seed.ts writes .figma-cache/qa-credentials.json),
 * offer a one-click fill for the labelled test gamer. Never rendered in production builds.
 */
function devTestUser() {
  if (process.env.NODE_ENV === "production") return undefined;
  const file = join(process.cwd(), ".figma-cache", "qa-credentials.json");
  if (!existsSync(file)) return undefined;
  try {
    const { email, password } = JSON.parse(readFileSync(file, "utf8")) as { email?: string; password?: string };
    return email && password ? { label: "QA_Claude", email, password } : undefined;
  } catch { return undefined; }
}

const mEuro = (v: number) => `${(v / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ mode?: string; banned?: string }> }) {
  const q = await searchParams;
  const data = await getLandingData().catch(() => null);
  const preview = data?.eleven.slice(0, 3) ?? [];
  return (
    <div className="lp auth-v2">
      <PublicHeader nextMatch={data?.nextMatch} nav={false} current="connexion" />
      <main className="auth-v2-main">
        <div className="auth-v2-card">
          {q.banned && <p className="af-msg af-msg--error auth-v2-banned" role="alert">Ce compte a été suspendu par l’administration.</p>}
          <AuthForm devUser={devTestUser()} initialMode={q.mode === "inscription" ? "signup" : "signin"} />
        </div>
        <aside className="auth-v2-side" aria-label="Aperçu du jeu">
          <div className="tm-pitch auth-v2-pitch" aria-hidden="true">
            <ul className="lp-row">
              {preview.map((p, i) => (
                <li key={p.id} className="lp-slot" style={{ ["--i" as string]: i }}>
                  <span className="tm-jersey">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getJerseyImage(p.club)} alt="" />
                  </span>
                  <span className="tm-card lp-card">
                    <span className="tm-card-name">{p.name.replace(/^\S+\.\s/, "")}</span>
                    <span className="tm-card-value">{mEuro(p.value)}</span>
                    <span className="lp-card-club">{clubShortName(p.club)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <h2>Le prix de vos joueurs bouge avec la Ligue 1.</h2>
          <ul className="auth-v2-points">
            <li><b>19 joueurs réels</b> à recruter avec 100 M€ virtuels.</li>
            <li><b>Primes et malus</b> tirés des vrais matchs, chaque journée.</li>
            <li><b>Un marché vivant</b> : achats et ventes de tous les managers font les prix.</li>
          </ul>
        </aside>
      </main>
    </div>
  );
}
