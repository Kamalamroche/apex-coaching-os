-- Row level security checks: a client, their coach and a rival coach each see only what they should.
-- Run by CI against plain Postgres after auth_stub.sql, the migrations and seed.sql.
\set ON_ERROR_STOP 1
grant usage on schema public to authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-0000000000c1'),('00000000-0000-0000-0000-0000000000c2'),('00000000-0000-0000-0000-00000000000d');
insert into profiles values ('00000000-0000-0000-0000-00000000000c','coach','Kamal'),('00000000-0000-0000-0000-0000000000c1','client','Priya'),('00000000-0000-0000-0000-0000000000c2','client','Other'),('00000000-0000-0000-0000-00000000000d','coach','Rival');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1'),('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000c2');
insert into programs (id, coach_id, client_id, name) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','Foundations');
insert into program_versions (id, program_id, version, published_at) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',1,now()),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',2,null);
insert into workouts (id, program_version_id, name, week, day_index) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Lower A',4,5),('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','Draft',4,5);
insert into check_ins (client_id, weight_kg) values ('00000000-0000-0000-0000-0000000000c1',62.3),('00000000-0000-0000-0000-0000000000c2',70);

create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false); $$;
set role authenticated;

-- client: sees own published program only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from programs) = 1, 'client sees own program';
  assert (select count(*) from program_versions) = 1, 'client must not see unpublished draft';
  assert (select count(*) from workouts) = 1, 'client sees only published workouts';
  assert (select count(*) from check_ins) = 1, 'client sees only own check-ins';
  assert (select count(*) from exercises) = 654, 'client reads shared library';
  assert (select count(*) from profiles) = 2, 'client sees self and own coach';
end $$;
insert into messages (coach_id, client_id, sender_id, body) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c1','Hip felt fine');
do $$ begin
  begin
    insert into messages (coach_id, client_id, sender_id, body) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000000c','spoofed');
    raise exception 'client could send as coach';
  exception when insufficient_privilege then null; end;
  begin
    insert into programs (coach_id, client_id, name) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000c1','self-made');
    raise exception 'client created a program';
  exception when insufficient_privilege then null; end;
end $$;

-- coach: sees own client including drafts, nothing of the rival's client
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from program_versions) = 2, 'coach sees drafts';
  assert (select count(*) from workouts) = 2, 'coach sees draft workouts';
  assert (select count(*) from check_ins) = 1, 'coach sees only own client check-ins';
  assert (select count(*) from messages) = 1, 'coach sees thread';
  assert (select count(*) from profiles where full_name = 'Other') = 0, 'coach cannot see rival client';
  begin
    insert into programs (coach_id, client_id, name) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c2','poach');
    raise exception 'coach wrote a program for a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;

-- rival coach: sees none of Kamal's data
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from programs) = 0, 'rival sees no programs';
  assert (select count(*) from messages) = 0, 'rival sees no messages';
  assert (select count(*) from check_ins) = 1, 'rival sees only own client';
end $$;
-- invites: a coach's link links exactly one client, once
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000c3'),('00000000-0000-0000-0000-0000000000c4');
insert into profiles values ('00000000-0000-0000-0000-0000000000c3','client','New'),('00000000-0000-0000-0000-0000000000c4','client','Late');
insert into invites (token, coach_id) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from invites) = 0, 'rival cannot see invites';
  begin
    perform public.accept_invite('40000000-0000-0000-0000-000000000001');
    raise exception 'a coach account accepted an invite';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
select public.accept_invite('40000000-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from coach_clients where client_id = auth.uid() and coach_id = '00000000-0000-0000-0000-00000000000c') = 1, 'invite links client to coach';
  assert (select count(*) from profiles where full_name = 'Kamal') = 1, 'client can now see their coach';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c4');
do $$ begin
  begin
    perform public.accept_invite('40000000-0000-0000-0000-000000000001');
    raise exception 'an invite was used twice';
  exception when no_data_found then null; end;
end $$;

-- imports: a coach writes imported history for their own client only, and an invite links the waiting import
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into sessions (id, client_id, started_at, finished_at, source) values ('50000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1', now() - interval '1 day', now() - interval '23 hours', 'import');
insert into logged_sets (session_id, exercise_id, set_index, load_kg, reps) values ('50000000-0000-0000-0000-000000000001', 1, 0, 60, 8);
insert into check_ins (client_id, weight_kg, source) values ('00000000-0000-0000-0000-0000000000c1', 62, 'import');
insert into invites (token, coach_id) values ('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c');
insert into imported_clients (coach_id, full_name, goal, mode, invite_token) values ('00000000-0000-0000-0000-00000000000c','Jo Import','Run 10k','hybrid','40000000-0000-0000-0000-000000000002');
do $$ begin
  begin
    insert into sessions (client_id, source) values ('00000000-0000-0000-0000-0000000000c1', 'app');
    raise exception 'coach logged a session as if the client did it';
  exception when insufficient_privilege then null; end;
  begin
    insert into sessions (client_id, source) values ('00000000-0000-0000-0000-0000000000c2', 'import');
    raise exception 'coach imported history for a client that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into check_ins (client_id, source) values ('00000000-0000-0000-0000-0000000000c2', 'import');
    raise exception 'coach imported a check-in for a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from imported_clients) = 0, 'rival cannot see imported clients';
  begin
    insert into imported_clients (coach_id, full_name) values ('00000000-0000-0000-0000-00000000000c','planted');
    raise exception 'rival added an import for another coach';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000c5');
insert into profiles values ('00000000-0000-0000-0000-0000000000c5','client','Jo');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c5');
select public.accept_invite('40000000-0000-0000-0000-000000000002');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select client_id from imported_clients where full_name = 'Jo Import') = '00000000-0000-0000-0000-0000000000c5', 'accepting links the import';
  assert (select mode::text || goal from coach_clients where client_id = '00000000-0000-0000-0000-0000000000c5') = 'hybridRun 10k', 'goal and mode carried across';
  insert into sessions (client_id, started_at, finished_at, source) values ('00000000-0000-0000-0000-0000000000c5', now(), now(), 'import');
end $$;

select 'RLS checks passed';

-- program builder: templates are private to their coach; per-set targets and circuits save on items
reset role;
grant all on public.program_templates to authenticated;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into program_templates (name, weeks, days) values ('Upper / lower', 8, '[]');
insert into workout_items (workout_id, position, group_label, exercise_id, sets, reps, set_plan, block_style)
  values ('30000000-0000-0000-0000-000000000001', 50, 'Z1', 1, 3, '8', '[{"reps":"8","kg":60},{"reps":"6","kg":70},{"reps":"4","kg":80}]', 'circuit');
do $$ begin
  assert (select count(*) from program_templates) = 1, 'coach sees own template';
  assert (select jsonb_array_length(set_plan) from workout_items where position = 50) = 3, 'per-set plan saved';
  begin
    insert into program_templates (coach_id, name) values ('00000000-0000-0000-0000-00000000000d', 'forged');
    raise exception 'coach wrote a template for another coach';
  exception when insufficient_privilege then null; end;
  begin
    update workout_items set block_style = 'chaos' where position = 50;
    raise exception 'unknown block style accepted';
  exception when check_violation then null; end;
  update workout_items set coach_note = 'each side, tempo 3-1-1' where position = 50;
  assert (select coach_note from workout_items where position = 50) = 'each side, tempo 3-1-1', 'exercise note saved';
  begin
    update workout_items set coach_note = repeat('x', 301) where position = 50;
    raise exception 'over-long exercise note accepted';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from program_templates) = 0, 'rival cannot see templates';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from program_templates) = 0, 'client cannot see templates';
end $$;
reset role;

-- cardio: the client logs their own, their coach reads, nobody else sees; tokens stay server-side
reset role;
grant all on public.activities, public.device_connections, public.device_tokens, public.recovery_days to authenticated;
insert into device_connections (client_id, provider, athlete_name) values ('00000000-0000-0000-0000-0000000000c1', 'strava', 'Priya S.');
insert into device_tokens (client_id, provider, access_token, refresh_token, expires_at) values ('00000000-0000-0000-0000-0000000000c1', 'strava', 'secret', 'secret', now());
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into activities (sport, name, started_at, distance_m, moving_seconds, source, external_id, detail)
  values ('run', 'Morning run', now(), 5012.3, 1500, 'strava', '123', '{"splits":[]}');
do $$ begin
  assert (select count(*) from activities) = 1, 'client sees own activity';
  assert (select client_id from activities) = '00000000-0000-0000-0000-0000000000c1', 'client_id defaults to the signed-in client';
  assert (select count(*) from device_connections) = 1, 'client sees own connection';
  assert (select count(*) from device_tokens) = 0, 'client cannot read tokens';
  begin
    insert into activities (sport, name, started_at, source, external_id) values ('run', 'Twice', now(), 'strava', '123');
    raise exception 'same Strava activity saved twice';
  exception when unique_violation then null; end;
  begin
    insert into activities (client_id, sport, name, started_at) values ('00000000-0000-0000-0000-0000000000c2', 'run', 'forged', now());
    raise exception 'client logged an activity for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into activities (sport, name, started_at) values ('parkour', 'x', now());
    raise exception 'unknown sport accepted';
  exception when check_violation then null; end;
  begin
    insert into device_connections (client_id, provider) values ('00000000-0000-0000-0000-0000000000c1', 'strava');
    raise exception 'client wrote a connection';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from activities) = 1, 'coach reads client activity';
  assert (select count(*) from device_connections) = 1, 'coach sees client connection';
  assert (select count(*) from device_tokens) = 0, 'coach cannot read tokens';
  update activities set name = 'edited by coach';
  assert (select name from activities) = 'Morning run', 'coach cannot edit client activity';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from activities) = 0, 'rival sees no activities';
  assert (select count(*) from device_connections) = 0, 'rival sees no connections';
end $$;
reset role;

-- recovery: same rules as cardio
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into recovery_days (day, source, sleep_minutes, hrv_ms, resting_hr) values (current_date, 'oura', 432, 61.5, 52);
insert into recovery_days (day, source, sleep_minutes, hrv_ms) values (current_date, 'oura', 440, 63)
  on conflict (client_id, day, source) do update set sleep_minutes = excluded.sleep_minutes, hrv_ms = excluded.hrv_ms;
do $$ begin
  assert (select count(*) from recovery_days) = 1, 'one row per morning per source';
  assert (select sleep_minutes from recovery_days) = 440, 'a re-sync updates the morning';
  begin
    insert into recovery_days (client_id, day, source) values ('00000000-0000-0000-0000-0000000000c2', current_date, 'manual');
    raise exception 'client wrote recovery for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into recovery_days (day, source, hrv_ms) values (current_date - 1, 'manual', 900);
    raise exception 'impossible HRV accepted';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from recovery_days) = 1, 'coach reads client recovery';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from recovery_days) = 0, 'rival sees no recovery';
end $$;
reset role;
insert into device_connections (client_id, provider) values ('00000000-0000-0000-0000-0000000000c1', 'whoop');
do $$ begin
  begin
    insert into device_connections (client_id, provider) values ('00000000-0000-0000-0000-0000000000c1', 'myspace');
    raise exception 'unknown provider accepted';
  exception when check_violation then null; end;
end $$;

-- check-ins, measurements and photos
reset role;
insert into check_ins (id, client_id, weight_kg, energy) values ('50000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1',62.0,4);
insert into body_measurements (client_id, waist_cm) values ('00000000-0000-0000-0000-0000000000c1',71),('00000000-0000-0000-0000-0000000000c2',80);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into check_ins (client_id, weight_kg, coach_reply) values ('00000000-0000-0000-0000-0000000000c1',61.8,'self-praise');
update check_ins set coach_reply = 'forged', energy = 5 where id = '50000000-0000-0000-0000-000000000001';
insert into progress_photos (client_id, pose, storage_path) values ('00000000-0000-0000-0000-0000000000c1','front','00000000-0000-0000-0000-0000000000c1/a/front.jpg');
insert into storage.objects (bucket_id, name) values ('progress-photos','00000000-0000-0000-0000-0000000000c1/a/front.jpg');
do $$ begin
  assert (select count(*) from check_ins where coach_reply is not null) = 0, 'client cannot write a coach reply';
  assert (select energy from check_ins where id = '50000000-0000-0000-0000-000000000001') = 5, 'client can edit own check-in';
  assert (select count(*) from body_measurements) = 1, 'client sees only own measurements';
  begin
    insert into progress_photos (client_id, pose, storage_path) values ('00000000-0000-0000-0000-0000000000c1','side','00000000-0000-0000-0000-0000000000c2/x.jpg');
    raise exception 'client registered a photo in someone else''s folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('progress-photos','00000000-0000-0000-0000-0000000000c2/x.jpg');
    raise exception 'client uploaded into someone else''s folder';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update check_ins set coach_reply = 'Great week', reviewed_at = now(), weight_kg = 99 where id = '50000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select coach_reply from check_ins where id = '50000000-0000-0000-0000-000000000001') = 'Great week', 'coach replies to a check-in';
  assert (select weight_kg from check_ins where id = '50000000-0000-0000-0000-000000000001') = 62.0, 'coach cannot change what the client reported';
  assert (select count(*) from body_measurements) = 1, 'coach sees own client measurements only';
  assert (select count(*) from progress_photos) = 1, 'coach sees client photos';
  assert (select count(*) from storage.objects) = 1, 'coach can open client photo files';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
update check_ins set coach_reply = 'poach' where id = '50000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from progress_photos) = 0, 'rival sees no photos';
  assert (select count(*) from storage.objects) = 0, 'rival opens no photo files';
end $$;
reset role;
do $$ begin
  assert (select coach_reply from check_ins where id = '50000000-0000-0000-0000-000000000001') = 'Great week', 'rival cannot reply';
end $$;


-- habits, nutrition and the questionnaire
reset role;
insert into client_habits (id, client_id, title) values ('60000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c2','Rival client habit');
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into client_habits (id, client_id, kind, title) values ('60000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','water','Drink 2.5 L of water');
insert into nutrition_targets (client_id, kcal, protein_g, carbs_g, fat_g) values ('00000000-0000-0000-0000-0000000000c1',1900,120,210,60);
do $$ begin
  assert (select count(*) from client_habits) = 1, 'coach sees own client habits only';
  begin
    insert into client_habits (client_id, title) values ('00000000-0000-0000-0000-0000000000c2','poach');
    raise exception 'coach set a habit for a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into habit_ticks (habit_id, client_id, day) values ('60000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1','2026-11-02');
insert into food_entries (client_id, day, meal, name, kcal, protein_g) values ('00000000-0000-0000-0000-0000000000c1','2026-11-02','lunch','Chicken and rice',600,45);
insert into intake_forms (client_id, answers, health_flags) values ('00000000-0000-0000-0000-0000000000c1','{"goal":"Lose 5 kg"}',1);
do $$ begin
  assert (select count(*) from client_habits) = 1, 'client reads own habits';
  assert (select kcal from nutrition_targets) = 1900, 'client reads own targets';
  begin
    insert into habit_ticks (habit_id, client_id, day) values ('60000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','2026-11-02');
    raise exception 'client ticked someone else''s habit';
  exception when insufficient_privilege then null; end;
  begin
    insert into client_habits (client_id, title) values ('00000000-0000-0000-0000-0000000000c1','self-made');
    raise exception 'client created a habit';
  exception when insufficient_privilege then null; end;
  begin
    insert into nutrition_targets (client_id, kcal, protein_g, carbs_g, fat_g) values ('00000000-0000-0000-0000-0000000000c1',5000,1,1,1);
    raise exception 'client set own targets';
  exception when insufficient_privilege or unique_violation then null; end;
end $$;
update nutrition_targets set kcal = 5000;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from habit_ticks) = 1, 'coach sees client ticks';
  assert (select count(*) from food_entries) = 1, 'coach sees client food log';
  assert (select health_flags from intake_forms) = 1, 'coach reads the questionnaire';
  assert (select kcal from nutrition_targets) = 1900, 'client cannot change targets';
end $$;

-- rest-day targets: the coach sets them, bad numbers are refused
update nutrition_targets set rest_day = '{"kcal":1600,"protein_g":120,"carbs_g":145,"fat_g":60}';
do $$ begin
  assert (select (rest_day->>'carbs_g')::int from nutrition_targets) = 145, 'coach sets rest-day targets';
  begin
    update nutrition_targets set rest_day = '{"kcal":99999,"protein_g":1,"carbs_g":1,"fat_g":1}';
    raise exception 'bad rest day accepted';
  exception when check_violation then null;
  end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from habit_ticks) = 0, 'rival sees no ticks';
  assert (select count(*) from food_entries) = 0, 'rival sees no food log';
  assert (select count(*) from intake_forms) = 0, 'rival sees no questionnaire';
  assert (select count(*) from nutrition_targets) = 0, 'rival sees no targets';
end $$;
reset role;

-- water tracker
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into water_entries (client_id, day, ml) values ('00000000-0000-0000-0000-0000000000c1','2026-11-02',250);
do $$ begin
  assert (select count(*) from water_entries) = 1, 'client logs own water';
  begin
    insert into water_entries (client_id, day, ml) values ('00000000-0000-0000-0000-0000000000c2','2026-11-02',250);
    raise exception 'client logged water for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into water_entries (client_id, day, ml) values ('00000000-0000-0000-0000-0000000000c1','2026-11-02',0);
    raise exception 'logged an empty drink';
  exception when check_violation then null; end;
  insert into water_entries (client_id, day, ml, drink) values ('00000000-0000-0000-0000-0000000000c1','2026-11-02',200,'coffee');
  assert (select drink from water_entries where ml = 250 limit 1) = 'water', 'old drinks default to water';
  delete from water_entries where drink = 'coffee';
  begin
    insert into water_entries (client_id, day, ml, drink) values ('00000000-0000-0000-0000-0000000000c1','2026-11-02',200,'beer');
    raise exception 'logged an unknown drink';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select sum(ml) from water_entries) = 250, 'coach sees client water';
end $$;
delete from water_entries;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from water_entries) = 1, 'coach cannot delete client water';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from water_entries) = 0, 'rival sees no water';
end $$;
reset role;

-- meal plans: the coach writes their own client's plan, the client only reads it, nobody else sees it
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into meal_plans (client_id, plan) values ('00000000-0000-0000-0000-0000000000c1','{"days":[{"id":"d1","name":"Training day","meals":{"breakfast":[],"lunch":[],"dinner":[],"snack":[]}}],"note":"Eat well"}');
do $$ begin
  assert (select plan->>'note' from meal_plans) = 'Eat well', 'coach writes client plan';
  begin
    insert into meal_plans (client_id, plan) values ('00000000-0000-0000-0000-0000000000c2','{"days":[],"note":""}');
    raise exception 'coach wrote a plan for a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
update meal_plans set plan = '{"days":[],"note":"hacked"}';
do $$ begin
  assert (select plan->>'note' from meal_plans) = 'Eat well', 'client cannot change the plan';
  begin
    insert into meal_plans (client_id, plan) values ('00000000-0000-0000-0000-0000000000c1','{"days":[],"note":""}');
    raise exception 'client wrote own plan';
  exception when insufficient_privilege or unique_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from meal_plans) = 0, 'rival sees no meal plan';
end $$;
reset role;

-- supplements: the coach writes their own client's plan, the client only reads it and ticks their own, nobody else sees either
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into supplement_plans (client_id, plan) values ('00000000-0000-0000-0000-0000000000c1','{"items":[{"id":"s1","name":"Creatine","dose":"5 g","when":"breakfast"}]}');
do $$ begin
  assert (select plan->'items'->0->>'name' from supplement_plans) = 'Creatine', 'coach writes client supplements';
  begin
    insert into supplement_plans (client_id, plan) values ('00000000-0000-0000-0000-0000000000c2','{"items":[]}');
    raise exception 'coach wrote supplements for a client that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into supplement_ticks (client_id, supplement_id, day) values ('00000000-0000-0000-0000-0000000000c1','s1', current_date);
    raise exception 'coach ticked for the client';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
