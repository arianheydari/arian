-- =========================================================================
-- Arian — Supabase schema. SUPABASE.md sections 4, 5 and 6.
--
-- Run this whole file ONCE, in the SQL editor, BEFORE the owner account is
-- created. The seed trigger at the bottom fires on insert into auth.users,
-- so an account created first never gets its 7 exercises or its settings row.
-- =========================================================================

-- ------------------------------------------------- section 4: enums + tables
create type category       as enum ('pull', 'push', 'legs', 'core', 'other');
create type measure        as enum ('reps', 'seconds');
create type program_status as enum ('active', 'finished');
create type session_status as enum ('done', 'skipped');

create table exercises (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade
                      default auth.uid(),
  name              text not null,
  category          category not null,
  measure           measure  not null,
  bodyweight_factor real not null,
  target_low          integer,
  target_high         integer,
  increment_kg        real    not null default 2.5,
  rest_target_seconds integer not null default 90,
  archived          boolean not null default false,
  created_at        timestamptz not null default now()
);
create index on exercises (user_id, name);

-- slots stays an embedded array, as jsonb, exactly as it is in the app.
-- Shape: [{ order:int, label:text, kind:'work'|'rest', category:category|null }]
create table programs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade
                  default auth.uid(),
  name          text not null,
  slots         jsonb not null default '[]'::jsonb,
  start_date    timestamptz not null,
  end_date      timestamptz,
  target_cycles integer,
  status        program_status not null default 'active'
);
create index on programs (user_id, status, start_date);

create table sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade
                    default auth.uid(),
  program_id      uuid not null references programs(id) on delete cascade,
  cycle_number    integer not null,
  slot_order      integer not null,
  -- Frozen label. Renaming a slot must not rewrite history.
  slot_label_snap text not null,
  date            timestamptz not null,
  bodyweight_kg   real not null,
  note            text not null default '',
  status          session_status not null,
  -- Null while the session is still being logged. Set when Done is tapped.
  -- The log screen owns Today until this is filled in.
  finished_at     timestamptz
);
create index on sessions (user_id, program_id, date);
create index on sessions (user_id, program_id, cycle_number);

create table sets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade
                default auth.uid(),
  session_id  uuid not null references sessions(id) on delete cascade,
  -- Exercises are soft deleted via `archived`; a hard delete must never
  -- silently erase past sets.
  exercise_id uuid not null references exercises(id) on delete restrict,
  "order"     integer not null,
  reps        integer,
  seconds     integer,
  added_kg    real not null,     -- may be negative: band assistance
  rpe         real,
  is_warmup   boolean not null default false,
  note        text not null default '',

  -- Was app convention only. Now enforced by the database.
  constraint reps_xor_seconds check (num_nonnulls(reps, seconds) = 1)
);
create index on sets (user_id, session_id);
create index on sets (user_id, exercise_id);

-- Was a singleton keyed on the literal string "settings". Re-keyed on user_id.
create table settings (
  user_id         uuid primary key references auth.users(id) on delete cascade
                    default auth.uid(),
  unit            text not null default 'kg',
  last_backup_at  timestamptz,
  backup_nag_days integer not null default 14
);

-- ------------------------------------------------------- section 5: RLS
alter table exercises enable row level security;
alter table programs  enable row level security;
alter table sessions  enable row level security;
alter table sets      enable row level security;
alter table settings  enable row level security;

create policy owner_all on exercises for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on programs  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on sessions  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on sets      for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner_all on settings  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- --------------------------------------------- section 6: seed a new user
-- The Postgres equivalent of Dexie's db.on("populate"). Must exist before the
-- owner account is created.
create or replace function seed_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.exercises (user_id, name, category, measure, bodyweight_factor)
  values
    (new.id, 'Weighted Pull-up',     'pull', 'reps',    1),
    (new.id, 'Weighted Chin-up',     'pull', 'reps',    1),
    (new.id, 'Neutral-Grip Pull-up', 'pull', 'reps',    1),
    (new.id, 'Weighted Dip',         'push', 'reps',    1),
    (new.id, 'Push-up',              'push', 'reps',    0.65),
    (new.id, 'Weighted Hang',        'pull', 'seconds', 1),
    (new.id, 'L-sit',                'core', 'seconds', 1);

  insert into public.settings (user_id) values (new.id);
  return new;
end;
$fn$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function seed_new_user();
