-- Encore · L'atelier — visitors without an account (guest mode)
-- The catalogue (designs) and the settings (shop, referential) can be read by anyone, so the app can be tried
-- before creating an account. Writing stays reserved to the atelier; dressings and projects stay private
-- (table records and bucket private are unchanged). The catalogue images were already public (bucket catalog).

drop policy if exists "designs: everyone signed in reads" on public.designs;
drop policy if exists "designs: everyone reads" on public.designs;
create policy "designs: everyone reads" on public.designs
  for select using (true);

drop policy if exists "settings: everyone signed in reads" on public.settings;
drop policy if exists "settings: everyone reads" on public.settings;
create policy "settings: everyone reads" on public.settings
  for select using (true);