update supplement_plans set plan = '{"items":[]}';
insert into supplement_ticks (client_id, supplement_id, day) values ('00000000-0000-0000-0000-0000000000c1','s1', current_date);
do $$ begin
  assert jsonb_array_length((select plan->'items' from supplement_plans)) = 1, 'client cannot change the supplement plan';
  assert (select count(*) from supplement_ticks) = 1, 'client ticks own supplement';
  begin
    insert into supplement_ticks (client_id, supplement_id, day) values ('00000000-0000-0000-0000-0000000000c2','s1', current_date);
    raise exception 'client ticked for someone else';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from supplement_ticks) = 1, 'coach sees client supplement ticks';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from supplement_plans) = 0, 'rival sees no supplement plan';
  assert (select count(*) from supplement_ticks) = 0, 'rival sees no supplement ticks';
end $$;
reset role;

-- meal notes: the coach comments on their own client's meals, the client only reads them, nobody else sees them
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into meal_notes (id, client_id, day, meal, body) values ('00000000-0000-0000-0000-00000000a001','00000000-0000-0000-0000-0000000000c1', current_date, 'lunch', 'Good protein here');
do $$ begin
  assert (select count(*) from meal_notes) = 1, 'coach comments on a client meal';
  begin
    insert into meal_notes (id, client_id, day, meal, body) values ('00000000-0000-0000-0000-00000000a002','00000000-0000-0000-0000-0000000000c2', current_date, 'lunch', 'x');
    raise exception 'coach commented on a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
update meal_notes set body = 'hacked';
delete from meal_notes;
do $$ begin
  assert (select body from meal_notes) = 'Good protein here', 'client cannot change or delete coach notes';
  begin
    insert into meal_notes (id, client_id, day, meal, body) values ('00000000-0000-0000-0000-00000000a003','00000000-0000-0000-0000-0000000000c1', current_date, 'lunch', 'self');
    raise exception 'client wrote a coach note';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from meal_notes) = 0, 'rival sees no meal notes';
end $$;
reset role;

-- automatic messages
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
set role authenticated;
insert into coach_automations (coach_id, welcome_on, welcome_body, missed_on, missed_body, checkin_on, checkin_body, send_hour, timezone)
values ('00000000-0000-0000-0000-00000000000c', true, 'Welcome {first_name}! {coach}', true, 'Hi {first_name}, {days} days since your last session', true, 'Check-in today, {first_name}', 9, 'Europe/London');
do $$ begin
  begin
    insert into coach_automations (coach_id) values ('00000000-0000-0000-0000-00000000000d');
    raise exception 'coach wrote another coach''s automations';
  exception when insufficient_privilege then null; end;
  begin
    perform public.run_automations();
    raise exception 'a signed-in user ran the automations';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Priya joined today with no coach message yet, check-in day Monday, no workouts. Monday 2026-11-09 10:00 London.
delete from messages where coach_id = '00000000-0000-0000-0000-00000000000c' and sender_id = '00000000-0000-0000-0000-00000000000c';
update coach_clients set started_at = '2026-11-08 09:00+00', check_in_day = 0 where client_id = '00000000-0000-0000-0000-0000000000c1';
delete from check_ins where client_id = '00000000-0000-0000-0000-0000000000c1';
delete from sessions where client_id = '00000000-0000-0000-0000-0000000000c1';
-- Other clients of this coach get their own reminders; these checks count Priya's sends only.
create function pg_temp.priya_sends() returns bigint language sql as $$ select count(*) from automation_sends where client_id = '00000000-0000-0000-0000-0000000000c1' $$;
do $$ begin
  perform public.run_automations('2026-11-09 10:00+00');
  assert pg_temp.priya_sends() = 2, format('welcome and check-in reminder go, got %s', pg_temp.priya_sends());
  assert (select count(*) from messages where body = 'Welcome Priya! Kamal') = 1, 'welcome filled in';
  assert (select count(*) from messages where body = 'Check-in today, Priya') = 1, 'reminder filled in';
  perform public.run_automations('2026-11-09 11:00+00');
  assert pg_temp.priya_sends() = 2, 'nothing goes twice';
  -- Six days later, still no workout: the missed nudge goes once, and not the welcome again.
  perform public.run_automations('2026-11-14 10:00+00');
  assert pg_temp.priya_sends() = 3, 'missed nudge goes';
  assert (select count(*) from messages where body like 'Hi Priya, 6 days since%') = 1, 'missed nudge counts days';
  perform public.run_automations('2026-11-15 10:00+00');
  assert pg_temp.priya_sends() = 3, 'one nudge per gap';
  -- Next Monday before the send hour: the reminder waits.
  perform public.run_automations('2026-11-16 07:00+00');
  assert pg_temp.priya_sends() = 3, 'reminder waits for the send hour';
  perform public.run_automations('2026-11-16 09:30+00');
  assert pg_temp.priya_sends() = 4, 'next week''s reminder goes at the send hour';
  assert (select count(*) from messages where client_id = '00000000-0000-0000-0000-0000000000c2' and sender_id = '00000000-0000-0000-0000-00000000000d') = 0, 'rival client untouched';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from automation_sends) = 0, 'client cannot see the send log';
  assert (select count(*) from coach_automations) = 0, 'client cannot read coach settings';
end $$;
reset role;
-- Low-protein nudge: three logged days under 80% of the 120 g target sends once; a good day or a recent send stops it.
update coach_automations set protein_on = true, protein_body = 'Protein low, {first_name}' where coach_id = '00000000-0000-0000-0000-00000000000c';
delete from food_entries where client_id = '00000000-0000-0000-0000-0000000000c1';
insert into food_entries (client_id, day, meal, name, kcal, protein_g) values
  ('00000000-0000-0000-0000-0000000000c1','2026-11-20','lunch','Pasta',600,40),
  ('00000000-0000-0000-0000-0000000000c1','2026-11-21','lunch','Pasta',600,40),
  ('00000000-0000-0000-0000-0000000000c1','2026-11-22','lunch','Steak',600,110);
create function pg_temp.protein_sends() returns bigint language sql as $$ select count(*) from automation_sends where client_id = '00000000-0000-0000-0000-0000000000c1' and kind = 'protein' $$;
do $$ begin
  perform public.run_automations('2026-11-23 10:00+00');
  assert pg_temp.protein_sends() = 0, 'a good protein day stops the nudge';
  update food_entries set protein_g = 50 where day = '2026-11-22';
  perform public.run_automations('2026-11-23 07:00+00');
  assert pg_temp.protein_sends() = 0, 'protein nudge waits for the send hour';
  perform public.run_automations('2026-11-23 10:00+00');
  assert pg_temp.protein_sends() = 1, 'three low days send the protein nudge';
  assert (select count(*) from messages where body = 'Protein low, Priya') = 1, 'protein nudge filled in';
  insert into food_entries (client_id, day, meal, name, kcal, protein_g) values ('00000000-0000-0000-0000-0000000000c1','2026-11-23','lunch','Pasta',600,40);
  perform public.run_automations('2026-11-24 10:00+00');
  assert pg_temp.protein_sends() = 1, 'protein nudge at most once a week';
  delete from food_entries where client_id = '00000000-0000-0000-0000-0000000000c1' and day >= '2026-11-20';
end $$;

-- video form checks
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into form_checks (id, client_id, exercise_id, exercise_name, note, storage_path, coach_reply)
values ('70000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1',1,'Trap Bar Deadlift','Back flat?','00000000-0000-0000-0000-0000000000c1/a.mp4','self-praise');
insert into storage.objects (bucket_id, name) values ('form-videos','00000000-0000-0000-0000-0000000000c1/a.mp4');
do $$ begin
  assert (select coach_reply from form_checks) is null, 'client cannot write a coach reply';
  begin
    insert into form_checks (client_id, exercise_name, storage_path) values ('00000000-0000-0000-0000-0000000000c1','x','00000000-0000-0000-0000-0000000000c2/x.mp4');
    raise exception 'client registered a video in someone else''s folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('form-videos','00000000-0000-0000-0000-0000000000c2/x.mp4');
    raise exception 'client uploaded into someone else''s folder';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update form_checks set coach_reply = 'Flat back, nice. Push the floor away.', reviewed_at = now(), note = 'changed';
do $$ begin
  assert (select coach_reply from form_checks) like 'Flat back%', 'coach replies';
  assert (select note from form_checks) = 'Back flat?', 'coach cannot change what the client sent';
  assert (select count(*) from storage.objects where bucket_id = 'form-videos') = 1, 'coach can watch the video';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
update form_checks set coach_reply = 'poach';
do $$ begin
  assert (select count(*) from form_checks) = 0, 'rival sees no form checks';
  assert (select count(*) from storage.objects where bucket_id = 'form-videos') = 0, 'rival cannot watch the video';
end $$;
reset role;
do $$ begin
  assert (select coach_reply from form_checks) like 'Flat back%', 'rival cannot reply';
end $$;

-- goals
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into client_goals (id, client_id, kind, title, exercise_id, target, start_value) values ('80000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','lift','Trap bar 80 kg',1,80,60);
do $$ begin
  begin
    insert into client_goals (client_id, kind, target) values ('00000000-0000-0000-0000-0000000000c2','bodyweight',60);
    raise exception 'coach set a goal for a client that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into client_goals (client_id, kind, target, title) values ('00000000-0000-0000-0000-0000000000c1','custom',10,' ');
    raise exception 'custom goal saved without a name';
  exception when check_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into client_goals (client_id, kind, title, target, unit, start_value, current_value) values ('00000000-0000-0000-0000-0000000000c1','custom','Strict pull-ups',5,'reps',0,2);
update client_goals set current_value = 3 where kind = 'custom';
do $$ begin
  assert (select count(*) from client_goals) = 2, 'client sees own goals, coach-set and own';
  begin
    insert into client_goals (client_id, kind, target) values ('00000000-0000-0000-0000-0000000000c2','bodyweight',60);
    raise exception 'client set a goal for someone else';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select current_value from client_goals where kind = 'custom') = 3, 'coach sees the client''s update';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
delete from client_goals;
do $$ begin
  assert (select count(*) from client_goals) = 0, 'rival sees no goals';
end $$;
reset role;
do $$ begin
  assert (select count(*) from client_goals) = 2, 'rival cannot delete goals';
end $$;

-- booking calendar
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into coach_booking_settings (coach_id, windows) values ('00000000-0000-0000-0000-00000000000c','[{"weekday":0,"start_min":540,"end_min":600}]');
insert into bookings (coach_id, client_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', now() + interval '2 days', now() + interval '2 days 30 minutes');
do $$ begin
  begin
    insert into bookings (coach_id, client_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c2', now() + interval '3 days', now() + interval '3 days 30 minutes');
    raise exception 'coach booked a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into bookings (id, coach_id, client_id, starts_at, ends_at, kind, note)
values ('90000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '5 days', date_trunc('hour', now()) + interval '5 days 30 minutes', 'session', 'Leg day together');
do $$ begin
  assert (select count(*) from coach_booking_settings) = 1, 'client reads coach hours';
  assert (select count(*) from bookings) = 2, 'client sees own bookings';
  assert (select count(*) from public.booking_busy('00000000-0000-0000-0000-00000000000c', now(), now() + interval '14 days')) = 2, 'client sees taken slots';
  begin
    insert into bookings (coach_id, client_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '5 days', date_trunc('hour', now()) + interval '5 days 30 minutes');
    raise exception 'double booking accepted';
  exception when unique_violation then null; end;
  begin
    insert into bookings (coach_id, client_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000c1', now() + interval '1 day', now() + interval '1 day 30 minutes');
    raise exception 'client booked a coach that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into bookings (coach_id, client_id, starts_at, ends_at) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', now() - interval '1 day', now() - interval '23 hours');
    raise exception 'client booked in the past';
  exception when insufficient_privilege then null; end;
  begin
    insert into coach_booking_settings (coach_id) values ('00000000-0000-0000-0000-0000000000c1');
    raise exception 'client set booking hours';
  exception when insufficient_privilege then null; end;
end $$;
update bookings set status = 'cancelled', starts_at = starts_at - interval '1 day', note = 'moved' where kind = 'session';
do $$ begin
  assert (select status from bookings where kind = 'session') = 'cancelled', 'client cancels';
  assert (select note from bookings where kind = 'session') = 'Leg day together', 'client can only cancel, not change';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from bookings) = 0, 'rival sees no bookings';
  assert (select count(*) from coach_booking_settings) = 0, 'rival sees no hours';
  assert (select count(*) from public.booking_busy('00000000-0000-0000-0000-00000000000c', now(), now() + interval '14 days')) = 0, 'rival sees no taken slots';
end $$;
reset role;

-- 1:1 sessions: policy, late cancels, packs, register, booking reminders
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update coach_booking_settings set cancel_hours = 24 where coach_id = '00000000-0000-0000-0000-00000000000c';
insert into session_packs (id, coach_id, client_id, sessions, price_pence, paid_via, expires_at)
values ('b1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', 10, 40000, 'bank', now() + interval '90 days');
do $$ begin
  begin
    insert into session_packs (coach_id, client_id, sessions) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c2', 5);
    raise exception 'coach gave a pack to someone else''s client';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into bookings (id, coach_id, client_id, starts_at, ends_at, kind) values
  ('91000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '10 hours', date_trunc('hour', now()) + interval '11 hours', 'session'),
  ('91000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '4 days', date_trunc('hour', now()) + interval '4 days 1 hour', 'session'),
  ('91000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '6 days', date_trunc('hour', now()) + interval '6 days 1 hour', 'session');
update bookings set status = 'cancelled', waived = true, attendance = 'attended' where id in ('91000000-0000-0000-0000-000000000001','91000000-0000-0000-0000-000000000002');
do $$ begin
  assert (select late and cancelled_by = 'client' and not waived and attendance is null from bookings where id = '91000000-0000-0000-0000-000000000001'), 'cancel inside 24 h is late, and the client cannot waive it';
  assert (select not late and cancelled_at is not null from bookings where id = '91000000-0000-0000-0000-000000000002'), 'cancel 4 days ahead is free';
  assert (select count(*) from session_packs) = 1, 'client sees own pack';
  begin
    insert into bookings (coach_id, client_id, starts_at, ends_at, kind, waived) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', now() + interval '8 days', now() + interval '8 days 1 hour', 'session', true);
    raise exception 'client booked with a waiver';
  exception when insufficient_privilege then null; end;
  begin
    insert into session_packs (coach_id, client_id, sessions) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', 50);
    raise exception 'client gave themselves sessions';
  exception when insufficient_privilege then null; end;
  update session_packs set sessions = 99;
  assert (select sessions from session_packs) = 10, 'client cannot change a pack';
end $$;

insert into bookings (id, coach_id, client_id, starts_at, ends_at, kind) values
  ('91000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '7 days', date_trunc('hour', now()) + interval '7 days 1 hour', 'session'),
  ('91000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1', date_trunc('hour', now()) + interval '5 hours', date_trunc('hour', now()) + interval '6 hours', 'session');
select public.move_booking('91000000-0000-0000-0000-000000000006', date_trunc('hour', now()) + interval '8 days');
do $$ begin
  assert (select starts_at = date_trunc('hour', now()) + interval '8 days' and ends_at - starts_at = interval '1 hour' from bookings where id = '91000000-0000-0000-0000-000000000006'), 'client moves a session a week ahead';
  begin
    perform public.move_booking('91000000-0000-0000-0000-000000000007', date_trunc('hour', now()) + interval '9 days');
    raise exception 'client moved inside the cancel window';
  exception when insufficient_privilege then null; end;
  begin
    perform public.move_booking('91000000-0000-0000-0000-000000000006', date_trunc('hour', now()) + interval '6 days');
    raise exception 'moved onto a taken slot';
  exception when unique_violation then null; end;
  update bookings set starts_at = now() + interval '20 days' where id = '91000000-0000-0000-0000-000000000006';
  assert (select starts_at = date_trunc('hour', now()) + interval '8 days' from bookings where id = '91000000-0000-0000-0000-000000000006'), 'plain updates still cannot move';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
update bookings set waived = true where id = '91000000-0000-0000-0000-000000000001';
select public.move_booking('91000000-0000-0000-0000-000000000007', date_trunc('hour', now()) + interval '9 days');
do $$ begin
  assert (select starts_at = date_trunc('hour', now()) + interval '9 days' from bookings where id = '91000000-0000-0000-0000-000000000007'), 'coach moves any time';
end $$;
update bookings set status = 'cancelled' where id = '91000000-0000-0000-0000-000000000003';
update bookings set attendance = 'no_show' where kind = 'session' and status = 'booked' and starts_at < now();
do $$ begin
  assert (select waived from bookings where id = '91000000-0000-0000-0000-000000000001'), 'coach waives a late cancel';
  assert (select cancelled_by = 'coach' and not late from bookings where id = '91000000-0000-0000-0000-000000000003'), 'coach cancel is never late';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from session_packs) = 0, 'rival sees no packs';
end $$;
reset role;


-- challenges
reset role;
update profiles set full_name = 'Priya Sharma' where id = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into challenges (id, coach_id, title, metric, unit, starts_on, ends_on) values
  ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','Step it up','logged','steps', current_date - 2, current_date + 10),
  ('a0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c','Most sessions','sessions','sessions', current_date - 2, current_date + 10);

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into challenge_members (challenge_id, client_id) values ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1'),('a0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1');
insert into challenge_logs (challenge_id, client_id, day, value) values ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1', current_date, 8000),('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1', current_date - 1, 9500);
insert into sessions (client_id, started_at, finished_at) values ('00000000-0000-0000-0000-0000000000c1', now() - interval '1 hour', now());
do $$ begin
  assert (select count(*) from challenges) = 2, 'client sees coach challenges';
  assert (select total from public.challenge_board('a0000000-0000-0000-0000-000000000001')) = 17500, 'logged numbers add up';
  assert (select name from public.challenge_board('a0000000-0000-0000-0000-000000000001')) = 'Priya S.', 'first name and initial only';
  assert (select is_me from public.challenge_board('a0000000-0000-0000-0000-000000000001')), 'client sees which line is theirs';
  assert (select total from public.challenge_board('a0000000-0000-0000-0000-000000000002')) >= 1, 'finished sessions count';
  begin
    insert into challenge_logs (challenge_id, client_id, day, value) values ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1', current_date + 30, 5);
    raise exception 'logged a day outside the challenge';
  exception when insufficient_privilege then null; end;
  begin
    insert into challenge_logs (challenge_id, client_id, day, value) values ('a0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000c1', current_date, 5);
    raise exception 'logged by hand on a session challenge';
  exception when insufficient_privilege then null; end;
  begin
    insert into challenges (coach_id, title, metric, unit, starts_on, ends_on) values ('00000000-0000-0000-0000-0000000000c1','Mine','logged','km', current_date, current_date);
    raise exception 'client created a challenge';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from challenge_members) = 2, 'coach sees who joined';
  assert (select count(*) from public.challenge_board('a0000000-0000-0000-0000-000000000001')) = 1, 'coach sees the board';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select count(*) from challenges) = 0, 'another coach''s client sees no challenges';
  assert (select count(*) from public.challenge_board('a0000000-0000-0000-0000-000000000001')) = 0, 'and no board';
  begin
    insert into challenge_members (challenge_id, client_id) values ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c2');
    raise exception 'joined another coach''s challenge';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- resource library, private notes and tags
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into coach_resources (coach_id, title, body) values ('00000000-0000-0000-0000-00000000000c','Protein made simple','A palm of protein at each meal.');
insert into coach_resources (coach_id, client_id, title, url) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','Your knee plan','https://example.com/knee.pdf');
insert into coach_client_notes (coach_id, client_id, body) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','Old knee injury');
insert into coach_client_tags (coach_id, client_id, tags) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','{VIP,Injury}');
do $$ begin
  begin
    insert into coach_resources (coach_id, title, url) values ('00000000-0000-0000-0000-00000000000c','Bad','javascript:alert(1)');
    raise exception 'script link accepted';
  exception when check_violation then null; end;
  begin
    insert into coach_client_notes (coach_id, client_id, body) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c2','Poach');
    raise exception 'coach noted a client that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into coach_resources (coach_id, client_id, title, body) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c2','x','y');
    raise exception 'coach shared with a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from coach_resources) = 2, 'client sees shared and own resources';
  assert (select count(*) from coach_client_notes) = 0, 'client never sees coach notes';
  assert (select count(*) from coach_client_tags) = 0, 'client never sees coach tags';
  begin
    insert into coach_resources (coach_id, title, body) values ('00000000-0000-0000-0000-00000000000c','Mine','x');
    raise exception 'client added a resource';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from coach_resources) = 0, 'rival sees no resources';
  assert (select count(*) from coach_client_notes) = 0, 'rival sees no notes';
end $$;
reset role;
-- Another coach's client sees neither the shared nor the personal resource.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select count(*) from coach_resources) = 0, 'other client sees no resources';
end $$;
reset role;

-- coach recipes: the coach writes them, their clients read them, nobody else sees them
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into coach_recipes (id, coach_id, recipe) values ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','{"name":"Coach wrap","meal":"lunch","minutes":10,"tags":[],"ingredients":[{"foodId":1,"factor":1}],"steps":["Fill it."]}');
do $$ begin
  begin
    insert into coach_recipes (coach_id, recipe) values ('00000000-0000-0000-0000-00000000000d','{"name":"Fake"}');
    raise exception 'coach wrote a recipe as someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into coach_recipes (coach_id, recipe) values ('00000000-0000-0000-0000-00000000000c','[1]');
    raise exception 'recipe that is not an object accepted';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from coach_recipes) = 1, 'client reads their coach''s recipes';
  update coach_recipes set recipe = '{"name":"Hacked"}';
  assert (select recipe->>'name' from coach_recipes) = 'Coach wrap', 'client cannot change a recipe';
  begin
    insert into coach_recipes (coach_id, recipe) values ('00000000-0000-0000-0000-00000000000c','{"name":"Mine"}');
    raise exception 'client added a recipe';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from coach_recipes) = 0, 'rival coach sees no recipes';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select count(*) from coach_recipes) = 0, 'another coach''s client sees no recipes';
