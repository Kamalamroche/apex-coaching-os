-- Client journeys, client tasks, custom measures, the session shelf and scheduled team posts.
-- The coach writes all of it. Clients only tick their own tasks, log their own measures and read the shelf.
-- Mirrors packages/core/src/{tasks,journeys,measures,shelf,team}.ts. Safe to run more than once.
-- Needs the earlier SQL (is_coach_of, is_my_coach, team_posts, messages).

-- ───────────── Client tasks ─────────────
create table if not exists public.client_tasks (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  title       text not null check (length(trim(title)) between 1 and 80),
  note        text not null default '' check (length(note) <= 400),
  due_on      date,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  source      text not null default 'coach' check (source in ('coach', 'journey'))
);
create index if not exists client_tasks_client_idx on public.client_tasks (client_id, created_at desc);

alter table public.client_tasks enable row level security;
drop policy if exists "coach manages client tasks" on public.client_tasks;
create policy "coach manages client tasks" on public.client_tasks for all
  using (coach_id = auth.uid() and public.is_coach_of(client_id))
  with check (coach_id = auth.uid() and public.is_coach_of(client_id));
drop policy if exists "client reads own tasks" on public.client_tasks;
create policy "client reads own tasks" on public.client_tasks for select
  using (client_id = auth.uid());
drop policy if exists "client ticks own tasks" on public.client_tasks;
create policy "client ticks own tasks" on public.client_tasks for update
  using (client_id = auth.uid()) with check (client_id = auth.uid());

-- A client may only tick or untick: every other column stays as the coach wrote it.
create or replace function public.client_task_tick_only()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() = old.client_id and auth.uid() <> old.coach_id then
    if new.coach_id <> old.coach_id or new.client_id <> old.client_id or new.title <> old.title or new.note <> old.note
       or new.due_on is distinct from old.due_on or new.created_at <> old.created_at or new.source <> old.source then
      raise exception 'Clients can only tick their tasks';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists client_task_tick_only on public.client_tasks;
create trigger client_task_tick_only before update on public.client_tasks
  for each row execute function public.client_task_tick_only();

create table if not exists public.coach_task_templates (
  coach_id    uuid primary key references public.profiles (id) on delete cascade,
  templates   jsonb not null default '{"items": []}'::jsonb check (jsonb_typeof(templates) = 'object' and pg_column_size(templates) < 40000),
  updated_at  timestamptz not null default now()
);
alter table public.coach_task_templates enable row level security;
drop policy if exists "coach manages own task templates" on public.coach_task_templates;
create policy "coach manages own task templates" on public.coach_task_templates for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

