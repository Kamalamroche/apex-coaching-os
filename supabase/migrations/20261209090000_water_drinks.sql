-- Drinks on the water tracker: each log says what was drunk (water, coffee, juice...), so Dash fills in that drink's colour.
-- Missing or 'water' means water. Safe to run more than once. Needs 20261108090000_water.sql first.
alter table public.water_entries add column if not exists drink text not null default 'water';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'water_entries_drink_check') then
    alter table public.water_entries add constraint water_entries_drink_check
      check (drink in ('water', 'sparkling', 'tea', 'coffee', 'juice', 'soda', 'milk', 'sports'));
  end if;
end $$;