end $$;
reset role;

-- coach foods: the coach adds them, their clients read them, nobody else sees them; eating window on targets
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into coach_foods (id, coach_id, food) values ('b1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','{"name":"Protein balls","kcal":150,"protein":8,"carbs":14,"fat":6}');
do $$ begin
  begin
    insert into coach_foods (coach_id, food) values ('00000000-0000-0000-0000-00000000000d','{"name":"Fake"}');
    raise exception 'coach wrote a food as someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into coach_foods (coach_id, food) values ('00000000-0000-0000-0000-00000000000c','[1]');
    raise exception 'food that is not an object accepted';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from coach_foods) = 1, 'client reads their coach''s foods';
  update coach_foods set food = '{"name":"Hacked"}';
  assert (select food->>'name' from coach_foods) = 'Protein balls', 'client cannot change a coach food';
  begin
    insert into coach_foods (coach_id, food) values ('00000000-0000-0000-0000-00000000000c','{"name":"Mine"}');
    raise exception 'client added a coach food';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from coach_foods) = 0, 'rival coach sees no foods';
end $$;
reset role;
do $$ begin
  begin
    insert into nutrition_targets (client_id, kcal, protein_g, carbs_g, fat_g, eating_window) values ('00000000-0000-0000-0000-0000000000c2', 2000, 150, 200, 70, '"12:00"');
    raise exception 'eating window that is not an object accepted';
  exception when check_violation then null; end;
end $$;

-- privacy: consents, a copy of my data, deleting my account
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into user_consents (user_id, kind, version) values ('00000000-0000-0000-0000-0000000000c1','terms','v1'),('00000000-0000-0000-0000-0000000000c1','health','v1');
update user_consents set given_at = now() - interval '1 year';
do $$
declare d jsonb := public.export_my_data();
begin
  assert (select count(*) from user_consents) = 2, 'client sees own consents';
  assert (select count(*) from user_consents where given_at < now() - interval '1 day') = 0, 'client cannot rewrite a consent';
  assert d->'profile'->>'full_name' = 'Priya Sharma', 'export has my profile';
  assert jsonb_array_length(d->'data'->'sessions') = 1, 'export has my sessions';
  assert d->'data' ? 'messages', 'export has my messages';
  assert d->'data' ? 'user_consents', 'export has my consents';
  assert not (d->'data' ? 'coach_client_notes'), 'export leaves out the coach''s private notes';
  assert not (d->'data' ? 'coach_client_tags'), 'export leaves out the coach''s private tags';
  begin
    insert into user_consents (user_id, kind, version) values ('00000000-0000-0000-0000-0000000000c2','health','v1');
    raise exception 'client consented for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into user_consents (user_id, kind, version, withdrawn_at) values ('00000000-0000-0000-0000-0000000000c1','adult','v1', now());
    raise exception 'client inserted a withdrawn consent';
  exception when insufficient_privilege then null; end;
end $$;
select public.withdraw_consent('health');
do $$ begin
  assert (select withdrawn_at is not null from user_consents where kind = 'health'), 'client withdrew health consent';
end $$;
insert into user_consents (user_id, kind, version) values ('00000000-0000-0000-0000-0000000000c1','health','v1');
do $$ begin
  assert (select count(*) from user_consents where kind = 'health') = 2, 'agreeing again keeps the withdrawn record';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$
declare d jsonb := public.export_my_data();
begin
  assert (select count(*) from user_consents) = 3, 'coach sees own client''s consents';
  assert d->'data' ? 'coach_client_notes', 'coach export has the coach''s own notes';
  assert not (d->'data' ? 'sessions'), 'coach export has no client sessions';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from user_consents) = 0, 'rival sees no consents';
end $$;
select pg_temp.as_user('');
do $$ begin
  begin
    perform public.delete_my_account();
    raise exception 'signed-out caller deleted something';
  exception when raise_exception then
    if sqlerrm <> 'Sign in first.' then raise; end if;
  end;
end $$;
reset role;
update program_versions set published_by = '00000000-0000-0000-0000-00000000000c';

-- team: only the coach and clients who joined see the feed; names are short; high fives are one each
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 0, 'not in the team yet: no feed';
  begin
    insert into team_posts (coach_id, author_id, kind, title) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','workout','Before joining');
    raise exception 'posted without joining';
  exception when insufficient_privilege then null; end;
end $$;
insert into team_members (coach_id, client_id) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1');
insert into team_posts (id, coach_id, author_id, kind, title, detail) values ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','workout','Lower A done','18 sets');
insert into team_high_fives (post_id, user_id) values ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 1, 'member sees the feed';
  assert (select author from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 'Priya S.', 'short name only';
  assert (select fives from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 1, 'high five counted';
  assert (select i_fived and is_me from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)), 'my post, my high five';
  assert (select count(*) from public.team_effort('00000000-0000-0000-0000-00000000000c', current_date - 6)) = 1, 'effort board lists members';
  begin
    insert into team_posts (coach_id, author_id, kind, title) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000c','note','Spoofed coach');
    raise exception 'posted as the coach';
  exception when insufficient_privilege then null; end;
  begin
    insert into team_members (coach_id, client_id) values ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000c1');
    raise exception 'joined another coach''s team';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into team_posts (coach_id, author_id, kind, title) values ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000c','note','Great week, team');
insert into team_high_fives (post_id, user_id) values ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 2, 'coach sees the whole feed';
  assert (select fives from public.team_feed('00000000-0000-0000-0000-00000000000c', 20) where kind = 'workout') = 2, 'two high fives';
  assert (select is_coach from public.team_feed('00000000-0000-0000-0000-00000000000c', 20) where kind = 'note'), 'coach post marked';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 0, 'another coach''s client sees no feed';
  assert (select count(*) from team_posts) = 0, 'and no posts';
  assert (select count(*) from public.team_effort('00000000-0000-0000-0000-00000000000c', current_date - 6)) = 0, 'and no effort board';
  begin
    insert into team_high_fives (post_id, user_id) values ('b0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c2');
    raise exception 'high-fived a post they cannot see';
  exception when insufficient_privilege then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
delete from team_members where client_id = '00000000-0000-0000-0000-0000000000c1';
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000000c', 20)) = 0, 'left the team: feed gone';
end $$;
reset role;

-- Each account type deletes cleanly: the rival's client, then Kamal (with programs, messages, notes),
-- then Priya, whose own history survives her coach leaving.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select public.delete_my_account();
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.delete_my_account();
reset role;
do $$ begin
  assert (select count(*) from auth.users where id in ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-00000000000c')) = 0, 'both sign-ins gone';
  assert (select count(*) from profiles where id in ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-00000000000c')) = 0, 'both profiles gone';
  assert (select count(*) from check_ins where client_id = '00000000-0000-0000-0000-0000000000c2') = 0, 'deleted client''s check-ins gone';
  assert (select count(*) from programs) = 0 and (select count(*) from coach_client_notes) = 0, 'coach''s programs and notes gone';
  assert (select count(*) from sessions where client_id = '00000000-0000-0000-0000-0000000000c1') = 1, 'client keeps own sessions when the coach leaves';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.delete_my_account();
reset role;
do $$ begin
  assert (select count(*) from profiles where id = '00000000-0000-0000-0000-0000000000c1') = 0, 'client deleted';
  assert (select count(*) from user_consents) = 0, 'consents go with the account';
end $$;

-- APEX Twin: voice and decisions are the coach's own; clients never see them
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000e2'),('00000000-0000-0000-0000-0000000000e3');
insert into profiles values ('00000000-0000-0000-0000-0000000000e1','coach','Twin Coach'),('00000000-0000-0000-0000-0000000000e2','client','Twin Client'),('00000000-0000-0000-0000-0000000000e3','client','Not Mine');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
insert into twin_voice (coach_id, sign_off, phrases) values ('00000000-0000-0000-0000-0000000000e1','Kamal','{"missed":"{first}, let''s go {coach}"}');
insert into twin_decisions (coach_id, client_id, week_of, situation, adjust, status, drafted, sent) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','2026-11-02','progress','progress','approved','Hi','Hi');
do $$ begin
  begin
    insert into twin_decisions (coach_id, client_id, week_of, situation, adjust, status) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e3','2026-11-02','steady','hold','approved');
    raise exception 'coach decided for a client that is not theirs';
  exception when insufficient_privilege then null; end;
  begin
    insert into twin_decisions (coach_id, client_id, week_of, situation, adjust, status) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','2026-11-02','steady','hold','approved');
    raise exception 'two decisions for one client in one week';
  exception when unique_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
do $$ begin
  assert (select count(*) from twin_decisions) = 0, 'client never sees twin decisions';
  assert (select count(*) from twin_voice) = 0, 'client never sees the coach''s voice';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from twin_decisions) = 0, 'rival sees no twin decisions';
end $$;
reset role;

-- Email alerts: only the edge function sees who to email; people switch their own emails off
reset role;
update auth.users set email = 'twin.client@example.com' where id = '00000000-0000-0000-0000-0000000000e2';
update auth.users set email = 'twin.coach@example.com' where id = '00000000-0000-0000-0000-0000000000e1';
insert into messages (coach_id, client_id, sender_id, body, created_at) values
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e1','Old news', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e1','First', now() - interval '40 minutes'),
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e1','Great work today', now() - interval '30 minutes'),
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e2','Too fresh', now() - interval '2 minutes');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
do $$ begin
  begin
    perform public.pending_email_alerts();
    raise exception 'a signed-in user listed email alerts';
  exception when insufficient_privilege then null; end;
  begin
    perform public.mark_email_alerts_sent(array[]::uuid[]);
    raise exception 'a signed-in user marked email alerts';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from email_alert_sends;
    assert (select count(*) from email_alert_sends) = 0, 'people cannot see email sends';
  end;
end $$;
set role service_role;
do $$ declare r record; begin
  select * into r from public.pending_email_alerts();
  assert r.user_id = '00000000-0000-0000-0000-0000000000e2', 'the client is due an email';
  assert r.email = 'twin.client@example.com' and r.first_name = 'Twin', 'email and first name';
  assert r.unread = 2 and r.latest = 'Great work today', 'two waiting messages, newest first';
  assert (select count(*) from public.pending_email_alerts()) = 1, 'coach has nothing old enough yet';
  perform public.mark_email_alerts_sent(r.message_ids);
  assert (select count(*) from public.pending_email_alerts()) = 0, 'nothing twice';
end $$;
reset role;
insert into messages (coach_id, client_id, sender_id, body, created_at) values
  ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000e1','Another', now() - interval '20 minutes');
set role service_role;
do $$ begin
  assert (select count(*) from public.pending_email_alerts()) = 0, 'at most one email an hour';
  assert (select count(*) from public.pending_email_alerts(now() + interval '2 hours', interval '15 minutes') where user_id = '00000000-0000-0000-0000-0000000000e2') = 1, 'next hour it goes';
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
insert into email_prefs (user_id, messages_on) values ('00000000-0000-0000-0000-0000000000e2', false);
do $$ begin
  begin
    insert into email_prefs (user_id) values ('00000000-0000-0000-0000-0000000000e1');
    raise exception 'set someone else''s email prefs';
  exception when insufficient_privilege then null; end;
end $$;
set role service_role;
do $$ begin
  assert (select count(*) from public.pending_email_alerts(now() + interval '2 hours', interval '15 minutes') where user_id = '00000000-0000-0000-0000-0000000000e2') = 0, 'switched off means no email';
end $$;
reset role;



-- Growth: public coach page, requests to train, friend codes
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000f1'),('00000000-0000-0000-0000-0000000000f2'),('00000000-0000-0000-0000-0000000000f3');
insert into profiles values ('00000000-0000-0000-0000-0000000000f1','coach','Grow Coach'),('00000000-0000-0000-0000-0000000000f2','client','Fiona Client'),('00000000-0000-0000-0000-0000000000f3','client','Not Theirs');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2');
grant execute on function public.public_coach_page(text) to anon;
grant execute on function public.request_to_train(text, text, text, text, text, text, text, text, text) to anon;
grant usage on schema public to anon;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ begin
  begin
    insert into coach_pages (coach_id, slug, headline) values ('00000000-0000-0000-0000-0000000000f2','fiona','Me');
    raise exception 'a client made a coach page';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
insert into coach_pages (coach_id, slug, headline, bio, show_clients) values ('00000000-0000-0000-0000-0000000000f1','grow-coach','Get strong','Hi', true);
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.public_coach_page('grow-coach')) = 0, 'unpublished page is hidden';
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update coach_pages set published = true where coach_id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ declare c text; begin
  c := public.my_referral_code('00000000-0000-0000-0000-0000000000f1');
  assert c ~ '^[a-z0-9]{8}$', 'friend code made';
  assert public.my_referral_code('00000000-0000-0000-0000-0000000000f1') = c, 'same code next time';
  perform set_config('test.ref', c, false);
  begin
    perform public.my_referral_code('00000000-0000-0000-0000-00000000000d');
    raise exception 'friend code for someone else''s coach';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f3');
do $$ begin
  assert (select count(*) from referral_codes) = 0, 'other people''s codes are hidden';
  assert (select count(*) from coach_pages) = 0, 'not their coach: page row hidden';
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare p record; begin
  select * into p from public.public_coach_page('Grow-Coach');
  assert p.name = 'Grow Coach' and p.headline = 'Get strong' and p.clients = 1, 'published page is public';
  perform public.request_to_train('grow-coach', 'Leo Martin', 'Leo@Example.com', 'Run further', 'Half marathon', current_setting('test.ref'));
  perform public.request_to_train('grow-coach', 'Hana Ito', 'hana@example.com');
  begin
    perform public.request_to_train('grow-coach', 'Leo Again', 'leo@example.com');
    raise exception 'asked twice';
  exception when unique_violation then null; end;
  begin
    perform public.request_to_train('nobody-here', 'Leo', 'leo@example.com');
    raise exception 'asked a page that does not exist';
  exception when no_data_found then null; end;
  begin
    perform 1 from join_requests;
    raise exception 'anon read requests';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
insert into invites (token, coach_id) values ('f0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1');
update join_requests set status = 'invited', invite_token = 'f0000000-0000-0000-0000-000000000001' where email = 'leo@example.com';
do $$ begin
  assert (select count(*) from public.coach_join_requests()) = 2, 'coach sees both requests';
  assert (select referred_by from public.coach_join_requests() where email = 'leo@example.com') = 'Fiona C.', 'coach sees who sent the friend';
  assert (select referred_by from public.coach_join_requests() where email = 'hana@example.com') is null, 'no referrer';
end $$;
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000f4');
insert into profiles values ('00000000-0000-0000-0000-0000000000f4','client','Leo Martin');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f4');
select public.accept_invite('f0000000-0000-0000-0000-000000000001');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ begin
  assert (select asked from public.my_referrals('00000000-0000-0000-0000-0000000000f1')) = 1, 'my friend asked';
  assert (select joined from public.my_referrals('00000000-0000-0000-0000-0000000000f1')) = 1, 'and joined';
  assert (select count(*) from join_requests) = 0, 'clients never read requests';
  assert (select slug from coach_pages) = 'grow-coach', 'client reads own coach''s page for the invite link';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from public.coach_join_requests()) = 0, 'rival sees no requests';
  begin
    update coach_pages set headline = 'Hacked';
    assert (select count(*) from coach_pages) = 0, 'rival sees no page rows';
  end;
end $$;
reset role;


