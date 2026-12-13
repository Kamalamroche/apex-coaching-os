-- Connect ChatGPT or Claude: personal keys a coach makes so an AI assistant can READ their own clients' data
-- through the `mcp` edge function. Only a SHA-256 hash of each key is kept; the key itself is shown once.
-- The function reads with the service role and only ever returns the key owner's own clients.
-- Safe to run more than once.

create table if not exists public.coach_api_keys (
  id            uuid primary key default gen_random_uuid(),
  coach_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  key_hash      text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  hint          text not null default '' check (length(hint) <= 8),
  label         text not null default 'AI assistant' check (length(label) between 1 and 60),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index if not exists coach_api_keys_coach_idx on public.coach_api_keys (coach_id);

alter table public.coach_api_keys enable row level security;

drop policy if exists "coach reads own api keys" on public.coach_api_keys;
create policy "coach reads own api keys" on public.coach_api_keys for select
  using (coach_id = auth.uid());

drop policy if exists "coach makes own api keys" on public.coach_api_keys;
create policy "coach makes own api keys" on public.coach_api_keys for insert
  with check (
    coach_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach')
  );

drop policy if exists "coach revokes own api keys" on public.coach_api_keys;
create policy "coach revokes own api keys" on public.coach_api_keys for update
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

drop policy if exists "coach deletes own api keys" on public.coach_api_keys;
create policy "coach deletes own api keys" on public.coach_api_keys for delete
  using (coach_id = auth.uid());
