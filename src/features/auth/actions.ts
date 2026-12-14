"use server";

import { redirect } from "next/navigation";

import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { getApplicationUrl } from "@/lib/supabase/env";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";

export type AuthActionState = { error?: string; email?: string };

export async function signIn(_: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Vérifiez vos informations." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Adresse e-mail ou mot de passe incorrect." };
  // Administrators go straight to the admin portal.
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role === "admin") redirect("/admin");
  }
  redirect("/mon-equipe");
}

export async function signUp(_: AuthActionState, formData: FormData): Promise<AuthActionState> {
  // Handed back so the form keeps the address after an error (React resets the fields after an action).
  const email = String(formData.get("email") ?? "");
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { email, error: parsed.error.issues[0]?.message ?? "Vérifiez vos informations." };

  const credentials = { email: parsed.data.email, password: parsed.data.password };
  // Created already confirmed: no confirmation e-mail, so the account can be used straight away.
  const { error } = await createSupabaseAdminClient().auth.admin.createUser({ ...credentials, email_confirm: true });
  if (error) {
    return { email, error: error.code === "email_exists"
      ? "Un compte existe déjà avec cette adresse e-mail. Connectez-vous."
      : "Impossible de créer ce compte. Réessayez." };
  }

  const supabase = await createSupabaseServerClient();
  const { error: signInError } = await supabase.auth.signInWithPassword(credentials);
  if (signInError) return { email, error: "Compte créé. Connectez-vous avec votre e-mail et votre mot de passe." };
  redirect("/onboarding");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}

export async function signInWithGoogle() {
  const supabase = await createSupabaseServerClient();
  const { headers } = await import("next/headers");
  const origin = getApplicationUrl((await headers()).get("origin"));
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback?next=/onboarding` } });
  if (error || !data.url) redirect("/connexion?erreur=google");
  redirect(data.url);
}
