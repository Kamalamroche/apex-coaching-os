-- Nutrition round 2: the coach's eating window per client, and foods the coach adds for their clients.
-- Mirrors NutritionTargetsRow.eating_window and CoachFoodRow in packages/core/src/nutritionRound2.ts.
-- Safe to run more than once. Needs public.is_my_coach() from 20261103180000_bookings.sql.

-- 1. Eating window on the client's targets: {"start":"12:00","end":"20:00"} or null for none.
alter table public.nutrition_targets add column if not exists eating_window jsonb
  check (eating_window is null or (jsonb_typeof(eating_window) = 'object' and pg_column_size(eating_window) < 500));

-- 2. Coach foods: foods a coach adds (gym café, their own snacks); their clients find them first in food search.
create table if not exists public.coach_foods (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  food        jsonb not null check (jsonb_typeof(food) = 'object' and pg_column_size(food) < 4000),
  updated_at  timestamptz not null default now()
);
create index if not exists coach_foods_coach_idx on public.coach_foods (coach_id, updated_at desc);

alter table public.coach_foods enable row level security;
drop policy if exists "coach manages own foods" on public.coach_foods;
create policy "coach manages own foods" on public.coach_foods for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
drop policy if exists "client reads coach foods" on public.coach_foods;
create policy "client reads coach foods" on public.coach_foods for select
  using (public.is_my_coach(coach_id));