-- gyms: owner a1, manager a2, trainers a3 and a4, outside coach a5. Clients b1 (a1's), b2 (a3's), b3 (a5's).
insert into auth.users values ('00000000-0000-0000-0000-0000000009a1'),('00000000-0000-0000-0000-0000000009a2'),('00000000-0000-0000-0000-0000000009a3'),('00000000-0000-0000-0000-0000000009a4'),('00000000-0000-0000-0000-0000000009a5'),('00000000-0000-0000-0000-0000000009b1'),('00000000-0000-0000-0000-0000000009b2'),('00000000-0000-0000-0000-0000000009b3');
insert into profiles values ('00000000-0000-0000-0000-0000000009a1','coach','Gym Owner'),('00000000-0000-0000-0000-0000000009a2','coach','Gym Manager'),('00000000-0000-0000-0000-0000000009a3','coach','Trainer Three'),('00000000-0000-0000-0000-0000000009a4','coach','Trainer Four'),('00000000-0000-0000-0000-0000000009a5','coach','Outside Coach'),('00000000-0000-0000-0000-0000000009b1','client','Bea One'),('00000000-0000-0000-0000-0000000009b2','client','Ben Two'),('00000000-0000-0000-0000-0000000009b3','client','Bo Three');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000009a1','00000000-0000-0000-0000-0000000009b1'),('00000000-0000-0000-0000-0000000009a3','00000000-0000-0000-0000-0000000009b2'),('00000000-0000-0000-0000-0000000009a5','00000000-0000-0000-0000-0000000009b3');
insert into programs (coach_id, client_id, name) values ('00000000-0000-0000-0000-0000000009a1','00000000-0000-0000-0000-0000000009b1','Gym plan');
insert into sessions (client_id, started_at, finished_at) values ('00000000-0000-0000-0000-0000000009b2', now() - interval '2 days', now() - interval '2 days');
-- b1 has a pack with the owner, one session done and one ahead (the ahead one clashes with trainer a3's diary)
insert into session_packs (coach_id, client_id, sessions, price_pence, paid_via) values ('00000000-0000-0000-0000-0000000009a1','00000000-0000-0000-0000-0000000009b1', 10, 40000, 'bank');
insert into bookings (coach_id, client_id, starts_at, ends_at, kind, attendance) values ('00000000-0000-0000-0000-0000000009a1','00000000-0000-0000-0000-0000000009b1', now() - interval '3 days', now() - interval '3 days' + interval '1 hour', 'session', 'attended');
insert into bookings (coach_id, client_id, starts_at, ends_at, kind) values ('00000000-0000-0000-0000-0000000009a1','00000000-0000-0000-0000-0000000009b1', date_trunc('hour', now()) + interval '5 days', date_trunc('hour', now()) + interval '5 days 1 hour', 'session');
insert into bookings (coach_id, client_id, starts_at, ends_at, kind) values ('00000000-0000-0000-0000-0000000009a3','00000000-0000-0000-0000-0000000009b2', date_trunc('hour', now()) + interval '5 days', date_trunc('hour', now()) + interval '5 days 1 hour', 'session');
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-0000000009b1');
do $$ begin
  begin perform public.create_gym('Client Gym'); raise exception 'a client started a gym'; exception when insufficient_privilege then null; end;
end $$;

create temp table gym_tokens (role text, token uuid);
grant all on gym_tokens to authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a1');
select public.create_gym('Test Gym');
insert into gym_tokens select 'manager', public.create_gym_invite('manager');
insert into gym_tokens select 'trainer3', public.create_gym_invite('trainer');
insert into gym_tokens select 'trainer4', public.create_gym_invite('trainer');
do $$ begin
  assert (select my_role from public.my_gym()) = 'owner', 'creator owns the gym';
  assert (select count(*) from gym_invites) = 3, 'owner sees open invites';
  begin perform public.create_gym('Second'); raise exception 'joined two gyms'; exception when unique_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000009a2');
select public.accept_gym_invite((select token from gym_tokens where role = 'manager'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a3');
select public.accept_gym_invite((select token from gym_tokens where role = 'trainer3'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a4');
select public.accept_gym_invite((select token from gym_tokens where role = 'trainer4'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a5');
do $$ begin
  begin perform public.accept_gym_invite((select token from gym_tokens where role = 'trainer3')); raise exception 'used invite worked twice'; exception when no_data_found then null; end;
  assert (select count(*) from public.gym_clients()) = 0, 'outside coach sees no gym clients';
  assert (select count(*) from public.gym_team()) = 0, 'outside coach sees no team';
  assert (select count(*) from gyms) = 0, 'outside coach sees no gym';
  assert (select count(*) from gym_members) = 0, 'outside coach sees no members';
  begin perform public.hand_over_gym_client('00000000-0000-0000-0000-0000000009b1','00000000-0000-0000-0000-0000000009a5'); raise exception 'outsider handed a client over'; exception when insufficient_privilege then null; end;
end $$;

-- trainer: own clients only, can't invite, can't hand over, can't read invites
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a3');
do $$ begin
  assert (select my_role from public.my_gym()) = 'trainer', 'joined as trainer';
  assert (select count(*) from public.gym_team()) = 4, 'trainer sees the team';
  assert (select count(*) from public.gym_clients()) = 1, 'trainer sees own client only';
  assert (select sessions_7 from public.gym_clients()) = 1, 'session counted';
  assert (select count(*) from gym_invites) = 0, 'trainer reads no invites';
  begin perform public.create_gym_invite('trainer'); raise exception 'trainer invited'; exception when insufficient_privilege then null; end;
  begin perform public.hand_over_gym_client('00000000-0000-0000-0000-0000000009b2','00000000-0000-0000-0000-0000000009a4'); raise exception 'trainer handed over'; exception when insufficient_privilege then null; end;
  begin perform public.share_gym_client('00000000-0000-0000-0000-0000000009b1','00000000-0000-0000-0000-0000000009a3', true); raise exception 'trainer shared someone else''s client'; exception when insufficient_privilege then null; end;
  begin perform public.remove_gym_member('00000000-0000-0000-0000-0000000009a4'); raise exception 'trainer removed a teammate'; exception when insufficient_privilege then null; end;
  assert (select count(*) from profiles where full_name = 'Bea One') = 0, 'gym does not open other trainers'' client profiles';
end $$;
-- trainer shares own client with a teammate, who then sees them
select public.share_gym_client('00000000-0000-0000-0000-0000000009b2','00000000-0000-0000-0000-0000000009a4', true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a4');
do $$ begin
  assert (select count(*) from public.gym_clients()) = 1, 'shared trainer sees the shared client';
  assert (select client_name from public.gym_clients()) = 'Ben Two', 'the right one';
  assert (select count(*) from programs) = 0, 'sharing does not open the programme tables';
  assert (select count(*) from sessions where client_id = '00000000-0000-0000-0000-0000000009b2') = 0, 'or raw sessions';
end $$;

-- manager: every client, invites trainers but not managers, can't change roles or remove the owner
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a2');
do $$ begin
  assert (select count(*) from public.gym_clients()) = 2, 'manager sees every trainer''s clients';
  assert (select jsonb_array_length(shared_with) from public.gym_clients() where client_name = 'Ben Two') = 1, 'manager sees the share';
  perform public.create_gym_invite('trainer');
  begin perform public.create_gym_invite('manager'); raise exception 'manager made a manager'; exception when insufficient_privilege then null; end;
  begin perform public.set_gym_role('00000000-0000-0000-0000-0000000009a3','manager'); raise exception 'manager changed a role'; exception when insufficient_privilege then null; end;
  begin perform public.remove_gym_member('00000000-0000-0000-0000-0000000009a1'); raise exception 'manager removed the owner'; exception when insufficient_privilege then null; end;
  begin perform public.hand_over_gym_client('00000000-0000-0000-0000-0000000009b3','00000000-0000-0000-0000-0000000009a3'); raise exception 'manager took an outside client'; exception when no_data_found then null; end;
end $$;
-- manager hands b1 from the owner to trainer a3: a3 becomes their coach and owns the programme
select public.hand_over_gym_client('00000000-0000-0000-0000-0000000009b1','00000000-0000-0000-0000-0000000009a3');
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a3');
do $$ begin
  assert (select count(*) from public.gym_clients()) = 2, 'new trainer sees the handed-over client';
  assert (select count(*) from programs where name = 'Gym plan') = 1, 'new trainer owns the programme';
  assert public.is_coach_of('00000000-0000-0000-0000-0000000009b1'), 'new trainer coaches them';
  assert (select count(*) from session_packs where client_id = '00000000-0000-0000-0000-0000000009b1') = 1, 'the pack moves with the client';
  assert (select count(*) from bookings where client_id = '00000000-0000-0000-0000-0000000009b1' and attendance = 'attended') = 1, 'sessions already used move too, so sessions left stay right';
  assert (select status from bookings where client_id = '00000000-0000-0000-0000-0000000009b1' and starts_at > now()) = 'cancelled', 'a clashing future session is cancelled, not double-booked';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a1');
do $$ begin
  assert not public.is_coach_of('00000000-0000-0000-0000-0000000009b1'), 'old trainer no longer coaches them';
  assert (select count(*) from programs where name = 'Gym plan') = 0, 'old trainer no longer edits the programme';
  assert (select count(*) from public.gym_clients()) = 2, 'owner still sees both through the gym';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009b1');
do $$ begin
  assert (select coach_id from coach_clients where status <> 'ended') = '00000000-0000-0000-0000-0000000009a3', 'client now has the new trainer';
  assert (select count(*) from programs) = 1, 'client still trains from the same programme';
end $$;

-- owner: changes a role, removes a trainer (shares end), can't leave, closes the gym
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a1');
select public.set_gym_role('00000000-0000-0000-0000-0000000009a4','manager');
select public.remove_gym_member('00000000-0000-0000-0000-0000000009a3');
do $$ begin
  assert (select role from public.gym_team() where full_name = 'Trainer Four') = 'manager', 'role changed';
  assert (select count(*) from public.gym_team()) = 3, 'trainer removed';
  assert (select count(*) from gym_client_shares) = 0, 'their shares ended';
  assert (select count(*) from public.gym_clients()) = 0, 'their clients left with them';
  begin perform public.remove_gym_member('00000000-0000-0000-0000-0000000009a1'); raise exception 'owner left'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a3');
do $$ begin
  assert (select count(*) from public.my_gym()) = 0, 'removed trainer is out';
  assert public.is_coach_of('00000000-0000-0000-0000-0000000009b2'), 'and keeps their own client';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000009a1');
select public.close_gym();
do $$ begin
  assert (select count(*) from public.my_gym()) = 0, 'gym closed';
end $$;
reset role;

reset role;

-- Leads: stages, hand-added leads, enquiry details, welcome emails
reset role;
update auth.users set email = 'grow@example.com' where id = '00000000-0000-0000-0000-0000000000f1';
grant select on lead_settings to authenticated;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select stage from public.coach_join_requests() where email = 'leo@example.com') = 'client', 'accepted invite moves the lead to client';
  assert (select stage from public.coach_join_requests() where email = 'hana@example.com') = 'new', 'new enquiry starts on new';
  assert (select source from public.coach_join_requests() where email = 'leo@example.com') = 'referral', 'friend link counts as a referral';
end $$;
update join_requests set stage = 'lost' where email = 'hana@example.com';
do $$ begin
  assert (select status from join_requests where email = 'hana@example.com') = 'declined', 'lost declines the request';
end $$;
update join_requests set stage = 'trial', notes = 'Trial week', follow_up = current_date + 2 where email = 'hana@example.com';
do $$ begin
  assert (select status from join_requests where email = 'hana@example.com') = 'new', 'back from lost reopens it';
  assert (select notes from public.coach_join_requests() where email = 'hana@example.com') = 'Trial week', 'coach keeps notes';
end $$;
insert into join_requests (coach_id, name, email, phone, source, notes, added_by_coach) values ('00000000-0000-0000-0000-0000000000f1', 'Dev Patel', '', '07700 900123', 'instagram', 'DM', true);
do $$ begin
  begin
    insert into join_requests (coach_id, name, email) values ('00000000-0000-0000-0000-0000000000f1', 'Sneaky', 'x@example.com');
    raise exception 'coach added a lead that would be emailed';
  exception when insufficient_privilege then null; end;
  begin
    insert into join_requests (coach_id, name, email, added_by_coach) values ('00000000-0000-0000-0000-00000000000d', 'Theirs', '', true);
    raise exception 'coach added a lead for someone else';
  exception when insufficient_privilege then null; end;
  begin
    perform public.pending_lead_emails();
    raise exception 'coach read the email queue';
  exception when insufficient_privilege then null; end;
end $$;
insert into lead_settings (coach_id, welcome_text) values ('00000000-0000-0000-0000-0000000000f1', 'Hi {first}!');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from lead_settings) = 0, 'rival sees no lead settings';
  update join_requests set stage = 'lost';
  assert (select count(*) from public.coach_join_requests()) = 0, 'rival sees no leads';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ begin
  begin
    insert into join_requests (coach_id, name, email, added_by_coach) values ('00000000-0000-0000-0000-0000000000f1', 'Client', '', true);
    raise exception 'a client added a lead';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform public.request_to_train('grow-coach', 'Ola Nowak', 'ola@example.com', 'Lose fat', '', null, '+44 7700 900456', 'hybrid', 'Instagram');
  perform public.request_to_train('grow-coach', 'Ben Cole', 'ben@example.com', '', '', null, '', 'sofa', '<bad>');
  begin
    perform public.request_to_train('grow-coach', 'Ola', 'ola@example.com');
    raise exception 'asked twice';
  exception when unique_violation then null; end;
  begin
    perform public.request_to_train('grow-coach', 'Bad Phone', 'bp@example.com', '', '', null, 'call me');
    raise exception 'bad phone saved';
  exception when check_violation then null; end;
end $$;
reset role;
do $$ begin
  assert (select source || '/' || how || '/' || phone from join_requests where email = 'ola@example.com') = 'instagram/hybrid/+44 7700 900456', 'enquiry details saved';
  assert (select source || '/' || how from join_requests where email = 'ben@example.com') = 'page/', 'bad source and mode cleaned';
end $$;
set role service_role;
do $$ declare ids uuid[]; begin
  assert (select count(*) from public.pending_lead_emails() where kind = 'welcome') = 4, 'four welcomes due (not the hand-added lead)';
  assert (select count(*) from public.pending_lead_emails() where kind = 'coach') = 4, 'coach told about each enquiry';
  assert (select welcome_text from public.pending_lead_emails() where kind = 'welcome' limit 1) = 'Hi {first}!', 'coach''s own words';
  select array_agg(request_id) into ids from public.pending_lead_emails() where kind = 'welcome';
  perform public.mark_lead_emails_sent(ids, '{}');
  assert (select count(*) from public.pending_lead_emails() where kind = 'welcome') = 0, 'welcome sent once';
  assert (select count(*) from public.pending_lead_emails() where kind = 'coach') = 4, 'alerts still due';
  assert (select count(*) from public.pending_lead_emails(now() + interval '3 days')) = 0, 'old enquiries are never emailed';
end $$;
reset role;
update lead_settings set notify_on = false;
set role service_role;
do $$ begin
  assert (select count(*) from public.pending_lead_emails() where kind = 'coach') = 0, 'coach switched alerts off';
end $$;
reset role;

reset role;

-- On-demand programmes: clients see their own coach's live programmes, start free ones, ask for paid ones;
-- the coach unlocks them. Nobody else sees any of it; the public page shows only live programmes it lists.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
insert into programme_listings (id, title, status, price_pence, weeks, days) values
  ('a0000000-0000-0000-0000-000000000001', 'First six weeks', 'live', 0, 2,
   '[{"week":1,"dayIndex":0,"name":"Full body A","minutes":45,"items":[{"group":"A","exerciseId":1,"sets":3,"reps":"8","kg":40,"rpe":7,"restSeconds":120},{"group":"B1","exerciseId":2,"sets":3,"reps":"10","kg":0,"rpe":7,"restSeconds":60,"setPlan":[{"reps":"10","kg":0},{"reps":"8","kg":0},{"reps":"6","kg":0}]}]},
     {"week":2,"dayIndex":0,"name":"Full body A","minutes":45,"items":[{"group":"A","exerciseId":1,"sets":3,"reps":"8","kg":42.5,"rpe":7,"restSeconds":120}]}]'),
  ('a0000000-0000-0000-0000-000000000002', 'Strong in 8', 'live', 4900, 1,
   '[{"week":1,"dayIndex":2,"name":"Lower","minutes":50,"items":[{"group":"A","exerciseId":1,"sets":5,"reps":"5","kg":60,"rpe":8,"restSeconds":180}]}]'),
  ('a0000000-0000-0000-0000-000000000003', 'Draft idea', 'draft', 0, 1,
   '[{"week":1,"dayIndex":0,"name":"Day","minutes":30,"items":[{"group":"A","exerciseId":1,"sets":3,"reps":"8","kg":0,"rpe":7,"restSeconds":90}]}]');
do $$ begin
  begin
    insert into programme_listings (title, weeks, days, price_pence) values ('Too cheap', 1, '[{"week":1}]', 50);
    raise exception 'a 50p programme was accepted';
  exception when check_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ declare v_program uuid; begin
  assert (select count(*) from programme_listings) = 2, 'client sees live programmes only';
  begin
    insert into programme_listings (coach_id, title, weeks, days) values ('00000000-0000-0000-0000-0000000000f2', 'Mine', 1, '[{"week":1}]');
    raise exception 'client created a programme';
  exception when insufficient_privilege then null; end;
  begin
    insert into programme_enrolments (listing_id, coach_id, client_id, status, paid_pence, paid_via)
    values ('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2', 'active', 0, 'manual');
    raise exception 'client unlocked a paid programme themselves';
  exception when insufficient_privilege then null; end;
  begin
    perform public.start_programme('a0000000-0000-0000-0000-000000000002');
    raise exception 'client started a paid programme without paying';
  exception when insufficient_privilege then null; end;
  begin
    perform public.start_programme('a0000000-0000-0000-0000-000000000003');
    raise exception 'client started a draft';
  exception when no_data_found then null; end;

  v_program := public.start_programme('a0000000-0000-0000-0000-000000000001');
  assert (select name from programs where id = v_program) = 'First six weeks', 'free programme copied into a program';
  assert (select count(*) from workouts w join program_versions v on v.id = w.program_version_id where v.program_id = v_program) = 2, 'every day copied';
  assert (select count(*) from workout_items i join workouts w on w.id = i.workout_id join program_versions v on v.id = w.program_version_id where v.program_id = v_program) = 3, 'every exercise copied';
  assert (select jsonb_array_length(i.set_plan) from workout_items i join workouts w on w.id = i.workout_id join program_versions v on v.id = w.program_version_id where v.program_id = v_program and i.group_label = 'B1') = 3, 'set plans kept';
  assert (select status from programme_enrolments where listing_id = 'a0000000-0000-0000-0000-000000000001') = 'active', 'free start enrols';

  perform public.request_programme('a0000000-0000-0000-0000-000000000002');
  perform public.request_programme('a0000000-0000-0000-0000-000000000002');
  assert (select status from programme_enrolments where listing_id = 'a0000000-0000-0000-0000-000000000002') = 'requested', 'asked for the paid one';
  begin
    update programme_enrolments set status = 'active';
    assert (select count(*) from programme_enrolments where status = 'requested') = 1, 'client cannot unlock by update';
  end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from programme_listings) = 0, 'rival sees no programmes';
  assert (select count(*) from programme_enrolments) = 0, 'rival sees no enrolments';
  update programme_enrolments set status = 'active';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000e2');
do $$ begin
  assert (select count(*) from programme_listings) = 0, 'another coach''s client sees nothing';
  begin
    perform public.start_programme('a0000000-0000-0000-0000-000000000001');
    raise exception 'not their coach, still started';
  exception when no_data_found then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
do $$ begin
  assert (select count(*) from programme_enrolments) = 2, 'coach sees both enrolments';
  assert (select p.full_name from programme_enrolments e join profiles p on p.id = e.client_id where e.status = 'requested') = 'Fiona Client', 'coach sees who asked';
  update programme_enrolments set status = 'active', paid_pence = 4900, paid_via = 'manual' where listing_id = 'a0000000-0000-0000-0000-000000000002';
  begin
    delete from programme_listings where id = 'a0000000-0000-0000-0000-000000000001';
    raise exception 'deleted a programme people had joined';
  exception when foreign_key_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
do $$ begin
  assert public.start_programme('a0000000-0000-0000-0000-000000000002') is not null, 'unlocked programme starts';
  assert (select paid_pence from programme_enrolments where listing_id = 'a0000000-0000-0000-0000-000000000002') = 4900, 'payment kept after starting';
  assert (select paid_via from programme_enrolments where listing_id = 'a0000000-0000-0000-0000-000000000002') = 'manual', 'payment method kept';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update programme_listings set on_page = false;
insert into programme_listings (title, status, weeks, days, on_page) values
  ('Grow strong', 'live', 4, '[{"week":1,"dayIndex":0,"name":"A","minutes":40,"items":[]},{"week":1,"dayIndex":3,"name":"B","minutes":40,"items":[]}]', true),
  ('Hidden', 'live', 4, '[{"week":1,"dayIndex":0,"name":"A","minutes":40,"items":[]}]', false);
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.public_programmes('grow-coach')) = 1, 'public page lists only shown programmes';
  assert (select per_week from public.public_programmes('grow-coach')) = 2, 'days a week counted';
  assert (select count(*) from public.public_programmes('nobody-here')) = 0, 'no page, no programmes';
  begin
    perform public.start_programme('a0000000-0000-0000-0000-000000000001');
    raise exception 'anon started a programme';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

reset role;

-- Push notifications: people manage only their own devices; the sending functions are service-role only.
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000a2'),('00000000-0000-0000-0000-0000000000a3');
insert into profiles values ('00000000-0000-0000-0000-0000000000a1','coach','Push Coach'),('00000000-0000-0000-0000-0000000000a2','client','Priya Push'),('00000000-0000-0000-0000-0000000000a3','client','Other Push');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2');
insert into messages (coach_id, client_id, sender_id, body) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a2','Hip felt fine');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.save_push_subscription('https://push.example.com/coach-phone', repeat('p', 87), repeat('a', 22), 'iPhone');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select public.save_push_subscription('https://push.example.com/priya-phone', repeat('p', 87), repeat('a', 22), 'Android');
do $$ begin
  assert (select count(*) from push_subscriptions) = 1, 'client sees only own device';
  assert (select count(*) from push_config) = 0, 'nobody reads the signing keys';
  perform public.remove_push_subscription('https://push.example.com/coach-phone');
  begin
    perform public.pending_push_alerts();
    raise exception 'client called a sending function';
  exception when insufficient_privilege then null; end;
  begin
    perform public.push_config_get();
    raise exception 'client read the push config';
  exception when insufficient_privilege then null; end;
end $$;
-- A shared phone moves to whoever turns notifications on last.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select public.save_push_subscription('https://push.example.com/priya-phone', repeat('q', 87), repeat('b', 22), 'Android');
reset role;
do $$ begin
  assert (select count(*) from push_subscriptions where endpoint = 'https://push.example.com/coach-phone') = 1, 'someone else could not remove the coach''s device';
  assert (select user_id from push_subscriptions where endpoint = 'https://push.example.com/priya-phone') = '00000000-0000-0000-0000-0000000000a3', 'shared device moved';
end $$;
set role service_role;
do $$ declare r record; begin
  select * into r from public.pending_push_alerts() where user_id = '00000000-0000-0000-0000-0000000000a1';
  assert r.unread >= 1, 'coach has an unread message to hear about';
  assert 'Priya' = any(r.senders), 'sender named';
  assert jsonb_array_length(r.subscriptions) = 1, 'sent to the coach''s phone';
  perform public.mark_push_sent(r.message_ids);
  assert not exists (select 1 from public.pending_push_alerts() where user_id = '00000000-0000-0000-0000-0000000000a1'), 'never pushed twice';
  assert (select public_key from public.push_config_set_keys('pub1', 'priv1')) = 'pub1', 'keys saved';
  assert (select public_key from public.push_config_set_keys('pub2', 'priv2')) = 'pub1', 'keys never swapped once set';
  assert length((select cron_secret from public.push_config_get())) = 64, 'cron secret made';
end $$;
reset role;

-- Video calls: the coach's own meeting link must be https.
insert into coach_booking_settings (coach_id, video_link) values ('00000000-0000-0000-0000-0000000000a1', 'https://zoom.us/j/123');
do $$ begin
  begin
    update coach_booking_settings set video_link = 'javascript:alert(1)' where coach_id = '00000000-0000-0000-0000-0000000000a1';
    raise exception 'saved a non-https link';
  exception when check_violation then null; end;
end $$;

-- Custom check-in questions: the coach writes them, their client reads and answers, nobody else sees them.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into coach_check_in_forms (coach_id, questions) values ('00000000-0000-0000-0000-0000000000a1', '[{"id":"q-1","text":"Steps ok?","kind":"yesno"}]');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into check_ins (id, client_id, weight_kg, answers) values ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 60, '[{"id":"q-1","question":"Steps ok?","kind":"yesno","value":true}]');
do $$ begin
  assert (select jsonb_array_length(questions) from coach_check_in_forms) = 1, 'client reads own coach''s questions';
  begin
    update coach_check_in_forms set questions = '[]';
    assert (select jsonb_array_length(questions) from coach_check_in_forms) = 1, 'client cannot change the questions';
  end;
  begin
    insert into coach_check_in_forms (coach_id) values ('00000000-0000-0000-0000-0000000000a2');
    raise exception 'client made a question form';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
do $$ begin
  assert (select count(*) from coach_check_in_forms) = 0, 'other clients see nothing';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update check_ins set answers = '[]', coach_reply = 'Great' where id = 'c0000000-0000-0000-0000-0000000000a2';
do $$ begin
  assert (select answers->0->>'value' from check_ins where id = 'c0000000-0000-0000-0000-0000000000a2') = 'true', 'coach cannot change answers';
  assert (select coach_reply from check_ins where id = 'c0000000-0000-0000-0000-0000000000a2') = 'Great', 'coach can still reply';
end $$;
reset role;

-- Reminders: a client's own settings only; a workout reminder on a training day, once; a check-in alert for the coach, once.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select public.save_push_subscription('https://push.example.com/priya-new', repeat('p', 87), repeat('a', 22), 'Android');
insert into push_reminders (user_id, workout_at, timezone) values ('00000000-0000-0000-0000-0000000000a2', 420, 'Europe/London');
do $$ begin
  begin
    insert into push_reminders (user_id) values ('00000000-0000-0000-0000-0000000000a1');
    raise exception 'set someone else''s reminders';
  exception when insufficient_privilege then null; end;
  begin
    perform public.take_push_reminders();
    raise exception 'client took reminders';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select public.save_push_subscription('https://push.example.com/coach-new', repeat('p', 87), repeat('a', 22), 'iPhone');
reset role;
-- A program for Priya with Lower A on Mondays. 2026-11-16 is a Monday; 07:05 in London is 07:05 UTC in November.
insert into programs (id, coach_id, client_id, name, weeks, created_at) values ('10000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','Push test',4,'2026-11-02');
insert into program_versions (id, program_id, version, published_at) values ('20000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-0000000000a2',1,now());
insert into workouts (program_version_id, name, week, day_index, est_minutes) values ('20000000-0000-0000-0000-0000000000a2','Lower A',3,0,45),('20000000-0000-0000-0000-0000000000a2','Upper A',3,2,40);
set role service_role;
do $$ declare r record; begin
  assert (select count(*) from public.take_push_reminders('2026-11-16 06:50+00')) = 0, 'not before the chosen time';
  select * into r from public.take_push_reminders('2026-11-16 07:05+00') where user_id = '00000000-0000-0000-0000-0000000000a2';
  assert r.title = 'Lower A today', 'names today''s workout';
  assert r.body like '45 min.%', 'says how long';
  assert jsonb_array_length(r.subscriptions) = 1, 'to the client''s phone';
  assert (select count(*) from public.take_push_reminders('2026-11-16 07:06+00')) = 0, 'once a day';
  assert (select count(*) from public.take_push_reminders('2026-11-17 07:05+00')) = 0, 'no reminder on a rest day';
  assert (select count(*) from public.take_checkin_alerts()) >= 0, 'runs';
end $$;
reset role;
insert into check_ins (client_id, weight_kg) values ('00000000-0000-0000-0000-0000000000a2', 61.5);
set role service_role;
do $$ declare r record; begin
  select * into r from public.take_checkin_alerts() where user_id = '00000000-0000-0000-0000-0000000000a1';
  assert r.title = 'Priya sent a check-in', 'coach told';
  assert r.body like 'Weight 61.5%', 'with the weight';
  assert not exists (select 1 from public.take_checkin_alerts() where user_id = '00000000-0000-0000-0000-0000000000a1'), 'once per check-in';
end $$;
reset role;

-- 1:1 session booking reminders
insert into bookings (id, coach_id, client_id, starts_at, ends_at, kind, created_at) values
  ('91000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2', now() + interval '90 minutes', now() + interval '150 minutes', 'session', now() - interval '2 days'),
  ('91000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2', now() + interval '20 hours', now() + interval '21 hours', 'call', now() - interval '1 hour');
set role service_role;
do $$ declare r record; begin
  select * into r from public.take_checkin_alerts() where kind = 'booking';
  assert r.user_id = '00000000-0000-0000-0000-0000000000a2', 'client reminded';
  assert r.title like 'Session % at %', 'says when: ' || r.title;
  assert r.body like 'With %. See you soon.', 'says who: ' || r.body;
  assert not exists (select 1 from public.take_checkin_alerts() where kind = 'booking'), 'once, and none for a call booked inside 24 h';
end $$;
reset role;

-- Business: fees and end dates on coach_clients; ending a client stamps ended_at, bringing them back clears it.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update coach_clients set monthly_fee_pence = 15000 where client_id = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  assert (select monthly_fee_pence from coach_clients where client_id = '00000000-0000-0000-0000-0000000000a2') = 15000, 'coach sets a fee';
  begin
    update coach_clients set monthly_fee_pence = -1 where client_id = '00000000-0000-0000-0000-0000000000a2';
    raise exception 'negative fee saved';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
update coach_clients set monthly_fee_pence = 1 where client_id = '00000000-0000-0000-0000-0000000000a2';
reset role;
do $$ begin
  assert (select monthly_fee_pence from coach_clients where client_id = '00000000-0000-0000-0000-0000000000a2') = 15000, 'rival can''t change the fee';
end $$;
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a3');
update coach_clients set status = 'ended' where client_id = '00000000-0000-0000-0000-0000000000a3';
do $$ begin
  assert (select ended_at from coach_clients where client_id = '00000000-0000-0000-0000-0000000000a3') is not null, 'ending stamps the date';
end $$;
update coach_clients set status = 'active' where client_id = '00000000-0000-0000-0000-0000000000a3';
do $$ begin
  assert (select ended_at from coach_clients where client_id = '00000000-0000-0000-0000-0000000000a3') is null, 'coming back clears it';
end $$;
update coach_clients set status = 'ended' where client_id = '00000000-0000-0000-0000-0000000000a3';

-- Saved replies: private to their coach; clients can't keep any.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into saved_replies (coach_id, title, body) values ('00000000-0000-0000-0000-0000000000a1', 'Great session', 'Great work, {name}.');
do $$ begin
  assert (select count(*) from saved_replies) = 1, 'coach sees own reply';
  begin
    insert into saved_replies (coach_id, title, body) values ('00000000-0000-0000-0000-0000000000a1', '', 'x');
    raise exception 'empty title saved';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from saved_replies) = 0, 'rival sees no replies';
  begin
    insert into saved_replies (coach_id, title, body) values ('00000000-0000-0000-0000-0000000000a1', 'x', 'x');
    raise exception 'wrote into another coach''s replies';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from saved_replies) = 0, 'client sees no replies';
  begin
    insert into saved_replies (coach_id, title, body) values ('00000000-0000-0000-0000-0000000000a2', 'x', 'x');
    raise exception 'client kept a saved reply';
  exception when insufficient_privilege then null; end;
end $$;

-- Voice notes: in the thread's client folder; both sides upload and play, a rival does neither.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
insert into storage.objects (bucket_id, name) values ('voice-notes','00000000-0000-0000-0000-0000000000a2/v1.webm');
insert into messages (coach_id, client_id, sender_id, body, voice_path, voice_seconds)
  values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a2','Voice note (0:12)','00000000-0000-0000-0000-0000000000a2/v1.webm',12);
do $$ begin
  begin
    insert into messages (coach_id, client_id, sender_id, body, voice_path, voice_seconds)
      values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a2','Voice note','00000000-0000-0000-0000-0000000000a3/v.webm',5);
    raise exception 'voice note outside the thread''s folder';
  exception when check_violation then null; end;
  begin
    insert into messages (coach_id, client_id, sender_id, body, voice_path, voice_seconds)
      values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a2','Voice note','00000000-0000-0000-0000-0000000000a2/v.webm',600);
    raise exception 'ten-minute voice note';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into storage.objects (bucket_id, name) values ('voice-notes','00000000-0000-0000-0000-0000000000a2/v2.webm');
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'voice-notes') = 2, 'coach plays both notes';
  assert (select voice_seconds from messages where voice_path is not null limit 1) = 12, 'coach reads the note';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'voice-notes') = 0, 'rival plays nothing';
  begin
    insert into storage.objects (bucket_id, name) values ('voice-notes','00000000-0000-0000-0000-0000000000a2/x.webm');
    raise exception 'rival uploaded into the thread';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Contracts, classes, team inbox, micros, quick answers. Coach a1, clients a2, b4, b5; rival d.
