"use client";

import { SignIn } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Screen } from "@/components/ui/Screen";
import { signIn } from "@/lib/supabase";

/* =========================================================================
   SUPABASE.md section 7. The whole app sits behind this one form.

   Deliberately plain, and built from the components that were already here.
   Two real inputs with the right `type` and `autoComplete`, so the phone's
   password manager offers to fill and to save. That is the difference
   between typing a long password every session and never typing it again.

   No sign-up link and no forgot-password link. There is one account, it was
   created by hand, and recovery is the Supabase dashboard. The email is
   never pre-filled or hardcoded: the password manager knows it, and a real
   address in the source is a small leak for no convenience.
   ========================================================================= */

/** Supabase error strings are for developers. This screen has two failures. */
function readable(message: string) {
  if (/invalid login credentials/i.test(message)) {
    return "That email and password do not match.";
  }
  if (/email not confirmed/i.test(message)) {
    return "That account is not confirmed yet. Confirm it in Supabase.";
  }
  if (/fetch|network|failed to fetch/i.test(message)) {
    return "Could not reach the server. Check your signal and try again.";
  }
  return "Could not sign in. Try again.";
}

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await signIn(email.trim(), password);
      // On success the auth listener in AuthGate swaps the screen. Nothing
      // to do here, and no router call: there is no route to go to.
      if (failed) setError(readable(failed.message));
    } catch {
      setError("Could not reach the server. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Sign in" status="One account, one log">
      <Card>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Input
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            full
            size="lg"
            type="submit"
            disabled={busy}
            icon={<SignIn size={18} weight="bold" />}
          >
            {busy ? "Signing in…" : "Sign in"}
          </Button>
          {error && (
            <p data-login-error role="alert" className="text-body font-medium text-negative">
              {error}
            </p>
          )}
        </form>
      </Card>
      <p className="text-small text-ink-muted">
        One account, made by hand. There is no sign-up and no reset link here:
        the password is reset from the Supabase dashboard.
      </p>
    </Screen>
  );
}
