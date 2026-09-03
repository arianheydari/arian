-- Per-exercise configuration for the progression target and the rest timer.
-- Both features read these on the log screen, where the exercise list is
-- already loaded, so neither costs a round trip.
--
-- target_low / target_high are nullable on purpose: null means this lift has
-- no target, which is what every existing row should mean until it is set by
-- hand. increment_kg and rest_target_seconds always have a sane default, so
-- they are not null and no caller has to branch.

alter table exercises
  add column if not exists target_low           integer,
  add column if not exists target_high          integer,
  add column if not exists increment_kg         real    not null default 2.5,
  add column if not exists rest_target_seconds  integer not null default 90;