insert into auth.users values ('00000000-0000-0000-0000-0000000000b4'),('00000000-0000-0000-0000-0000000000b5');
insert into profiles values ('00000000-0000-0000-0000-0000000000b4','client','Bola Class'),('00000000-0000-0000-0000-0000000000b5','client','Wen Class');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b4'),('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b5');

-- Agreements: coach writes, client reads and signs once per version, signatures can't be changed; editing asks again.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into coach_agreements (id, coach_id, title, body) values ('a9000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Coaching agreement','I understand this plan is general guidance and I will tell my coach about injuries.');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from coach_agreements) = 1, 'client reads the agreement';
  perform public.sign_agreement('a9000000-0000-0000-0000-000000000001', 'Priya Push');
  perform public.sign_agreement('a9000000-0000-0000-0000-000000000001', 'Priya Push');
  assert (select count(*) from agreement_signatures) = 1, 'one signature per version';
  begin
    update agreement_signatures set typed_name = 'Someone Else';
    if (select typed_name from agreement_signatures limit 1) <> 'Priya Push' then raise exception 'signature changed'; end if;
  exception when insufficient_privilege then null; end;
  begin
    insert into agreement_signatures (agreement_id, coach_id, client_id, version, title, body, typed_name)
    values (null, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 9, 'x', 'x', 'Fake Sig');
    raise exception 'signed directly';
  exception when insufficient_privilege then null; end;
  begin
    perform public.sign_agreement('a9000000-0000-0000-0000-000000000001', 'x');
    raise exception 'one-letter name accepted';
  exception when invalid_parameter_value then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from coach_agreements) = 0, 'rival sees no agreements';
  assert (select count(*) from agreement_signatures) = 0, 'rival sees no signatures';
  begin
    perform public.sign_agreement('a9000000-0000-0000-0000-000000000001', 'Rival Coach');
    raise exception 'non-client signed';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update coach_agreements set body = 'New wording: I understand this plan is general guidance and will report injuries.', version = 50 where id = 'a9000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select version from coach_agreements where id = 'a9000000-0000-0000-0000-000000000001') = 2, 'new wording, version 2 (not what the coach typed)';
  assert (select count(*) from agreement_signatures) = 1, 'coach sees the signature';
end $$;

-- Classes: two places; third person waits; a place freed moves them up; capacity raised moves the next up.
insert into group_classes (id, coach_id, title, starts_at, capacity) values ('c1a55000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Circuits', now() + interval '2 days', 2);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin assert public.join_class('c1a55000-0000-0000-0000-000000000001') = 'booked', 'first booked'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b4');
do $$ begin assert public.join_class('c1a55000-0000-0000-0000-000000000001') = 'booked', 'second booked'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b5');
do $$ declare r record; begin
  assert public.join_class('c1a55000-0000-0000-0000-000000000001') = 'waitlist', 'third waits';
  select * into r from public.class_list();
  assert r.booked = 2 and r.waiting = 1 and r.my_status = 'waitlist' and r.my_place = 1, 'list shows counts and place';
  assert (select count(*) from class_spots) = 1, 'client sees only their own spot';
  begin
    insert into class_spots (class_id, client_id, status) values ('c1a55000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b5', 'booked');
    raise exception 'jumped the waitlist';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b4');
