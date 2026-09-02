"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { LoginScreen } from "@/components/LoginScreen";
import { Failure } from "@/components/ui/Failure";
import { LoadingScreen } from "@/components/ui/Loading";
import { isConfigured, supabase } from "@/lib/supabase";

/* =========================================================================
   This sits where StorageGate sat, and it has the same shape of job: one
   check, in one place, that turns a whole-app failure into a screen.

   The failure it guards has changed. It used to be a browser refusing
   IndexedDB. Now it is being signed out, so this is the login wall.

   Three states, not two. `undefined` means the session is still being read
   from localStorage; rendering the login form during that gap would flash
   it on every single page load.

   `onAuthStateChange` is not optional. A refresh token can expire or be
   revoked while the app is open. Without the listener the app keeps
   rendering a signed-in shell whose every query returns nothing, which
   looks exactly like data loss.
   ========================================================================= */

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) =>
      setSession(next),
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isConfigured) {
    return (
      <Failure
        title="The app is not connected"
        message="NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY is missing."
        hint="Create .env.local in the project root with the project URL and the anon key from the Supabase dashboard, then restart the dev server."
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (session === undefined) return <LoadingScreen title="Arian" />;
  if (session === null) return <LoginScreen />;
  return <>{children}</>;
}
