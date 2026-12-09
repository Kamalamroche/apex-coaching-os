-- Supplements: the coach writes each client's supplement plan (name, dose, when to take it), the client ticks them off each day.
-- Clients can't change the plan, only tick it. Mirrors packages/core/src/supplements.ts. Safe to run more than once.
-- Needs the habits SQL (20261102200000_habits_nutrition_intake.sql) first, for is_coach_of.

create table if not exists public.supplement_plans (
  client_id   uuid primary key references public.profiles (id) on delete cascade,
  plan        jsonb not null default '{"items": []}'::jsonb check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 20000),
  updated_at  timestamptz not null default now()
);

alter table public.supplement_plans enable row level security;
drop policy if exists "coach writes client supplements" on public.supplement_plans;
create policy "coach writes client supplements" on public.supplement_plans for all
  using (public.is_coach_of(client_id)) with check (public.is_coach_of(client_id));
drop policy if exists "client reads own supplements" on public.supplement_plans;
create policy "client reads own supplements" on public.supplement_plans for select
  using (client_id = auth.uid());

create table if not exists public.supplement_ticks (
  client_id      uuid not null references public.profiles (id) on delete cascade,
  supplement_id  text not null check (length(supplement_id) between 1 and 64),
  day            date not null,
  primary key (client_id, supplement_id, day)
);
create index if not exists supplement_ticks_client_idx on public.supplement_ticks (client_id, day desc);

alter table public.supplement_ticks enable row level security;
-- The client ticks only their own.
drop policy if exists "client ticks own supplements" on public.supplement_ticks;
create policy "client ticks own supplements" on public.supplement_ticks for all
  using (client_id = auth.uid()) with check (client_id = auth.uid());
drop policy if exists "coach reads client supplement ticks" on public.supplement_ticks;
create policy "coach reads client supplement ticks" on public.supplement_ticks for select
  using (public.is_coach_of(client_id));

-- Live updates, so a plan the coach saves shows on the client's phone straight away, and ticks show for the coach.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'supplement_plans') then
      alter publication supabase_realtime add table public.supplement_plans;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'supplement_ticks') then
      alter publication supabase_realtime add table public.supplement_ticks;
    end if;
  end if;
end $$;