select public.leave_class('c1a55000-0000-0000-0000-000000000001');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b5');
do $$ begin assert (select my_status from public.class_list()) = 'booked', 'waitlist moved up'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b4');
do $$ begin assert public.join_class('c1a55000-0000-0000-0000-000000000001') = 'waitlist', 'back of the queue'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
update group_classes set capacity = 3 where id = 'c1a55000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from class_spots where status = 'booked') = 3, 'more room moves the waitlist up';
end $$;
select public.leave_class('c1a55000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b4');
do $$ begin assert (select status from class_spots where client_id = '00000000-0000-0000-0000-0000000000b4') = 'cancelled', 'coach takes someone off'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from group_classes) = 0, 'rival sees no classes';
  assert (select count(*) from class_spots) = 0, 'rival sees no spots';
  begin
    perform public.join_class('c1a55000-0000-0000-0000-000000000001');
    raise exception 'rival joined';
  exception when insufficient_privilege then null; end;
  begin
    perform public.leave_class('c1a55000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'rival removed a client';
  exception when insufficient_privilege then null; end;
end $$;

-- Team inbox: gym members only.
reset role;
insert into gyms (id, name, owner_id) values ('9e000000-0000-0000-0000-000000000001', 'Inbox Gym', '00000000-0000-0000-0000-0000000000a1');
insert into gym_members (gym_id, coach_id, role) values ('9e000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'owner');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into gym_messages (gym_id, sender_id, body) values ('9e000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Who can cover Saturday?');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from gym_messages) = 0, 'outsider reads nothing';
  begin
    insert into gym_messages (gym_id, sender_id, body) values ('9e000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 'hi');
    raise exception 'outsider posted';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin assert (select count(*) from gym_messages) = 0, 'clients read nothing'; end $$;

-- Food micros save; silly values don't.
insert into food_entries (client_id, day, meal, name, kcal, fibre_g, sugar_g, salt_g) values ('00000000-0000-0000-0000-0000000000a2', current_date, 'lunch', 'Oats', 380, 10, 1.2, 0.02);
do $$ begin
  begin
    insert into food_entries (client_id, day, meal, name, kcal, salt_g) values ('00000000-0000-0000-0000-0000000000a2', current_date, 'lunch', 'Odd', 10, 500);
    raise exception 'saved 500 g salt';
  exception when check_violation then null; end;
end $$;

-- Quick answers: coach writes, own clients read.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into coach_answers (coach_id, question, answer) values ('00000000-0000-0000-0000-0000000000a1', 'Can I swap a session?', 'Yes, move it to any free day this week.');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin
  assert (select count(*) from coach_answers) = 1, 'client reads answers';
  begin
    insert into coach_answers (coach_id, question, answer) values ('00000000-0000-0000-0000-0000000000a1', 'Fake?', 'Fake answer');
    raise exception 'client wrote an answer';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin assert (select count(*) from coach_answers) = 0, 'rival reads none'; end $$;
reset role;

-- One-to-one: the coach logs a session, writes notes, and adds measurements and photos for their own client only.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000a1e1'),('00000000-0000-0000-0000-00000000a1e2'),('00000000-0000-0000-0000-00000000a1e3');
insert into profiles values ('00000000-0000-0000-0000-00000000a1e1','coach','PT Coach'),('00000000-0000-0000-0000-00000000a1e2','client','PT Client'),('00000000-0000-0000-0000-00000000a1e3','client','Not Theirs');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e2');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a1e1');
insert into sessions (id, client_id, started_at, finished_at, source, coached_by, session_rpe) values ('5e000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000a1e2', now() - interval '1 hour', now(), 'coach', '00000000-0000-0000-0000-00000000a1e1', 8);
insert into logged_sets (session_id, exercise_id, set_index, load_kg, reps) values ('5e000000-0000-0000-0000-000000000001', 1, 0, 60, 8);
insert into session_notes (coach_id, client_id, body, shared, session_label) values
  ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e2','Great depth today.', true, 'Lower A · 1 set'),
  ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e2','Ask about sleep next time.', false, null);
insert into body_measurements (client_id, weight_kg, waist_cm) values ('00000000-0000-0000-0000-00000000a1e2', 71.4, 80);
insert into storage.objects (bucket_id, name) values ('progress-photos','00000000-0000-0000-0000-00000000a1e2/front/p1.jpg');
insert into progress_photos (client_id, pose, storage_path) values ('00000000-0000-0000-0000-00000000a1e2','front','00000000-0000-0000-0000-00000000a1e2/front/p1.jpg');
do $$ begin
  assert (select count(*) from sessions where source = 'coach') = 1, 'coach sees the session they ran';
  assert (select count(*) from session_notes) = 2, 'coach sees both notes';
  begin
    insert into sessions (client_id, source, coached_by) values ('00000000-0000-0000-0000-00000000a1e3', 'coach', '00000000-0000-0000-0000-00000000a1e1');
    raise exception 'coach logged a session for someone else''s client';
  exception when insufficient_privilege then null; end;
  begin
    insert into sessions (client_id, source) values ('00000000-0000-0000-0000-00000000a1e2', 'app');
    raise exception 'coach wrote a session pretending the client logged it';
  exception when insufficient_privilege then null; end;
  begin
    insert into sessions (client_id, source, coached_by) values ('00000000-0000-0000-0000-00000000a1e2', 'other', '00000000-0000-0000-0000-00000000a1e1');
    raise exception 'unknown source accepted';
  exception when check_violation or insufficient_privilege then null; end;
  begin
    insert into session_notes (coach_id, client_id, body) values ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e3','Not mine');
    raise exception 'note for someone else''s client';
  exception when insufficient_privilege then null; end;
  begin
    insert into session_notes (coach_id, client_id, body) values ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e2',' ');
    raise exception 'empty note saved';
  exception when check_violation then null; end;
  begin
    insert into sessions (client_id, source, coached_by) values ('00000000-0000-0000-0000-00000000a1e2', 'coach', '00000000-0000-0000-0000-00000000000c');
    raise exception 'coach logged a session in another coach''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into body_measurements (client_id, weight_kg) values ('00000000-0000-0000-0000-00000000a1e3', 70);
    raise exception 'measured someone else''s client';
  exception when insufficient_privilege then null; end;
  begin
    insert into progress_photos (client_id, pose, storage_path) values ('00000000-0000-0000-0000-00000000a1e2','side','00000000-0000-0000-0000-00000000a1e3/side/x.jpg');
    raise exception 'photo row pointing at another client''s folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('progress-photos','00000000-0000-0000-0000-00000000a1e3/front/x.jpg');
    raise exception 'uploaded into another client''s folder';
  exception when insufficient_privilege then null; end;
end $$;
update session_notes set shared = true where body = 'Ask about sleep next time.';
update session_notes set shared = false where body = 'Ask about sleep next time.';
select pg_temp.as_user('00000000-0000-0000-0000-00000000a1e2');
do $$ begin
  assert (select count(*) from session_notes) = 1, 'client reads only the shared note';
  assert (select count(*) from sessions where source = 'coach') = 1, 'client sees the session in their history';
  assert (select count(*) from logged_sets ls join sessions s on s.id = ls.session_id where s.source = 'coach') = 1, 'client sees its sets';
  assert (select count(*) from body_measurements) = 1, 'client sees the coach''s measurements';
  begin
    insert into session_notes (coach_id, client_id, body, shared) values ('00000000-0000-0000-0000-00000000a1e1','00000000-0000-0000-0000-00000000a1e2','Fake coach note', true);
    raise exception 'client wrote a coach note';
  exception when insufficient_privilege then null; end;
end $$;
update session_notes set shared = false;
do $$ begin assert (select count(*) from session_notes where shared) = 1, 'client cannot hide a note'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from session_notes) = 0, 'rival reads no notes';
  assert (select count(*) from sessions where source = 'coach') = 0, 'rival sees no coached sessions';
end $$;
reset role;

-- Services and booking link: the coach's menu, clients reading it, and guests booking through the public page.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000b0e1'),('00000000-0000-0000-0000-00000000b0e2'),('00000000-0000-0000-0000-00000000b0e3');
insert into profiles values ('00000000-0000-0000-0000-00000000b0e1','coach','Menu Coach'),('00000000-0000-0000-0000-00000000b0e2','client','Menu Client'),('00000000-0000-0000-0000-00000000b0e3','client','Not Theirs');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000b0e1','00000000-0000-0000-0000-00000000b0e2');
grant execute on function public.public_services(text) to anon;
grant execute on function public.public_booking_hours(text) to anon;
grant execute on function public.public_busy(text, timestamptz, timestamptz) to anon;
grant execute on function public.book_as_guest(text, uuid, timestamptz, text, text, text, text, text) to anon;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000b0e1');
insert into coach_pages (coach_id, slug, headline, published) values ('00000000-0000-0000-0000-00000000b0e1','menu-coach','Book me', true);
insert into coach_booking_settings (coach_id, slot_min, notice_hours, timezone, windows)
values ('00000000-0000-0000-0000-00000000b0e1', 30, 2, 'UTC', (select jsonb_agg(jsonb_build_object('weekday', d, 'start_min', 360, 'end_min', 1320)) from generate_series(0, 6) d));
insert into coach_services (id, coach_id, name, minutes, price_pence, kind, audience, position) values
  ('5e500000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000b0e1','Free consultation', 30, 0, 'call', 'everyone', 0),
  ('5e500000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000b0e1','PT session', 60, 4500, 'session', 'everyone', 1),
  ('5e500000-0000-0000-0000-000000000003','00000000-0000-0000-0000-00000000b0e1','Check-in call', 20, 0, 'call', 'clients', 2);
do $$ begin
  begin
    insert into coach_services (coach_id, name, minutes) values ('00000000-0000-0000-0000-00000000b0e1','Odd length', 50);
    raise exception 'service with a length not on the list';
  exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000b0e2');
do $$ begin
  assert (select count(*) from coach_services) = 3, 'client reads their coach''s services';
  begin
    insert into coach_services (coach_id, name, minutes) values ('00000000-0000-0000-0000-00000000b0e2','My own', 60);
    raise exception 'a client made a service';
  exception when insufficient_privilege then null; end;
  begin
    insert into guest_bookings (coach_id, service_name, starts_at, ends_at, name, email) values ('00000000-0000-0000-0000-00000000b0e1','Sneaky', now() + interval '1 day', now() + interval '1 day 1 hour', 'Me', 'me@example.com');
    raise exception 'guest booking inserted directly';
  exception when insufficient_privilege then null; end;
end $$;
-- The client books a PT session through the menu: the booking remembers the service.
insert into bookings (coach_id, client_id, starts_at, ends_at, kind, service_id)
values ('00000000-0000-0000-0000-00000000b0e1','00000000-0000-0000-0000-00000000b0e2', date_trunc('day', now()) + interval '3 days 10 hours', date_trunc('day', now()) + interval '3 days 11 hours', 'session', '5e500000-0000-0000-0000-000000000002');
select pg_temp.as_user('00000000-0000-0000-0000-00000000b0e3');
do $$ begin
  assert (select count(*) from coach_services) = 0, 'not their coach: no services';
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare g uuid; begin
  assert (select count(*) from public.public_services('menu-coach')) = 2, 'public sees only services open to everyone';
  assert (select count(*) from public.public_booking_hours('menu-coach')) = 1, 'public sees the hours';
  assert (select count(*) from public.public_busy('menu-coach', now(), now() + interval '14 days')) = 1, 'public sees the client''s booking as taken';
  g := public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000002', date_trunc('day', now()) + interval '2 days 9 hours', 'Aisha Khan', 'Aisha@Example.com', '07700 900123', 'Knee is a bit sore');
  assert g is not null, 'guest booked';
  assert (select count(*) from public.public_busy('menu-coach', now(), now() + interval '14 days')) = 2, 'the guest''s time is now taken';
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '2 days 9 hours 30 minutes', 'Ben Ode', 'ben@example.com');
    raise exception 'booked over a guest''s hour';
  exception when unique_violation then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '3 days 10 hours 30 minutes', 'Ben Ode', 'ben@example.com');
    raise exception 'booked over a client''s session';
  exception when unique_violation then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '2 days 3 hours', 'Ben Ode', 'ben@example.com');
    raise exception 'booked outside the coach''s hours';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '2 days 9 hours 10 minutes', 'Ben Ode', 'ben@example.com');
    raise exception 'booked off the coach''s steps';
  exception when invalid_parameter_value or unique_violation then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', now() + interval '30 minutes', 'Ben Ode', 'ben@example.com');
    raise exception 'booked inside the notice period';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000001', date_trunc('day', now()) + interval '20 days 9 hours', 'Ben Ode', 'ben@example.com');
    raise exception 'booked too far ahead';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.book_as_guest('menu-coach', '5e500000-0000-0000-0000-000000000003', date_trunc('day', now()) + interval '4 days 9 hours', 'Ben Ode', 'ben@example.com');
    raise exception 'guest booked a clients-only service';
  exception when no_data_found then null; end;
  begin
    perform 1 from guest_bookings;
    raise exception 'anon read guest bookings';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000b0e1');
do $$ begin
  assert (select count(*) from guest_bookings) = 1, 'coach sees the guest booking';
  assert (select email from guest_bookings) = 'aisha@example.com', 'email kept lower case';
  assert (select ends_at - starts_at from guest_bookings) = interval '1 hour', 'length comes from the service';
  assert (select count(*) from join_requests where email = 'aisha@example.com' and source = 'booking') = 1, 'guest lands in Leads';
  assert (select count(*) from bookings where service_id is not null) = 1, 'client booking keeps its service';
end $$;
update guest_bookings set status = 'confirmed';
select pg_temp.as_user('00000000-0000-0000-0000-00000000b0e2');
do $$ begin
  assert (select count(*) from public.booking_busy('00000000-0000-0000-0000-00000000b0e1', now(), now() + interval '14 days')) = 2, 'client sees the guest''s time as taken';
  assert (select count(*) from guest_bookings) = 0, 'client can''t read guest bookings';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from guest_bookings) = 0, 'rival reads no guest bookings';
  assert (select count(*) from coach_services) = 0, 'rival reads no services';
  update guest_bookings set status = 'declined';
  assert not found, 'rival changed a guest booking';
end $$;
reset role;

-- growth tools: offers, referral rewards, reviews
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update coach_pages set intro_offer = true, referral_reward = 1, google_review_url = 'https://g.page/r/grow/review' where coach_id = '00000000-0000-0000-0000-0000000000f1';
insert into session_packs (id, coach_id, client_id, sessions, source, paid_via) values ('b2000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2', 1, 'referral', 'free');
update join_requests set reward_pack_id = 'b2000000-0000-0000-0000-000000000001' where email = 'leo@example.com';
do $$ begin
  assert (select reward_pack_id is not null from join_requests where email = 'leo@example.com'), 'reward recorded once';
  begin
    update coach_pages set google_review_url = 'javascript:alert(1)' where coach_id = '00000000-0000-0000-0000-0000000000f1';
    raise exception 'bad review link saved';
  exception when check_violation then null; end;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
insert into reviews (coach_id, client_id, stars, body) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2', 5, 'Brilliant coach, I am stronger than ever.');
do $$ begin
  assert (select referral_reward from public.my_coach_offer('00000000-0000-0000-0000-0000000000f1')) = 1, 'client sees the reward';
  assert (select google_review_url from public.my_coach_offer('00000000-0000-0000-0000-0000000000f1')) like 'https://g.page/%', 'and the Google link';
  begin
    insert into reviews (coach_id, client_id, stars, body, approved) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f4', 5, 'Pretending to be someone else here.', false);
    raise exception 'review written as someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into reviews (coach_id, client_id, stars, body) values ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000f2', 1, 'Reviewing a coach who is not mine.');
    raise exception 'reviewed someone else''s coach';
  exception when insufficient_privilege then null; end;
  update reviews set approved = true;
  assert not (select approved from reviews), 'client cannot approve their own review';
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert jsonb_array_length(public.public_coach_extras('grow-coach') -> 'reviews') = 0, 'unapproved reviews stay hidden';
  assert (public.public_coach_extras('grow-coach') ->> 'intro_offer')::boolean, 'intro offer is public';
end $$;
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update reviews set approved = true, body = 'Coach rewrote this review to sound better.';
do $$ begin
  assert (select approved and body like 'Brilliant%' from reviews), 'coach approves but cannot change the words';
  assert (select name from public.coach_reviews()) = 'Fiona C.', 'coach sees the short name';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
update reviews set body = 'Edited after approval, still a great coach.';
do $$ begin
  assert not (select approved from reviews), 'an edit goes back for approval';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update reviews set approved = true;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from reviews) = 0, 'rival sees no reviews';
  assert (select count(*) from public.my_coach_offer('00000000-0000-0000-0000-0000000000f1')) = 0, 'rival sees no offer';
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare r jsonb; begin
  r := public.public_coach_extras('grow-coach') -> 'reviews' -> 0;
  assert r ->> 'name' = 'Fiona C.' and (r ->> 'stars')::int = 5, 'approved review is public with a short name';
end $$;
reset role;

-- Marketing: places left, the offer, page visits, happiness checks, proof in numbers. Coach f1, client f2, outsider f3, rival d.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
update coach_pages set spots_month = 3, campaign_title = 'New Year start', campaign_text = 'First month half price.', campaign_ends = current_date + 10 where coach_id = '00000000-0000-0000-0000-0000000000f1';
do $$ begin
  begin
    update coach_pages set spots_month = 99 where coach_id = '00000000-0000-0000-0000-0000000000f1';
    raise exception 'saved 99 places';
  exception when check_violation then null; end;
end $$;
-- The coach's own visit doesn't count.
select public.count_page_visit('grow-coach', 'instagram');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare m jsonb; begin
  perform public.count_page_visit('grow-coach', 'instagram');
  perform public.count_page_visit('grow-coach', 'instagram');
  perform public.count_page_visit('grow-coach', 'BAD SOURCE!');
  perform public.count_page_visit('no-such-page', 'instagram');
  m := public.public_coach_marketing('grow-coach');
  assert (m ->> 'spots')::int = 3, 'places shown';
  assert m -> 'campaign' ->> 'title' = 'New Year start', 'offer shown while it runs';
  begin
    perform 1 from page_visits;
    raise exception 'anon read visits';
  exception when insufficient_privilege then null; end;
  begin
    perform public.coach_happiness();
    raise exception 'anon read happiness';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select visits from page_visits where source = 'instagram') = 2, 'two visits, not the coach''s own';
  assert (select visits from page_visits where source = 'page') = 1, 'odd source falls back to page';
end $$;
update coach_pages set campaign_ends = current_date - 1 where coach_id = '00000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert public.public_coach_marketing('grow-coach') -> 'campaign' = 'null'::jsonb, 'offer hides after its last day';
end $$;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f2');
insert into happiness_checks (coach_id, client_id, score, comment) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2', 9, ' More mobility please ');
do $$ begin
  assert (select comment from happiness_checks) = 'More mobility please', 'comment trimmed';
  begin
    insert into happiness_checks (coach_id, client_id, score) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2', 10);
    raise exception 'answered twice in a month';
  exception when unique_violation then null; end;
  begin
    insert into happiness_checks (coach_id, client_id, score) values ('00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-0000000000f2', 0);
    raise exception 'scored a coach they don''t train with';
  exception when insufficient_privilege then null; end;
  update happiness_checks set score = 10;
  delete from happiness_checks;
  assert (select score from happiness_checks) = 9, 'answers can''t be changed or removed';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f3');
do $$ begin
  assert (select count(*) from happiness_checks) = 0, 'other clients see nothing';
  begin
    insert into happiness_checks (coach_id, client_id, score) values ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f3', 10);
    raise exception 'non-client scored';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
do $$ declare r record; begin
  select * into r from public.coach_happiness() limit 1;
  assert r.name = 'Fiona C.' and r.score = 9, 'coach sees short name and score';
  assert (select visits from page_visits where source = 'instagram') = 2, 'coach reads own visits';
end $$;
-- Proof: a finished workout with a heavier set than before counts as a best.
reset role;
insert into sessions (id, client_id, started_at, finished_at) values
  ('c7000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f2', now() - interval '60 days', now() - interval '60 days'),
  ('c7000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000f2', now() - interval '2 days', now() - interval '2 days');
insert into logged_sets (session_id, exercise_id, set_index, load_kg, reps, completed_at) values
  ('c7000000-0000-0000-0000-000000000001', (select min(id) from exercises), 1, 60, 5, now() - interval '60 days'),
  ('c7000000-0000-0000-0000-000000000002', (select min(id) from exercises), 1, 70, 5, now() - interval '2 days'),
  ('c7000000-0000-0000-0000-000000000002', (select min(id) from exercises), 2, 70, 5, now() - interval '2 days');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000f1');
do $$ declare r record; begin
  select * into r from public.coach_proof(30);
  assert r.clients = 1 and r.workouts = 1, 'one client, one workout in 30 days: ' || r::text;
  assert r.kg = 700, 'kg = 70 × 5 × 2: ' || r.kg;
  assert r.bests = 1, 'one new best: ' || r.bests;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ declare r record; begin
  select * into r from public.coach_proof(30);
  assert r.workouts = 0 and r.kg = 0, 'rival sees none of it';
  assert (select count(*) from page_visits) = 0, 'rival reads no visits';
  assert (select count(*) from public.coach_happiness()) = 0, 'rival reads no answers';
end $$;
reset role;

-- posture and mobility assessments
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000a5e1'),('00000000-0000-0000-0000-00000000a5e2'),('00000000-0000-0000-0000-00000000a5e3'),('00000000-0000-0000-0000-00000000a5e4');
insert into profiles values ('00000000-0000-0000-0000-00000000a5e1','coach','Assess Coach'),('00000000-0000-0000-0000-00000000a5e2','client','Assess Client'),('00000000-0000-0000-0000-00000000a5e3','client','Not Theirs'),('00000000-0000-0000-0000-00000000a5e4','coach','Rival Coach');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000a5e1','00000000-0000-0000-0000-00000000a5e2');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e2');
do $$ begin
  begin
    insert into assessments (client_id, title, tests) values ('00000000-0000-0000-0000-00000000a5e2','Self test','{balance}');
    raise exception 'client sent themselves an assessment';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e1');
insert into assessments (id, client_id, title, tests, retest_weeks, status, review)
values ('a1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000a5e2','Full start assessment','{posture-front,balance}',8,'reviewed','{"balance":{"score":3}}');
do $$ begin
  assert (select status from assessments) = 'requested', 'a new assessment starts as requested';
  assert (select review from assessments) = '{}'::jsonb, 'nothing pre-scored';
  begin
    insert into assessments (client_id, title, tests) values ('00000000-0000-0000-0000-00000000a5e3','x','{balance}');
    raise exception 'coach sent an assessment to a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;
update assessments set review = '{"balance":{"score":3}}', status = 'reviewed';
do $$ begin
  assert (select status from assessments) = 'requested', 'coach cannot review before the client sends it';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e2');
update assessments set answers = '{"balance":{"answer":{"left":20,"right":40}}}', review = '{"balance":{"score":3,"note":"self"}}', summary = 'great', status = 'submitted';
insert into storage.objects (bucket_id, name) values ('assessments','00000000-0000-0000-0000-00000000a5e2/a1000000-0000-0000-0000-000000000001/posture-front.jpg');
do $$ begin
  assert (select status from assessments) = 'submitted', 'client sends it';
  assert (select submitted_at from assessments) is not null, 'sent time set';
  assert (select answers->'balance'->'answer'->>'left' from assessments) = '20', 'client answers saved';
  assert (select review->'balance'->>'note' from assessments) is null and (select summary from assessments) is null, 'client cannot score themselves';
  begin
    insert into storage.objects (bucket_id, name) values ('assessments','00000000-0000-0000-0000-00000000a5e3/x.jpg');
    raise exception 'client uploaded into someone else''s folder';
  exception when insufficient_privilege then null; end;
