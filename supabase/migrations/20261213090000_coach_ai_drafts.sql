-- Programmes that ChatGPT or Claude write for a coach through the APEX connector (`mcp` edge function).
-- They arrive as DRAFTS: nothing reaches a client until the coach opens the draft in Builder,
-- checks every line and accepts it. The function inserts with the service role; the coach reads,
-- marks used and deletes their own. Needs 20261212090000_coach_api_keys.sql first. Safe to run more than once.

create table if not exists public.coach_ai_drafts (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  client_id   uuid references public.profiles (id) on delete set null,
  name        text not null check (length(name) between 1 and 120),
  body        text not null check (length(body) between 1 and 30000),
  note        text check (length(note) <= 2000),
  source      text not null default 'AI assistant' check (length(source) <= 60),
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);
create index if not exists coach_ai_drafts_coach_idx on public.coach_ai_drafts (coach_id, created_at desc);

alter table public.coach_ai_drafts enable row level security;

drop policy if exists "coach reads own ai drafts" on public.coach_ai_drafts;
create policy "coach reads own ai drafts" on public.coach_ai_drafts for select
  using (coach_id = auth.uid());

drop policy if exists "coach marks own ai drafts" on public.coach_ai_drafts;
create policy "coach marks own ai drafts" on public.coach_ai_drafts for update
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

drop policy if exists "coach deletes own ai drafts" on public.coach_ai_drafts;
create policy "coach deletes own ai drafts" on public.coach_ai_drafts for delete
  using (coach_id = auth.uid());
