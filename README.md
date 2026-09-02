# Arian — Weighted Calisthenics Training Log

A personal training log for weighted calisthenics. It records every set, then
tells me at the end of a program how much stronger I actually got.

One user. One account, made by hand. The log lives in Supabase, so it survives
a cleared browser and shows the same sessions on the phone and the laptop.

## The core promise

> Weighted calisthenics load = **my body + the plate**.
> Any app that only tracks the plate is lying to me.

Every number in this app is computed on **total load**, never on added weight
alone:

```
totalLoad = (bodyweightKg × exercise.bodyweightFactor) + addedKg
e1RM      = totalLoad × (1 + reps / 30)      # Epley, rep-based exercises
holdScore = totalLoad × seconds              # seconds-based exercises
```

Band assistance is recorded as a negative `addedKg`. It is not a special case.

## The training model

The program is a **repeating loop**, not a weekday schedule. A default loop is
Pull / Rest / Push / Legs / Rest, then it repeats. Day 1 of cycle 2 may land on
any weekday.

So the app tracks position in the loop, never the calendar. Charts use session
or cycle number on the X axis. Consistency is measured as real days per cycle
against planned days per cycle — that single number is the discipline score.

Editing the loop does not break history. Each logged session stores a snapshot
of its slot label, so renaming "Legs" to "Lower" leaves old sessions reading
"Legs".

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind v4
- Supabase (Postgres + Auth) — the log lives in one account, behind Row Level
  Security. Browser only: no server components, no route handlers, no proxy
- Custom SVG charts, no chart library
- PWA, installable. The shell opens offline; the data does not
- Light mode only, by decision. Kilograms only.

## Data

Five tables: `Exercise`, `Program`, `Session`, `SetEntry`, `Settings`. Full
shapes are in [`PLAN.md`](PLAN.md) section 4.

There is no analytics. The data is in Supabase under one account and nowhere
else. Back up from Settings — JSON backup or a CSV of every set. The app nags
after 14 days without a backup.

## Setup

The app needs a Supabase project before it will run. The full plan is in
[`SUPABASE.md`](SUPABASE.md); the short version:

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor. All of
   it, **before** creating any user — the seed trigger fires on user creation.
3. **Authentication → Users → Add user**, with *Auto Confirm User* ticked.
4. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new
   users to sign up". Disable every other provider.
5. Copy `.env.example` to `.env.local` and fill in the project URL and the
   `anon` key.

The `anon` key is public by design and ships in the JavaScript bundle. Row
Level Security is what protects the data, not key secrecy. The `service_role`
key must never appear in this repo, and neither must the password.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
npm run dev:phone      # binds 0.0.0.0, for installing on a phone on the LAN
npm run build          # production build
npm run lint
```

## Screens

`/` Today · `/programs` · `/exercises` · `/history` · `/report` · `/settings`

`/kit` is a component gallery used during development, not part of the app.

## Verification scripts

Each sprint has a headless-browser script that drives the real app and asserts
the behaviour. They write screenshots and a PDF into `scripts/` (git-ignored).

```bash
npm run verify:exercises
npm run verify:cycle
npm run verify:logging
npm run verify:backup
npm run verify:report
npm run verify:print
npm run verify:polish
npm run verify:offline
npm run icons          # regenerate PWA icons from src/app/icon.svg
```

These need `npm run dev` already running, and Chrome installed at the path
hardcoded at the top of each script
(`C:/Program Files/Google/Chrome/Application/chrome.exe`). Edit that constant if
your Chrome lives elsewhere.

## Reports

The end-of-program report is designed for paper. Open `/report`, then print from
a laptop browser — the print CSS is the PDF layout. `npm run verify:print`
renders it to `scripts/report.pdf` for a quick look.
