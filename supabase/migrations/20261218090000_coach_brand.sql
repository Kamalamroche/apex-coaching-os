-- A trainer's own brand on the client app (stage 4): business name, logo and one accent colour from a fixed list.
-- A gym's brand is its owner's brand: it covers every trainer in the gym who has no brand switched on.
-- Logos sit in a public bucket (a logo is meant to be seen), one folder per trainer. Mirrors packages/core/src/brand.ts.
-- Needs public.is_my_coach() (20261103180000_bookings.sql) and the gym tables (20261115170000_gyms.sql). Safe to run more than once.

create table if not exists public.coach_brand (
  coach_id       uuid primary key references public.profiles (id) on delete cascade,
  business_name  text not null default '' check (length(btrim(business_name)) <= 40),
  accent         text not null default 'apex' check (accent in ('apex', 'royal', 'indigo', 'violet', 'green', 'bronze', 'slate')),
  logo_path      text check (logo_path is null or (split_part(logo_path, '/', 1) = coach_id::text and logo_path ~ '/logo-[0-9]+\.png$')),
  shown          boolean not null default false,
  updated_at     timestamptz not null default now()
);

alter table public.coach_brand enable row level security;
drop policy if exists "coach manages own brand" on public.coach_brand;
create policy "coach manages own brand" on public.coach_brand for all
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach'));

-- The trainer's own brand and their gym owner's brand, for the trainer, their clients, or a trainer in the same gym.
create or replace function public.brand_for_coach(p_coach uuid)
returns table (business_name text, accent text, logo_path text, shown boolean, from_gym boolean)
language sql stable security definer set search_path = ''
as $$
  with allowed as (
    select p_coach = auth.uid()
      or public.is_my_coach(p_coach)
      or exists (select 1 from public.gym_members a join public.gym_members b on a.gym_id = b.gym_id where a.coach_id = auth.uid() and b.coach_id = p_coach) as ok
  ), owner as (
    select g.owner_id from public.gym_members gm join public.gyms g on g.id = gm.gym_id where gm.coach_id = p_coach and g.owner_id <> p_coach
  )
  select b.business_name, b.accent, b.logo_path, b.shown, false from public.coach_brand b, allowed where allowed.ok and b.coach_id = p_coach
  union all
  select b.business_name, b.accent, b.logo_path, b.shown, true from public.coach_brand b, allowed, owner where allowed.ok and b.coach_id = owner.owner_id;
$$;
revoke execute on function public.brand_for_coach(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke execute on function public.brand_for_coach(uuid) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function public.brand_for_coach(uuid) to authenticated'; end if;
end $$;

-- Public bucket for logos: 1 MB, PNG only (the app turns every logo into a PNG before upload).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-brand', 'coach-brand', true, 1048576, array['image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "coach uploads own logo" on storage.objects;
create policy "coach uploads own logo" on storage.objects for insert to authenticated
  with check (bucket_id = 'coach-brand' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "coach reads own logo" on storage.objects;
create policy "coach reads own logo" on storage.objects for select to authenticated
  using (bucket_id = 'coach-brand' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "coach deletes own logo" on storage.objects;
create policy "coach deletes own logo" on storage.objects for delete to authenticated
  using (bucket_id = 'coach-brand' and (storage.foldername(name))[1] = auth.uid()::text);