-- ───────────── Client journeys ─────────────
create table if not exists public.coach_journeys (
  id          uuid primary key default gen_random_uuid(),
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  is_on       boolean not null default false,
  auto_new    boolean not null default false,
  steps       jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 30 and pg_column_size(steps) < 60000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists coach_journeys_coach_idx on public.coach_journeys (coach_id);
alter table public.coach_journeys enable row level security;
drop policy if exists "coach manages own journeys" on public.coach_journeys;
create policy "coach manages own journeys" on public.coach_journeys for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

create table if not exists public.journey_runs (
  journey_id  uuid not null references public.coach_journeys (id) on delete cascade,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  started_on  date not null,
  sent        text[] not null default '{}',
  primary key (journey_id, client_id)
);
alter table public.journey_runs enable row level security;
drop policy if exists "coach manages journey runs" on public.journey_runs;
create policy "coach manages journey runs" on public.journey_runs for all
  using (coach_id = auth.uid() and public.is_coach_of(client_id))
  with check (coach_id = auth.uid() and public.is_coach_of(client_id)
              and exists (select 1 from public.coach_journeys j where j.id = journey_id and j.coach_id = auth.uid()));

-- Sends every journey step that is due. Runs hourly; safe to run as often as you like, each step goes once.
-- Steps go out from 8 am in the coach's time zone (from their automatic-message settings, else London).
create or replace function public.run_journeys(p_now timestamptz default now())
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  j        public.coach_journeys;
  r        public.journey_runs;
  s        jsonb;
  tz       text;
  local_ts timestamp;
  today    date;
  day_no   int;
  coach    text;
  fname    text;
  body     text;
  n_sent   int := 0;
begin
  for j in select * from public.coach_journeys where is_on loop
    select coalesce((select a.timezone from public.coach_automations a where a.coach_id = j.coach_id), 'Europe/London') into tz;
    begin
      local_ts := p_now at time zone tz;
    exception when others then
      local_ts := p_now at time zone 'Europe/London';
    end;
    today := local_ts::date;
    select split_part(full_name, ' ', 1) into coach from public.profiles where id = j.coach_id;

    -- Every new client: anyone who joined after the journey was made and isn't on it yet.
    if j.auto_new then
      insert into public.journey_runs (journey_id, client_id, coach_id, started_on)
      select j.id, cc.client_id, j.coach_id, (cc.started_at at time zone tz)::date
      from public.coach_clients cc
      where cc.coach_id = j.coach_id and cc.status = 'active' and cc.started_at >= j.created_at
      on conflict do nothing;
    end if;

    if extract(hour from local_ts) < 8 then continue; end if;

    for r in select * from public.journey_runs where journey_id = j.id loop
      if not exists (select 1 from public.coach_clients cc where cc.coach_id = j.coach_id and cc.client_id = r.client_id and cc.status = 'active') then continue; end if;
      day_no := (today - r.started_on) + 1;
      select split_part(full_name, ' ', 1) into fname from public.profiles where id = r.client_id;
      for s in select value from jsonb_array_elements(j.steps) order by (value->>'day')::int loop
        if (s->>'day')::int > day_no or (s->>'id') = any (r.sent) then continue; end if;
        body := replace(replace(coalesce(s->>'text', ''), '{first_name}', coalesce(fname, '')), '{coach}', coalesce(coach, ''));
        if length(trim(body)) = 0 then continue; end if;
        if s->>'kind' = 'task' then
          insert into public.client_tasks (coach_id, client_id, title, note, due_on, source)
          values (j.coach_id, r.client_id, left(body, 80), left(coalesce(s->>'note', ''), 400),
                  case when s->>'dueInDays' is null or s->>'dueInDays' = 'null' then null else today + (s->>'dueInDays')::int end, 'journey');
        else
          insert into public.messages (coach_id, client_id, sender_id, body) values (j.coach_id, r.client_id, j.coach_id, left(body, 1000));
        end if;
        update public.journey_runs set sent = array_append(sent, s->>'id') where journey_id = r.journey_id and client_id = r.client_id;
        r.sent := array_append(r.sent, s->>'id');
        n_sent := n_sent + 1;
      end loop;
    end loop;
  end loop;
  return n_sent;
end;
$$;
revoke execute on function public.run_journeys(timestamptz) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.run_journeys(timestamptz) from anon, authenticated';
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if not exists (select 1 from cron.job where jobname = 'apex-client-journeys') then
      execute $job$select cron.schedule('apex-client-journeys', '10 * * * *', 'select public.run_journeys()')$job$;
    end if;
  end if;
end $$;

-- ───────────── Custom measures ─────────────
create table if not exists public.client_measures (
  client_id   uuid primary key references public.profiles (id) on delete cascade,
  measures    jsonb not null default '{"items": []}'::jsonb check (jsonb_typeof(measures) = 'object' and pg_column_size(measures) < 10000),
  updated_at  timestamptz not null default now()
);
alter table public.client_measures enable row level security;
drop policy if exists "coach sets client measures" on public.client_measures;
create policy "coach sets client measures" on public.client_measures for all
  using (public.is_coach_of(client_id)) with check (public.is_coach_of(client_id));
drop policy if exists "client reads own measures" on public.client_measures;
create policy "client reads own measures" on public.client_measures for select
  using (client_id = auth.uid());

create table if not exists public.measure_entries (
  client_id   uuid not null references public.profiles (id) on delete cascade,
  measure_id  text not null check (length(measure_id) between 1 and 64),
  day         date not null,
  value       numeric(10, 2) not null check (value >= 0),
  primary key (client_id, measure_id, day)
);
alter table public.measure_entries enable row level security;
drop policy if exists "client logs own measures" on public.measure_entries;
create policy "client logs own measures" on public.measure_entries for all
  using (client_id = auth.uid()) with check (client_id = auth.uid());
drop policy if exists "coach reads client measures" on public.measure_entries;
create policy "coach reads client measures" on public.measure_entries for select
  using (public.is_coach_of(client_id));

-- ───────────── Session shelf ─────────────
create table if not exists public.coach_shelf (
  coach_id    uuid primary key references public.profiles (id) on delete cascade,
  sessions    jsonb not null default '{"items": []}'::jsonb check (jsonb_typeof(sessions) = 'object' and pg_column_size(sessions) < 400000),
  updated_at  timestamptz not null default now()
);
alter table public.coach_shelf enable row level security;
drop policy if exists "coach manages own shelf" on public.coach_shelf;
create policy "coach manages own shelf" on public.coach_shelf for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());
drop policy if exists "client reads coach shelf" on public.coach_shelf;
create policy "client reads coach shelf" on public.coach_shelf for select
  using (public.is_my_coach(coach_id));

-- ───────────── Scheduled team posts ─────────────
-- The coach may date a post up to 60 days ahead; it stays hidden from clients until then.
drop policy if exists "team reads posts" on public.team_posts;
create policy "team reads posts" on public.team_posts for select
  using (public.in_team(coach_id) and (created_at <= now() or coach_id = auth.uid()));
drop policy if exists "team member posts as self" on public.team_posts;
create policy "team member posts as self" on public.team_posts for insert
  with check (author_id = auth.uid() and public.in_team(coach_id)
              and (created_at <= now() + interval '1 minute' or (author_id = coach_id and created_at <= now() + interval '60 days')));

create or replace function public.team_feed(p_coach uuid, p_limit int default 50)
returns table (id uuid, kind text, title text, detail text, created_at timestamptz, author text, is_coach boolean, is_me boolean, fives int, i_fived boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.kind, p.title, p.detail, p.created_at,
    public.team_name(a.full_name), p.author_id = p.coach_id, p.author_id = auth.uid(),
    (select count(*)::int from public.team_high_fives f where f.post_id = p.id),
    exists (select 1 from public.team_high_fives f where f.post_id = p.id and f.user_id = auth.uid())
  from public.team_posts p
  join public.profiles a on a.id = p.author_id
  where p.coach_id = p_coach and public.in_team(p_coach) and (p.created_at <= now() or p_coach = auth.uid())
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- Live updates for the client's tasks.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'client_tasks') then
      alter publication supabase_realtime add table public.client_tasks;
    end if;
  end if;
end $$;
