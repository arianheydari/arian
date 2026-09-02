"use client";

import {
  createClient,
  type PostgrestError,
  type PostgrestMaybeSingleResponse,
  type PostgrestResponse,
  type PostgrestSingleResponse,
} from "@supabase/supabase-js";
import type { Database } from "./database.types";

/* =========================================================================
   SUPABASE.md section 7. Browser only: no Proxy, no SSR, no cookies.

   `@supabase/ssr` exists to share a session between server and browser. This
   app has no server code that reads data, so the session never leaves the
   browser and never needs to be a cookie. supabase-js keeps it in
   localStorage and refreshes the token itself.

   That also sidesteps the Next.js 16 middleware -> proxy rename entirely.
   ========================================================================= */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * False when `.env.local` is missing or half filled in. `createClient` throws
 * on an empty url, and that throw happens at import time, which turns a
 * missing file into a blank page during the build. AuthGate reads this and
 * shows a readable screen instead.
 */
export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient<Database>(
  url ?? "http://supabase.invalid",
  anonKey ?? "missing-anon-key",
);

export function signIn(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function signOut() {
  return supabase.auth.signOut();
}

/* There is deliberately no signUp anywhere in this app. The one account is
   created by hand in the dashboard and public sign-up is disabled server
   side. A signUp call would be dead code that stops being dead the moment
   someone re-enables sign-ups by accident. */

/**
 * Who is signed in. Only `backup.ts` needs it: every other write leaves
 * `user_id` to the column default, which is `auth.uid()`.
 */
export async function currentUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error("You are signed out. Sign in again and retry.");
  }
  return data.user.id;
}

/* ------------------------------------------------------------- errors */

/**
 * Until now this app made no network calls at all, so nothing handled a
 * failed one. Every read and write is one now, and a silent failure mid
 * workout loses real training data. So every query goes through here.
 */
export function unwrap<T>(result: PostgrestSingleResponse<T>, what: string): T {
  if (result.error) throw new Error(message(result.error, what));
  if (result.data === null) throw new Error(`${what} returned nothing.`);
  return result.data;
}

/**
 * The `maybeSingle()` twin. No row is an answer here, not a failure: asking
 * for a program that was deleted returns null, the same as it always did.
 * Its own response type already carries the null, so the signature is the
 * same one and only the throw is missing.
 */
export function maybe<T>(
  result: PostgrestMaybeSingleResponse<T>,
  what: string,
): T | null {
  if (result.error) throw new Error(message(result.error, what));
  return result.data;
}

/** Same, for writes that return no rows. */
export function check(
  result: { error: PostgrestError | null },
  what: string,
): void {
  if (result.error) throw new Error(message(result.error, what));
}

/* ------------------------------------------------------------- paging */

/**
 * PostgREST returns at most 1000 rows and says nothing about the ones it
 * dropped. Every read that can return a whole table goes through here, so
 * the ceiling is a page size rather than a silent truncation.
 *
 * The page function must carry an `.order(...)`, or the pages overlap.
 */
export const PAGE = 1000;

export async function allRows<T>(
  what: string,
  page: (from: number, to: number) => PromiseLike<PostgrestResponse<T>>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const chunk = unwrap(await page(from, from + PAGE - 1), what);
    out.push(...chunk);
    if (chunk.length < PAGE) return out;
  }
}

function message(error: PostgrestError, what: string) {
  // A dropped connection is the common one in a gym, and PostgREST reports it
  // as a fetch failure with no code. Say what to do, not what broke.
  if (!error.code && /fetch|network/i.test(error.message)) {
    return `Could not reach the server (${what}). Check your signal and try again.`;
  }
  return `${what} failed: ${error.message}`;
}
