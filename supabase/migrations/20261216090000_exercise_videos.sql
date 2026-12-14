-- Trainers' own exercise videos (stage 2). Each clip lives in the trainer's own folder of a private bucket.
-- The trainer and their current clients can watch it; nobody else can. Mirrors packages/core/src/exerciseVideo.ts.
-- Needs 20261215090000_exercise_library.sql and public.is_my_coach() from 20261103180000_bookings.sql. Safe to run more than once.

alter table public.exercises
  add column if not exists video_path    text,
  add column if not exists poster_path   text,
  add column if not exists video_seconds integer,
  add column if not exists video_bytes   bigint;

alter table public.exercises drop constraint if exists exercises_video_check;
alter table public.exercises add constraint exercises_video_check check (
  (video_path is null and poster_path is null and video_seconds is null and video_bytes is null)
  or (owner_coach_id is not null and source = 'upload'
      and split_part(video_path, '/', 1) = owner_coach_id::text
      and (poster_path is null or split_part(poster_path, '/', 1) = owner_coach_id::text)
      and video_seconds between 1 and 180 and video_bytes between 1 and 104857600));

-- 5 GB of video per trainer for now (plans will set their own later).
create or replace function public.guard_exercise_video_quota()
returns trigger
language plpgsql
set search_path = ''
as $$
declare used bigint;
begin
  if new.video_bytes is null or (tg_op = 'UPDATE' and new.video_bytes is not distinct from old.video_bytes) then
    return new;
  end if;
  select coalesce(sum(e.video_bytes), 0) into used from public.exercises e
    where e.owner_coach_id = new.owner_coach_id and e.id <> new.id;
  if used + new.video_bytes > 5368709120 then
    raise exception 'Video storage is full (5 GB). Delete or replace an older clip first.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_exercise_video_quota on public.exercises;
create trigger guard_exercise_video_quota before insert or update on public.exercises
  for each row execute function public.guard_exercise_video_quota();

-- Private bucket: 100 MB per clip, the formats phones film in, plus JPEG cover frames.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-videos', 'exercise-videos', false, 104857600, array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A folder name that isn't a uuid is never anyone's coach.
create or replace function public.is_my_coach_folder(p_folder text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case when p_folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.is_my_coach(p_folder::uuid) else false end;
$$;

drop policy if exists "coach uploads own exercise videos" on storage.objects;
create policy "coach uploads own exercise videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "coach reads own exercise videos" on storage.objects;
create policy "coach reads own exercise videos" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "coach deletes own exercise videos" on storage.objects;
create policy "coach deletes own exercise videos" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "client watches coach exercise videos" on storage.objects;
create policy "client watches coach exercise videos" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos' and public.is_my_coach_folder((storage.foldername(name))[1]));
