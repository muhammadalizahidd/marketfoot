"use client";

import { useActionState, useId, useRef, useState } from "react";

import { signIn, signInWithGoogle, signUp, type AuthActionState } from "./actions";

const initialState: AuthActionState = {};
type Mode = "signin" | "signup";

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M4 4l16 16" />}
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * Sign-in / sign-up card in the app's own vocabulary: tabs like the Général / Domicile / Extérieur switch, app inputs,
 * a show/hide password toggle and the Google button. Used on /connexion and, in sign-up mode, on the landing page.
 */
export function AuthForm({ devUser, initialMode = "signin", headingLevel = "h1" }: {
  devUser?: { label: string; email: string; password: string };
  initialMode?: Mode;
  headingLevel?: "h1" | "h2";
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [signInState, signInAction, signInPending] = useActionState(signIn, initialState);
  const [signUpState, signUpAction, signUpPending] = useActionState(signUp, initialState);
  const state = mode === "signin" ? signInState : signUpState;
  const pending = mode === "signin" ? signInPending : signUpPending;
  const id = useId();
  const Heading = headingLevel;
  const signup = mode === "signup";

  return (
    <section className="af" aria-labelledby={`${id}-title`}>
      <div className="af-tabs" role="tablist" aria-label="Connexion ou inscription">
        {(["signin", "signup"] as const).map((value) => (
          <button key={value} type="button" role="tab" aria-selected={mode === value} className={mode === value ? "is-active" : undefined}
            onClick={() => { setMode(value); setShowPassword(false); }}>
            {value === "signin" ? "Connexion" : "Créer un compte"}
          </button>
        ))}
      </div>
      <div className="af-body">
        <Heading id={`${id}-title`} className="af-title">{signup ? "Créez votre équipe" : "Content de vous revoir"}</Heading>
        <p className="af-lead">{signup ? "Gratuit, 100 % virtuel : 100 M€ pour recruter vos 19 joueurs." : "Retrouvez votre équipe avant le prochain match."}</p>

        <form ref={formRef} action={signup ? signUpAction : signInAction} noValidate className="af-form" key={mode}>
          {signup && (
            <label className="af-field">
              <span>Pseudo</span>
              <input name="username" autoComplete="username" minLength={3} maxLength={32} required aria-describedby={`${id}-pseudo`} />
              <small id={`${id}-pseudo`}>3 à 32 caractères : lettres, chiffres, espaces, tirets ou tirets bas.</small>
            </label>
          )}
          <label className="af-field">
            <span>Adresse e-mail</span>
            <input name="email" type="email" autoComplete="email" inputMode="email" required />
          </label>
          <label className="af-field">
            <span>Mot de passe</span>
            <span className="af-password">
              <input name="password" type={showPassword ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} minLength={8} required aria-describedby={signup ? `${id}-pw` : undefined} />
              <button type="button" className="af-eye" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={showPassword}>
                <EyeIcon open={!showPassword} />
              </button>
            </span>
            {signup && <small id={`${id}-pw`}>Au moins 8 caractères.</small>}
          </label>
          {state.error && <p className="af-msg af-msg--error" role="alert">{state.error}</p>}
          {state.message && <p className="af-msg af-msg--ok" role="status">{state.message}</p>}
          <button type="submit" className="af-submit" disabled={pending}>
            {pending ? "Patientez…" : signup ? "Créer mon compte" : "Se connecter"}
          </button>
        </form>

        <div className="af-or" aria-hidden="true"><span>ou</span></div>
        <form action={signInWithGoogle}>
          <button className="af-google" type="submit"><GoogleIcon />Continuer avec Google</button>
        </form>

        {devUser && !signup && (
          <button className="af-dev" type="button" data-dev-user onClick={() => {
            const form = formRef.current; if (!form) return;
            (form.elements.namedItem("email") as HTMLInputElement).value = devUser.email;
            (form.elements.namedItem("password") as HTMLInputElement).value = devUser.password;
          }}>Remplir avec le compte test ({devUser.label})</button>
        )}
        {signup && <p className="af-legal">Jeu gratuit et récréatif : aucun argent réel n’est misé ni gagné.</p>}
      </div>
    </section>
  );
}
