-- Coach comments on a client's meals: a short note on any meal of any day ("Good protein here").
-- The coach writes and removes them, the client reads them on that meal. Mirrors packages/core/src/mealNotes.ts.
-- Safe to run more than once. Needs the habits SQL (20261102200000_habits_nutrition_intake.sql) first, for is_coach_of.

create table if not exists public.meal_notes (
  id          uuid primary key,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  day         date not null,
  meal        text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  body        text not null check (length(body) between 1 and 300),
  created_at  timestamptz not null default now()
);
create index if not exists meal_notes_client_idx on public.meal_notes (client_id, day desc);

alter table public.meal_notes enable row level security;
drop policy if exists "coach writes client meal notes" on public.meal_notes;
create policy "coach writes client meal notes" on public.meal_notes for all
  using (public.is_coach_of(client_id)) with check (public.is_coach_of(client_id));
drop policy if exists "client reads own meal notes" on public.meal_notes;
create policy "client reads own meal notes" on public.meal_notes for select
  using (client_id = auth.uid());

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'meal_notes') then
    alter publication supabase_realtime add table public.meal_notes;
  end if;
end $$;
