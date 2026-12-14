import test from "node:test";
import assert from "node:assert/strict";
import { signUpSchema, usernameSchema } from "@/lib/validation/auth";

const account = { email: "joueur@example.test", password: "motdepasse8", passwordConfirm: "motdepasse8" };

test("pseudo accepts readable French names and normalizes pasted whitespace", () => {
  const result = usernameSchema.parse("  Équipe   de  Paris  ");
  assert.equal(result, "Équipe de Paris");
});

test("pseudo rejects punctuation that could be unsafe or ambiguous", () => {
  assert.equal(usernameSchema.safeParse("Joueur!").success, false);
});

test("signup needs only an e-mail and a password typed twice", () => {
  assert.equal(signUpSchema.safeParse(account).success, true);
  assert.equal(signUpSchema.safeParse({ ...account, passwordConfirm: "motdepasse9" }).success, false);
});