end $$;
update assessments set answers = '{}';
do $$ begin
  assert (select answers from assessments) <> '{}'::jsonb, 'client cannot change answers after sending';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e1');
update assessments set review = '{"balance":{"score":2,"note":"Left side behind"}}', summary = 'Good base', focus = '{Balance and control}', status = 'reviewed', answers = '{}';
do $$ begin
  assert (select status from assessments) = 'reviewed' and (select reviewed_at from assessments) is not null, 'coach reviews';
  assert (select review->'balance'->>'score' from assessments) = '2', 'coach score saved';
  assert (select answers->'balance'->'answer'->>'left' from assessments) = '20', 'coach cannot change the client''s answers';
  assert (select count(*) from storage.objects where bucket_id = 'assessments') = 1, 'coach sees the photo';
end $$;
delete from assessments;
do $$ begin
  assert (select count(*) from assessments) = 1, 'a sent assessment cannot be deleted';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e4');
update assessments set summary = 'poach';
do $$ begin
  assert (select count(*) from assessments) = 0, 'rival sees no assessments';
  assert (select count(*) from storage.objects where bucket_id = 'assessments') = 0, 'rival cannot see the photos';
end $$;
reset role;
do $$ begin
  assert (select summary from assessments) = 'Good base', 'rival cannot review';
end $$;

-- ───────────── client feature switches ─────────────
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e1');
update coach_clients set hidden_features = '{nutrition,challenges}' where client_id = '00000000-0000-0000-0000-00000000a5e2';
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e2');
do $$ begin
  assert (select hidden_features from coach_clients where coach_id = '00000000-0000-0000-0000-00000000a5e1' and client_id = auth.uid()) = '{nutrition,challenges}', 'client reads the switches their coach set';
end $$;
update coach_clients set hidden_features = '{}' where client_id = auth.uid();
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e4');
update coach_clients set hidden_features = '{}' where client_id = '00000000-0000-0000-0000-00000000a5e2';
reset role;
do $$ begin
  assert (select hidden_features from coach_clients where coach_id = '00000000-0000-0000-0000-00000000a5e1' and client_id = '00000000-0000-0000-0000-00000000a5e2') = '{nutrition,challenges}', 'only the coach changes the switches';
end $$;

-- ───────────── nutrition styles, saved meals, meal photos ─────────────
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e1');
update coach_clients set nutrition_style = 'portions', nutrition_portions = '{"protein":5,"veg":6,"carbs":4,"fats":3}' where client_id = '00000000-0000-0000-0000-00000000a5e2';
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e2');
insert into saved_meals (client_id, name, meal, items) values (auth.uid(), 'Usual breakfast', 'breakfast', '[{"name":"Oats","kcal":190,"proteinG":7,"carbsG":32,"fatG":4}]');
insert into food_entries (client_id, day, meal, name, kcal, portions, photo_path) values (auth.uid(), current_date, 'lunch', '2 palms protein', 240, '{"protein":2}', '00000000-0000-0000-0000-00000000a5e2/lunch.jpg');
insert into storage.objects (bucket_id, name) values ('meal-photos', '00000000-0000-0000-0000-00000000a5e2/lunch.jpg');
do $$ begin
  assert (select nutrition_style from coach_clients where client_id = auth.uid() and coach_id = '00000000-0000-0000-0000-00000000a5e1') = 'portions', 'client reads their tracking style';
  begin
    insert into food_entries (client_id, day, meal, name, kcal, photo_path) values (auth.uid(), current_date, 'lunch', 'x', 1, 'someone-else/x.jpg');
    assert false, 'photo path must be in the client''s own folder';
  exception when check_violation then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('meal-photos', '00000000-0000-0000-0000-00000000a5e4/x.jpg');
    assert false, 'client cannot upload into another folder';
  exception when insufficient_privilege then null; end;
end $$;
update coach_clients set nutrition_style = 'macros' where client_id = auth.uid();
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e1');
do $$ begin
  assert (select count(*) from saved_meals) = 1, 'coach sees saved meals';
  assert (select count(*) from storage.objects where bucket_id = 'meal-photos') = 1, 'coach sees the meal photo';
  assert (select nutrition_style from coach_clients where client_id = '00000000-0000-0000-0000-00000000a5e2') = 'portions', 'client cannot change their own style';
end $$;
delete from saved_meals;
select pg_temp.as_user('00000000-0000-0000-0000-00000000a5e4');
do $$ begin
  assert (select count(*) from saved_meals) = 0, 'rival sees no saved meals';
  assert (select count(*) from storage.objects where bucket_id = 'meal-photos') = 0, 'rival sees no meal photos';
end $$;
reset role;
do $$ begin
  assert (select count(*) from saved_meals) = 1, 'coach cannot delete saved meals';
end $$;

-- find a trainer: listing, certificates, the verified badge and the checkers
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000f1d01'),('00000000-0000-0000-0000-0000000f1d02'),('00000000-0000-0000-0000-0000000f1d03');
insert into profiles values ('00000000-0000-0000-0000-0000000f1d01','coach','Dir Coach'),('00000000-0000-0000-0000-0000000f1d02','coach','Dir Rival'),('00000000-0000-0000-0000-0000000f1d03','coach','Dir Checker');
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000000f1d03');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f1d01');
insert into coach_pages (coach_id, slug, headline, city, specialties, modes) values (auth.uid(), 'dir-coach', '', '', '{}', '{in_person}');
do $$ begin
  begin perform set_listed(true); assert false, 'an unpublished page cannot be listed'; exception when check_violation then null; end;
end $$;
update coach_pages set published = true, headline = 'Strong at any age', specialties = '{Strength}' where coach_id = auth.uid();
do $$ begin
  begin perform set_listed(true); assert false, 'in-person trainers need a city'; exception when check_violation then null; end;
end $$;
update coach_pages set city = 'Leeds' where coach_id = auth.uid();
select set_listed(true);
do $$ begin
  assert (select count(*) from public_trainers() where slug = 'dir-coach') = 1, 'listed page is in the directory';
  assert not (select verified from public_trainers() where slug = 'dir-coach'), 'not verified without certificates';
  assert not is_platform_admin(), 'a coach is not a checker';
  begin perform admin_credentials('pending'); assert false, 'coach cannot list everyone''s certificates'; exception when insufficient_privilege then null; end;
  begin
    insert into coach_credentials (coach_id, kind, title, issuer, file_path, status) values (auth.uid(), 'qualification', 'Level 3 PT', 'Academy', auth.uid()::text || '/l3.pdf', 'approved');
    assert false, 'coach cannot approve their own certificate';
  exception when insufficient_privilege then null; end;
  begin
    insert into coach_credentials (coach_id, kind, title, issuer, file_path) values (auth.uid(), 'qualification', 'Level 3 PT', 'Academy', '00000000-0000-0000-0000-0000000f1d02/l3.pdf');
    assert false, 'file must sit in the coach''s own folder';
  exception when check_violation then null; end;
  begin
    insert into coach_credentials (coach_id, kind, title, issuer, file_path) values (auth.uid(), 'insurance', 'Public liability', 'Insurer', auth.uid()::text || '/ins.pdf');
    assert false, 'insurance needs a renewal date';
  exception when check_violation then null; end;
end $$;
insert into coach_credentials (id, coach_id, kind, title, issuer, file_path) values
  ('c0000000-0000-0000-0000-000000000f01', auth.uid(), 'qualification', 'Level 3 PT', 'Academy', auth.uid()::text || '/l3.pdf');
insert into coach_credentials (id, coach_id, kind, title, issuer, expires, file_path) values
  ('c0000000-0000-0000-0000-000000000f02', auth.uid(), 'insurance', 'Public liability', 'Insurer', current_date + 200, auth.uid()::text || '/ins.pdf');
insert into storage.objects (bucket_id, name) values ('credentials', '00000000-0000-0000-0000-0000000f1d01/l3.pdf');
do $$ begin
  update coach_credentials set status = 'approved';
  assert (select count(*) from coach_credentials where status = 'approved') = 0, 'coach cannot change a status';
  begin
    insert into storage.objects (bucket_id, name) values ('credentials', '00000000-0000-0000-0000-0000000f1d02/x.pdf');
    assert false, 'coach cannot upload into another trainer''s folder';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f1d02');
do $$ begin
  assert (select count(*) from coach_credentials) = 0, 'rival sees no certificates';
  assert (select count(*) from storage.objects where bucket_id = 'credentials') = 0, 'rival sees no certificate files';
  begin perform review_credential('c0000000-0000-0000-0000-000000000f01', true); assert false, 'rival cannot approve'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f1d03');
do $$ begin
  assert is_platform_admin(), 'checker is a checker';
  assert (select count(*) from admin_credentials('pending')) = 2, 'checker sees what is waiting';
  assert (select count(*) from storage.objects where bucket_id = 'credentials') = 1, 'checker can open the file';
  begin perform review_credential('c0000000-0000-0000-0000-000000000f02', false, ''); assert false, 'declining needs a reason'; exception when check_violation then null; end;
end $$;
select review_credential('c0000000-0000-0000-0000-000000000f01', true);
select review_credential('c0000000-0000-0000-0000-000000000f02', true);
set role anon;
do $$ begin
  assert (select verified from public_trainers() where slug = 'dir-coach'), 'checked qualification and insurance = verified';
  assert (public_coach_trust('dir-coach') ->> 'verified')::boolean, 'badge on the page';
  assert jsonb_array_length(public_coach_trust('dir-coach') -> 'credentials') = 1, 'page names the qualification, never the insurance details';
  assert (select count(*) from public_trainers() where slug = 'grow-coach') = 0, 'unlisted pages stay out of the directory';
end $$;
reset role;
update coach_credentials set expires = current_date - 1 where id = 'c0000000-0000-0000-0000-000000000f02';
do $$ begin
  assert not (select verified from public_trainers() where slug = 'dir-coach'), 'expired insurance drops the badge';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000f1d01');
select set_listed(false);
reset role;
do $$ begin
  assert (select count(*) from public_trainers() where slug = 'dir-coach') = 0, 'leaving the directory hides the card';
end $$;

-- growth tools: success stories, the free starter plan, the income goal
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000005e001'),('00000000-0000-0000-0000-00000005e002'),('00000000-0000-0000-0000-00000005e003');
insert into profiles values ('00000000-0000-0000-0000-00000005e001','coach','Story Coach'),('00000000-0000-0000-0000-00000005e002','client','Sam Story'),('00000000-0000-0000-0000-00000005e003','client','Not Theirs');
insert into coach_clients (coach_id, client_id, started_at) values ('00000000-0000-0000-0000-00000005e001','00000000-0000-0000-0000-00000005e002', now() - interval '70 days');
insert into sessions (id, client_id, started_at, finished_at) values
  ('5e000000-0000-0000-0000-0000000f5001','00000000-0000-0000-0000-00000005e002', now() - interval '60 days', now() - interval '60 days'),
  ('5e000000-0000-0000-0000-0000000f5002','00000000-0000-0000-0000-00000005e002', now() - interval '2 days', now() - interval '2 days');
insert into logged_sets (session_id, exercise_id, set_index, load_kg, reps, completed_at) values
  ('5e000000-0000-0000-0000-0000000f5001', (select min(id) from exercises), 1, 40, 8, now() - interval '60 days'),
  ('5e000000-0000-0000-0000-0000000f5002', (select min(id) from exercises), 1, 55, 8, now() - interval '2 days');
insert into check_ins (client_id, weight_kg, submitted_at) values ('00000000-0000-0000-0000-00000005e002', 82, now() - interval '65 days'), ('00000000-0000-0000-0000-00000005e002', 78.5, now() - interval '3 days');
insert into coach_pages (coach_id, slug, headline, published) values ('00000000-0000-0000-0000-00000005e001', 'story-coach', 'Get strong', true);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000005e001');
do $$
declare n jsonb := client_story_numbers('00000000-0000-0000-0000-00000005e002');
begin
  assert (n ->> 'weeks')::int = 10, 'weeks with the coach';
  assert (n ->> 'workouts')::int = 2, 'finished workouts';
  assert (n ->> 'bests')::int = 1, 'one personal best';
  assert (n -> 'lift' ->> 'to')::numeric = 55, 'best lift from the real sets';
  assert (n -> 'weight' ->> 'to')::numeric = 78.5, 'weight change from check-ins';
  begin perform client_story_numbers('00000000-0000-0000-0000-00000005e003'); assert false, 'not their client'; exception when insufficient_privilege then null; end;
  begin
    insert into success_stories (coach_id, client_id, headline, status) values (auth.uid(), '00000000-0000-0000-0000-00000005e002', 'Fake', 'approved');
    assert false, 'coach cannot write a story directly';
  exception when insufficient_privilege then null; end;
  begin perform create_success_story('00000000-0000-0000-0000-00000005e002', 'Stronger at 50', '{}'); assert false, 'needs a number'; exception when check_violation then null; end;
end $$;
select create_success_story('00000000-0000-0000-0000-00000005e002', 'Stronger at 50', '{lift,workouts,made_up}');
do $$ begin
  assert (select shown from success_stories) = '{lift,workouts}', 'only real numbers can be shown';
  begin perform create_success_story('00000000-0000-0000-0000-00000005e002', 'Again', '{lift}'); assert false, 'one ask at a time'; exception when unique_violation then null; end;
  update success_stories set status = 'approved';
  assert (select status from success_stories) = 'asked', 'coach cannot approve for the client';
end $$;
set role anon;
do $$ begin
  assert jsonb_array_length(public_coach_stories('story-coach')) = 0, 'nothing public until the client says yes';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000005e003');
do $$ begin
  assert (select count(*) from success_stories) = 0, 'other clients see no stories';
  begin perform answer_success_story((select id from success_stories limit 1), true); exception when others then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000005e002');
select answer_success_story((select id from success_stories limit 1), true, 'Best decision I made', false);
set role anon;
do $$ declare s jsonb := public_coach_stories('story-coach') -> 0; begin
  assert s ->> 'quote' = 'Best decision I made', 'quote shows';
  assert s -> 'name' = 'null'::jsonb or s ->> 'name' is null, 'no name unless the client allows it';
  assert (s -> 'numbers') ? 'lift' and not ((s -> 'numbers') ? 'weight'), 'only the chosen numbers are public';
end $$;
-- starter plan
reset role;
insert into programme_listings (id, coach_id, title, weeks, days, status, price_pence) values
  ('5e000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000005e001', 'Strong start', 1, '[{"week":1,"dayIndex":0}]', 'live', 0),
  ('5e000000-0000-0000-0000-00000000aa02', '00000000-0000-0000-0000-00000005e001', 'Paid block', 4, '[{"week":1,"dayIndex":0}]', 'live', 4900);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000005e001');
update coach_pages set starter_id = '5e000000-0000-0000-0000-00000000aa02', income_goal_pence = 400000 where coach_id = auth.uid();
set role anon;
do $$ begin
  assert (select count(*) from public_coach_starter('story-coach')) = 0, 'a paid programme is never the free starter';
  begin perform request_starter('story-coach', 'Ann', 'ann@example.com'); assert false, 'no free plan set'; exception when no_data_found then null; end;
end $$;
reset role;
update coach_pages set starter_id = '5e000000-0000-0000-0000-00000000aa01' where coach_id = '00000000-0000-0000-0000-00000005e001';
set role anon;
select request_starter('story-coach', 'Ann Lee', 'Ann@Example.com', 'Get stronger');
do $$ begin
  assert (select title from public_coach_starter('story-coach')) = 'Strong start', 'starter shows';
  begin perform request_starter('story-coach', 'Ann Lee', 'ann@example.com'); assert false, 'asked once'; exception when unique_violation then null; end;
end $$;
reset role;
do $$ begin
  assert (select follow_up from join_requests where email = 'ann@example.com') = current_date + 7, 'follow-up on day 7';
  assert (select source from join_requests where email = 'ann@example.com') = 'starter', 'tagged as starter';
end $$;


-- money owed: packs to pay later, monthly fee ticks
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000f001'),('00000000-0000-0000-0000-00000000f002'),('00000000-0000-0000-0000-00000000f003');
insert into profiles values ('00000000-0000-0000-0000-00000000f001','coach','Fee Coach'),('00000000-0000-0000-0000-00000000f002','client','Fee Client'),('00000000-0000-0000-0000-00000000f003','client','Not Theirs');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f001');
insert into session_packs (coach_id, client_id, sessions, price_pence, paid_via, paid_at) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', 5, 20000, 'cash', null);
insert into session_packs (coach_id, client_id, sessions, price_pence, paid_via) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', 5, 20000, 'cash');
insert into fee_payments (coach_id, client_id, month, amount_pence) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', date_trunc('month', now())::date, 15000);
do $$ begin
  assert (select count(*) from session_packs where coach_id = auth.uid() and paid_at is null) = 1, 'a pack can be left to pay';
  assert (select count(*) from session_packs where coach_id = auth.uid() and paid_at is not null) = 1, 'new packs are paid by default';
  begin insert into fee_payments (coach_id, client_id, month, amount_pence) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', date_trunc('month', now())::date, 15000); assert false, 'one tick per month'; exception when unique_violation then null; end;
  begin insert into fee_payments (coach_id, client_id, month, amount_pence) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f003', date_trunc('month', now())::date, 15000); assert false, 'only own clients'; exception when insufficient_privilege then null; end;
  begin insert into fee_payments (coach_id, client_id, month, amount_pence) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', '2026-11-15', 15000); assert false, 'month is the 1st'; exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000f002');
do $$ begin
  assert (select count(*) from fee_payments) = 1, 'client sees own fee ticks';
  begin insert into fee_payments (coach_id, client_id, month, amount_pence) values ('00000000-0000-0000-0000-00000000f001','00000000-0000-0000-0000-00000000f002', '2026-01-01', 1); assert false, 'client cannot mark themselves paid'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
do $$ begin
  assert (select count(*) from fee_payments) = 0, 'rival sees no fee ticks';
end $$;
reset role;

-- exercise library: a trainer's own exercises and saved movements stay private to them (and their clients)
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000e001'),('00000000-0000-0000-0000-00000000e002'),('00000000-0000-0000-0000-00000000e003');
insert into profiles values ('00000000-0000-0000-0000-00000000e001','coach','Lib Coach'),('00000000-0000-0000-0000-00000000e002','client','Lib Client'),('00000000-0000-0000-0000-00000000e003','coach','Lib Rival');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000e002');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e001');
insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, youtube_id)
  values ('00000000-0000-0000-0000-00000000e001', 'Kamal Landmine Twist', 'core', 'Core', 'Landmine', 'youtube', 'dQw4w9WgXcQ');
insert into coach_saved_exercises (coach_id, exercise_id) values ('00000000-0000-0000-0000-00000000e001', 1);
do $$ begin
  assert (select min(id) from exercises where owner_coach_id is not null) > 100000, 'trainer exercises get ids above the APEX range';
  assert (select count(*) from coach_saved_exercises) = 1, 'coach sees own saved';
  begin insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source) values ('00000000-0000-0000-0000-00000000e003', 'Not mine', 'core', 'Core', 'Box', 'custom'); assert false, 'cannot write as another coach'; exception when insufficient_privilege then null; end;
  begin insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source) values ('00000000-0000-0000-0000-00000000e001', 'Fake APEX', 'core', 'Core', 'Box', 'apex'); assert false, 'own exercise is never apex'; exception when check_violation then null; end;
  begin insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, youtube_id) values ('00000000-0000-0000-0000-00000000e001', 'Bad link', 'core', 'Core', 'Box', 'youtube', 'nope'); assert false, 'youtube id checked'; exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e002');
