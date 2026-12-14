-- Folders in the trainer's own exercise library (stage 3). Private to each trainer. One exercise sits in at most one
-- folder; deleting a folder keeps its exercises. Mirrors packages/core/src/exerciseFolders.ts. Safe to run more than once.

create table if not exists public.coach_exercise_folders (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 40),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, coach_id)
);
create unique index if not exists coach_exercise_folders_name on public.coach_exercise_folders (coach_id, lower(btrim(name)));

create table if not exists public.coach_exercise_filed (
  coach_id     uuid not null,
  exercise_id  bigint not null references public.exercises (id) on delete cascade,
  folder_id    uuid not null,
  primary key (coach_id, exercise_id),
  foreign key (folder_id, coach_id) references public.coach_exercise_folders (id, coach_id) on delete cascade
);

-- Up to 60 folders per trainer.
create or replace function public.guard_exercise_folder_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.coach_exercise_folders where coach_id = new.coach_id) >= 60 then
    raise exception 'You can have up to 60 folders.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_exercise_folder_count on public.coach_exercise_folders;
create trigger guard_exercise_folder_count before insert on public.coach_exercise_folders
  for each row execute function public.guard_exercise_folder_count();

alter table public.coach_exercise_folders enable row level security;
drop policy if exists "coach manages exercise folders" on public.coach_exercise_folders;
create policy "coach manages exercise folders" on public.coach_exercise_folders for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

-- A trainer files only APEX movements and their own exercises.
alter table public.coach_exercise_filed enable row level security;
drop policy if exists "coach files exercises" on public.coach_exercise_filed;
create policy "coach files exercises" on public.coach_exercise_filed for all
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and exists (
    select 1 from public.exercises e where e.id = exercise_id and (e.owner_coach_id is null or e.owner_coach_id = auth.uid())));
