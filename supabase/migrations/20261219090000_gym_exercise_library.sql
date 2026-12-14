-- A shared exercise library for gyms (stage 5). A trainer ticks "Share with my gym" on their own exercise
-- (exercises.visibility = 'team', from 20261215090000_exercise_library.sql). Every trainer in the same gym can then
-- read and use it, and so can those trainers' clients, so workouts built with it open for them. Only the owner can
-- change it: the existing "coach manages custom exercises" rule is untouched. Uploaded clips of shared exercises
-- can be watched by the same people. Needs the gym tables (20261115170000_gyms.sql) and exercise videos
-- (20261216090000_exercise_videos.sql). Safe to run more than once.

-- True when the signed-in person is in the same gym as p_owner, or is a current client of a trainer there.
create or replace function public.can_see_team_exercise(p_owner uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.gym_members o join public.gym_members m on m.gym_id = o.gym_id
    where o.coach_id = p_owner
      and (m.coach_id = auth.uid()
           or exists (select 1 from public.coach_clients cc where cc.client_id = auth.uid() and cc.coach_id = m.coach_id and cc.status <> 'ended'))
  );
$$;
revoke execute on function public.can_see_team_exercise(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke execute on function public.can_see_team_exercise(uuid) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function public.can_see_team_exercise(uuid) to authenticated'; end if;
end $$;

drop policy if exists "gym reads shared exercises" on public.exercises;
create policy "gym reads shared exercises" on public.exercises for select
  using (visibility = 'team' and owner_coach_id is not null and public.can_see_team_exercise(owner_coach_id));

drop policy if exists "gym watches shared exercise videos" on storage.objects;
create policy "gym watches shared exercise videos" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and exists (
    select 1 from public.exercises e
    where (e.video_path = objects.name or e.poster_path = objects.name) and e.visibility = 'team' and public.can_see_team_exercise(e.owner_coach_id)));
