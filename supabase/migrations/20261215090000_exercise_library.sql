-- The trainer's own exercise library (stage 1): exercises written by the trainer or linked from YouTube,
-- and APEX movements the trainer saves. Mirrors packages/core/src/exerciseLibrary.ts. Safe to run more than once.
-- Nothing is renamed or dropped: the 637 APEX movements keep their ids, and every new column has a safe default.
-- The existing rules on public.exercises already keep a trainer's own exercises private to them and their clients.

alter table public.exercises
  add column if not exists source      text not null default 'apex',
  add column if not exists visibility  text not null default 'private',
  add column if not exists description text,
  add column if not exists steps       text[] not null default '{}',
  add column if not exists difficulty  text,
  add column if not exists variations  text[] not null default '{}',
  add column if not exists youtube_id  text,
  add column if not exists archived_at timestamptz,
  add column if not exists updated_at  timestamptz not null default now();

alter table public.exercises drop constraint if exists exercises_source_check;
alter table public.exercises add constraint exercises_source_check check (source in ('apex', 'custom', 'youtube', 'upload'));
alter table public.exercises drop constraint if exists exercises_visibility_check;
alter table public.exercises add constraint exercises_visibility_check check (visibility in ('private', 'team'));
alter table public.exercises drop constraint if exists exercises_difficulty_check;
alter table public.exercises add constraint exercises_difficulty_check check (difficulty is null or difficulty in ('Beginner', 'Intermediate', 'Advanced'));
alter table public.exercises drop constraint if exists exercises_youtube_id_check;
alter table public.exercises add constraint exercises_youtube_id_check check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');
alter table public.exercises drop constraint if exists exercises_text_check;
alter table public.exercises add constraint exercises_text_check check (
  length(name) between 2 and 80 and coalesce(length(description), 0) <= 600 and coalesce(length(common_mistake), 0) <= 600
  and coalesce(array_length(steps, 1), 0) <= 12 and coalesce(array_length(cues, 1), 0) <= 12
  and coalesce(array_length(variations, 1), 0) <= 12 and coalesce(array_length(muscles, 1), 0) <= 12);

-- A trainer's exercise is never an APEX one, and an APEX one always has no owner.
update public.exercises set source = 'custom' where owner_coach_id is not null and source = 'apex';
alter table public.exercises drop constraint if exists exercises_owner_source_check;
alter table public.exercises add constraint exercises_owner_source_check check ((owner_coach_id is null) = (source = 'apex'));

-- APEX keeps ids below 100000 for its own library, so trainers' exercises never clash with new APEX movements.
select setval(pg_get_serial_sequence('public.exercises', 'id'), greatest((select max(id) from public.exercises), 100000));

-- APEX movements a trainer saves to "My exercises", optionally in a folder.
create table if not exists public.coach_saved_exercises (
  coach_id     uuid not null references public.profiles (id) on delete cascade,
  exercise_id  bigint not null references public.exercises (id) on delete cascade,
  folder       text check (folder is null or length(folder) between 1 and 40),
  saved_at     timestamptz not null default now(),
  primary key (coach_id, exercise_id)
);

alter table public.coach_saved_exercises enable row level security;
drop policy if exists "coach manages saved exercises" on public.coach_saved_exercises;
create policy "coach manages saved exercises" on public.coach_saved_exercises for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