do $$ begin
  assert (select count(*) from exercises where name = 'Kamal Landmine Twist') = 1, 'client reads own coach exercise';
  assert (select count(*) from coach_saved_exercises) = 0, 'client does not see coach saved list';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e003');
do $$ begin
  assert (select count(*) from exercises where name = 'Kamal Landmine Twist') = 0, 'rival cannot see another coach exercise';
  assert (select count(*) from coach_saved_exercises) = 0, 'rival sees no saved list';
  update exercises set name = 'Stolen' where name = 'Kamal Landmine Twist';
end $$;
reset role;
do $$ begin
  assert (select count(*) from exercises where name = 'Kamal Landmine Twist') = 1, 'rival cannot rename it';
end $$;

-- exercise videos: own folder only; the trainer's clients can watch; quota of 5 GB
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e001');
insert into storage.objects (bucket_id, name) values ('exercise-videos', '00000000-0000-0000-0000-00000000e001/clip.mp4');
update exercises set source = 'upload', video_path = '00000000-0000-0000-0000-00000000e001/clip.mp4', poster_path = '00000000-0000-0000-0000-00000000e001/clip.jpg', video_seconds = 30, video_bytes = 20000000, youtube_id = null
  where name = 'Kamal Landmine Twist';
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('exercise-videos', '00000000-0000-0000-0000-00000000e003/sneaky.mp4'); assert false, 'upload only to own folder'; exception when insufficient_privilege then null; end;
  begin insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, video_path, video_seconds, video_bytes) values ('00000000-0000-0000-0000-00000000e001', 'Elsewhere', 'core', 'Core', 'Box', 'upload', '00000000-0000-0000-0000-00000000e003/x.mp4', 30, 1000); assert false, 'video path must be in own folder'; exception when check_violation then null; end;
end $$;
reset role;
-- fill the quota to just under 5 GB with existing rows, then one more clip must be refused
insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, video_path, video_seconds, video_bytes)
  select '00000000-0000-0000-0000-00000000e001', 'Filler ' || g, 'core', 'Core', 'Box', 'upload', '00000000-0000-0000-0000-00000000e001/f' || g || '.mp4', 30, 104857600 from generate_series(1, 51) g;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e001');
do $$ begin
  begin insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, video_path, video_seconds, video_bytes) values ('00000000-0000-0000-0000-00000000e001', 'One too many', 'core', 'Core', 'Box', 'upload', '00000000-0000-0000-0000-00000000e001/over.mp4', 30, 104857600); assert false, 'quota enforced'; exception when check_violation then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e002');
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'exercise-videos') = 1, 'client can watch own coach videos';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e003');
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'exercise-videos') = 0, 'rival cannot see another coach videos';
end $$;
reset role;

-- exercise folders: private to the trainer; only APEX or own exercises; deleting a folder keeps the exercises
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e001');
insert into coach_exercise_folders (id, coach_id, name, position) values ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-00000000e001', 'Warm-ups', 1);
insert into coach_exercise_filed (coach_id, exercise_id, folder_id) values ('00000000-0000-0000-0000-00000000e001', 1, '00000000-0000-0000-0000-0000000f0001');
insert into coach_exercise_filed (coach_id, exercise_id, folder_id)
  select '00000000-0000-0000-0000-00000000e001', id, '00000000-0000-0000-0000-0000000f0001' from exercises where name = 'Kamal Landmine Twist';
do $$ begin
  assert (select count(*) from coach_exercise_filed) = 2, 'coach files APEX and own exercises';
  begin insert into coach_exercise_folders (coach_id, name) values ('00000000-0000-0000-0000-00000000e001', ' warm-UPS'); assert false, 'folder names are unique per trainer'; exception when unique_violation then null; end;
  begin insert into coach_exercise_folders (coach_id, name) values ('00000000-0000-0000-0000-00000000e003', 'Not mine'); assert false, 'cannot make a folder for another coach'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e003');
insert into coach_exercise_folders (id, coach_id, name) values ('00000000-0000-0000-0000-0000000f0003', '00000000-0000-0000-0000-00000000e003', 'Warm-ups');
do $$ begin
  assert (select count(*) from coach_exercise_folders) = 1, 'rival sees only own folders';
  assert (select count(*) from coach_exercise_filed) = 0, 'rival sees no filing';
  begin insert into coach_exercise_filed (coach_id, exercise_id, folder_id) values ('00000000-0000-0000-0000-00000000e003', 1, '00000000-0000-0000-0000-0000000f0001'); assert false, 'cannot file into another coach folder'; exception when foreign_key_violation or insufficient_privilege then null; end;
  begin insert into coach_exercise_filed (coach_id, exercise_id, folder_id) select '00000000-0000-0000-0000-00000000e003', id, '00000000-0000-0000-0000-0000000f0003' from exercises where owner_coach_id = '00000000-0000-0000-0000-00000000e001' limit 1; assert (select count(*) from coach_exercise_filed) = 0, 'cannot file another coach exercise'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e002');
do $$ begin
  assert (select count(*) from coach_exercise_folders) = 0, 'client does not see coach folders';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e001');
delete from coach_exercise_folders where name = 'Warm-ups';
do $$ begin
  assert (select count(*) from coach_exercise_filed) = 0, 'deleting a folder unfiles its exercises';
  assert (select count(*) from exercises where name = 'Kamal Landmine Twist') = 1, 'the exercise stays';
end $$;
reset role;

-- trainer brand: own brand, else the gym owner's; seen by the trainer, their clients and their gym, nobody else
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000b4a001'),('00000000-0000-0000-0000-000000b4a002'),('00000000-0000-0000-0000-000000b4a003'),('00000000-0000-0000-0000-000000b4a004'),('00000000-0000-0000-0000-000000b4a005');
insert into profiles values ('00000000-0000-0000-0000-000000b4a001','coach','Brand Owner'),('00000000-0000-0000-0000-000000b4a002','coach','Brand Trainer'),('00000000-0000-0000-0000-000000b4a003','client','Brand Client'),('00000000-0000-0000-0000-000000b4a004','coach','Brand Outsider'),('00000000-0000-0000-0000-000000b4a005','client','Brand Outsider Client');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-000000b4a002','00000000-0000-0000-0000-000000b4a003'),('00000000-0000-0000-0000-000000b4a004','00000000-0000-0000-0000-000000b4a005');
insert into gyms (id, name, owner_id) values ('00000000-0000-0000-0000-000000b4a900', 'Brand Gym', '00000000-0000-0000-0000-000000b4a001');
insert into gym_members (gym_id, coach_id, role) values ('00000000-0000-0000-0000-000000b4a900','00000000-0000-0000-0000-000000b4a001','owner'),('00000000-0000-0000-0000-000000b4a900','00000000-0000-0000-0000-000000b4a002','trainer');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000b4a001');
insert into coach_brand (coach_id, business_name, accent, logo_path, shown) values ('00000000-0000-0000-0000-000000b4a001', 'Seafront Strength', 'royal', '00000000-0000-0000-0000-000000b4a001/logo-1.png', true);
insert into storage.objects (bucket_id, name) values ('coach-brand', '00000000-0000-0000-0000-000000b4a001/logo-1.png');
do $$ begin
  begin insert into coach_brand (coach_id, business_name) values ('00000000-0000-0000-0000-000000b4a004', 'Not mine'); assert false, 'brand only for yourself'; exception when insufficient_privilege then null; end;
  begin update coach_brand set accent = 'pink'; assert false, 'accent from the list'; exception when check_violation then null; end;
  begin update coach_brand set logo_path = '00000000-0000-0000-0000-000000b4a004/logo-1.png'; assert false, 'logo in own folder'; exception when check_violation then null; end;
  begin insert into storage.objects (bucket_id, name) values ('coach-brand', '00000000-0000-0000-0000-000000b4a004/logo-1.png'); assert false, 'upload logo only to own folder'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000b4a003');
do $$ begin
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a002')) = 1, 'client sees the gym brand of their trainer';
  assert (select from_gym and business_name = 'Seafront Strength' from public.brand_for_coach('00000000-0000-0000-0000-000000b4a002')), 'it is marked as the gym brand';
  assert (select count(*) from coach_brand) = 0, 'client cannot read the table directly';
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a004')) = 0, 'client cannot read another trainer brand';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000b4a002');
insert into coach_brand (coach_id, business_name, accent, shown) values ('00000000-0000-0000-0000-000000b4a002', 'Trainer Own', 'green', true);
do $$ begin
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a002')) = 2, 'trainer sees own and gym brand';
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a001')) = 1, 'gym trainer sees the owner brand';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000b4a005');
do $$ begin
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a001')) = 0, 'outsider client sees no gym brand';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000b4a004');
do $$ begin
  assert (select count(*) from public.brand_for_coach('00000000-0000-0000-0000-000000b4a002')) = 0, 'outsider trainer sees no brand';
end $$;
reset role;

-- gym exercise library: shared exercises readable by the gym and its trainers' clients; only the owner changes them
reset role;
insert into auth.users values ('000000b4-0000-0000-0000-0000000c0001'),('000000b4-0000-0000-0000-0000000c0002'),('000000b4-0000-0000-0000-0000000c0003'),('000000b4-0000-0000-0000-0000000c0004'),('000000b4-0000-0000-0000-0000000c0005');
insert into profiles values ('000000b4-0000-0000-0000-0000000c0001','coach','Team Owner'),('000000b4-0000-0000-0000-0000000c0002','coach','Team Trainer'),('000000b4-0000-0000-0000-0000000c0003','client','Team Client'),('000000b4-0000-0000-0000-0000000c0004','coach','Team Outsider'),('000000b4-0000-0000-0000-0000000c0005','client','Team Outsider Client');
insert into coach_clients (coach_id, client_id) values ('000000b4-0000-0000-0000-0000000c0002','000000b4-0000-0000-0000-0000000c0003'),('000000b4-0000-0000-0000-0000000c0004','000000b4-0000-0000-0000-0000000c0005');
insert into gyms (id, name, owner_id) values ('000000b4-0000-0000-0000-0000000c9000', 'Team Gym', '000000b4-0000-0000-0000-0000000c0001');
insert into gym_members (gym_id, coach_id, role) values ('000000b4-0000-0000-0000-0000000c9000','000000b4-0000-0000-0000-0000000c0001','owner'),('000000b4-0000-0000-0000-0000000c9000','000000b4-0000-0000-0000-0000000c0002','trainer');
set role authenticated;
select pg_temp.as_user('000000b4-0000-0000-0000-0000000c0001');
insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, visibility, video_path, video_seconds, video_bytes)
  values ('000000b4-0000-0000-0000-0000000c0001', 'Team Sled Push', 'carry', 'Full body', 'Sled', 'upload', 'team', '000000b4-0000-0000-0000-0000000c0001/sled.mp4', 20, 1000);
insert into exercises (owner_coach_id, name, pattern, body_area, equipment, source, visibility)
  values ('000000b4-0000-0000-0000-0000000c0001', 'Team Private Drill', 'core', 'Core', 'Box', 'custom', 'private');
insert into storage.objects (bucket_id, name) values ('exercise-videos', '000000b4-0000-0000-0000-0000000c0001/sled.mp4');
select pg_temp.as_user('000000b4-0000-0000-0000-0000000c0002');
do $$ begin
  assert (select count(*) from exercises where name = 'Team Sled Push') = 1, 'gym trainer reads a shared exercise';
  assert (select count(*) from exercises where name = 'Team Private Drill') = 0, 'gym trainer cannot read a private one';
  assert (select count(*) from storage.objects where name = '000000b4-0000-0000-0000-0000000c0001/sled.mp4') = 1, 'gym trainer can watch the shared clip';
  update exercises set name = 'Taken over' where name = 'Team Sled Push';
end $$;
select pg_temp.as_user('000000b4-0000-0000-0000-0000000c0003');
do $$ begin
  assert (select count(*) from exercises where name = 'Team Sled Push') = 1, 'client of a gym trainer reads it';
  assert (select count(*) from exercises where name = 'Team Private Drill') = 0, 'client cannot read the private one';
  assert (select count(*) from storage.objects where name = '000000b4-0000-0000-0000-0000000c0001/sled.mp4') = 1, 'client can watch the shared clip';
end $$;
select pg_temp.as_user('000000b4-0000-0000-0000-0000000c0004');
do $$ begin
  assert (select count(*) from exercises where name = 'Team Sled Push') = 0, 'outsider trainer cannot read it';
  assert (select count(*) from storage.objects where name = '000000b4-0000-0000-0000-0000000c0001/sled.mp4') = 0, 'outsider cannot watch it';
end $$;
select pg_temp.as_user('000000b4-0000-0000-0000-0000000c0005');
do $$ begin
  assert (select count(*) from exercises where name = 'Team Sled Push') = 0, 'outsider client cannot read it';
end $$;
reset role;
do $$ begin
  assert (select count(*) from exercises where name = 'Team Sled Push') = 1, 'only the owner can rename it';
end $$;

-- Journeys, tasks, measures, shelf and scheduled posts: a coach and client, plus a rival coach and their client.
insert into auth.users values ('00000000-0000-0000-0000-00000000e7c0'),('00000000-0000-0000-0000-00000000e7c1'),('00000000-0000-0000-0000-00000000e7d0'),('00000000-0000-0000-0000-00000000e7d1');
insert into profiles values ('00000000-0000-0000-0000-00000000e7c0','coach','Kamal Journey'),('00000000-0000-0000-0000-00000000e7c1','client','Priya Journey'),('00000000-0000-0000-0000-00000000e7d0','coach','Rival Journey'),('00000000-0000-0000-0000-00000000e7d1','client','Sam Journey');
insert into coach_clients (coach_id, client_id) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c1'),('00000000-0000-0000-0000-00000000e7d0','00000000-0000-0000-0000-00000000e7d1');

-- client tasks: the coach sets tasks for their own client, the client only ticks them, the rival sees nothing
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c0');
insert into client_tasks (id, coach_id, client_id, title, due_on) values ('00000000-0000-0000-0000-000000a7a001','00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c1','Send your photos', current_date + 2);
do $$ begin
  assert (select count(*) from client_tasks) = 1, 'coach sets a client task';
  begin
    insert into client_tasks (coach_id, client_id, title) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7d1','Not mine');
    raise exception 'coach set a task for a client that is not theirs';
  exception when insufficient_privilege then null; end;
end $$;
insert into coach_task_templates (coach_id, templates) values ('00000000-0000-0000-0000-00000000e7c0', '{"items":[{"id":"t1","title":"Photos","note":"","dueInDays":2}]}');
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c1');
update client_tasks set done_at = now();
do $$ begin
  assert (select done_at is not null from client_tasks), 'client ticks own task';
  begin
    update client_tasks set title = 'Changed';
    raise exception 'client changed the task title';
  exception when raise_exception then
    if sqlerrm not like 'Clients can only tick%' then raise; end if;
  end;
  begin
    insert into client_tasks (coach_id, client_id, title) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c1','Self-set');
    raise exception 'client set their own task';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from coach_task_templates) = 0, 'client cannot read task templates';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7d0');
do $$ begin
  assert (select count(*) from client_tasks) = 0, 'rival sees no tasks';
end $$;
reset role;

-- custom measures: the coach chooses them, the client logs values, the rival sees nothing
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c0');
insert into client_measures (client_id, measures) values ('00000000-0000-0000-0000-00000000e7c1','{"items":[{"id":"rhr","name":"Resting heart rate","unit":"bpm","better":"down"}]}');
do $$ begin
  begin
    insert into measure_entries (client_id, measure_id, day, value) values ('00000000-0000-0000-0000-00000000e7c1','rhr', current_date, 60);
    raise exception 'coach logged a value for the client';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c1');
insert into measure_entries (client_id, measure_id, day, value) values ('00000000-0000-0000-0000-00000000e7c1','rhr', current_date, 61);
update client_measures set measures = '{"items":[]}';
do $$ begin
  assert jsonb_array_length((select measures->'items' from client_measures)) = 1, 'client cannot change their measures';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c0');
do $$ begin
  assert (select value from measure_entries) = 61, 'coach reads the logged value';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7d0');
do $$ begin
  assert (select count(*) from measure_entries) = 0 and (select count(*) from client_measures) = 0, 'rival sees no measures';
end $$;
reset role;

-- session shelf: the coach's clients read it, only the coach writes it
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c0');
insert into coach_shelf (coach_id, sessions) values ('00000000-0000-0000-0000-00000000e7c0','{"items":[{"id":"x","title":"Hotel gym"}]}');
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c1');
update coach_shelf set sessions = '{"items":[]}';
do $$ begin
  assert jsonb_array_length((select sessions->'items' from coach_shelf)) = 1, 'client reads the shelf but cannot change it';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7d1');
do $$ begin
  assert (select count(*) from coach_shelf) = 0, 'another coach''s client cannot read the shelf';
end $$;
reset role;

-- journeys: due steps go out once, as messages and tasks, and only for the coach's own clients
insert into coach_journeys (id, coach_id, name, is_on, auto_new, steps, created_at) values
  ('00000000-0000-0000-0000-000000a7b001','00000000-0000-0000-0000-00000000e7c0','First two weeks', true, true,
   '[{"id":"s1","day":1,"kind":"message","text":"Welcome {first_name}! {coach}","note":"","dueInDays":null},{"id":"s2","day":1,"kind":"task","text":"Send your photos","note":"Front and side","dueInDays":2},{"id":"s3","day":5,"kind":"message","text":"Day five","note":"","dueInDays":null}]',
   now() - interval '30 days');
do $$
declare n int; m int;
begin
  n := public.run_journeys(((current_date + time '12:00') at time zone 'Europe/London'));
  assert n = 2, format('two day-1 steps sent, got %s', n);
  assert (select count(*) from journey_runs where client_id = '00000000-0000-0000-0000-00000000e7c1') = 1, 'new client put on the journey';
  assert (select count(*) from client_tasks where source = 'journey' and title = 'Send your photos') = 1, 'journey task given';
  assert exists (select 1 from messages where body like 'Welcome %' and client_id = '00000000-0000-0000-0000-00000000e7c1'), 'journey message sent';
  m := public.run_journeys(((current_date + time '13:00') at time zone 'Europe/London'));
  assert m = 0, 'nothing sent twice';
  assert (select count(*) from journey_runs where client_id = '00000000-0000-0000-0000-00000000e7d1') = 0, 'rival''s client not put on the journey';
end $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7d0');
do $$ begin
  assert (select count(*) from coach_journeys) = 0 and (select count(*) from journey_runs) = 0, 'rival sees no journeys';
end $$;
reset role;

-- scheduled team posts: the coach can post ahead; clients don't see it until then and can't post ahead
insert into team_members (coach_id, client_id) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c1') on conflict do nothing;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c0');
insert into team_posts (coach_id, author_id, kind, title, created_at) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c0','note','Monday plan', now() + interval '2 days');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000e7c0') where title = 'Monday plan') = 1, 'coach sees own scheduled post';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000e7c1');
do $$ begin
  assert (select count(*) from public.team_feed('00000000-0000-0000-0000-00000000e7c0') where title = 'Monday plan') = 0, 'client does not see it early';
  assert (select count(*) from team_posts where title = 'Monday plan') = 0, 'not even by reading the table';
  begin
    insert into team_posts (coach_id, author_id, kind, title, created_at) values ('00000000-0000-0000-0000-00000000e7c0','00000000-0000-0000-0000-00000000e7c1','note','Future me', now() + interval '2 days');
    raise exception 'client posted ahead';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
