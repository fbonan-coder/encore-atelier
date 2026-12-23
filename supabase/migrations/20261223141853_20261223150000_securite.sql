/*
# Encore · L'atelier — security

1. Prices and internal data
   - `settings` and `designs` are read directly by the atelier (staff) only.
   - Everyone else, signed in or not (guest mode), reads two functions: `public_settings()` and `public_catalog()`.
     They return what the app needs to show the catalogue and to compute the SAME estimate, without the margin,
     the hourly cost, the purchase costs or the list of artisans: the margin is folded into the rates.
     Hidden and not validated pieces are left out.
2. Projects
   - A client creates a project but can no longer change or delete it (price, status, files) once it is sent.
   - A new project always starts « à attribuer », without an artisan; at most 20 per client and per day.
3. Artificial intelligence
   - `ai_usage` counts the calls per account and per day; `ai_take()` (called by the Edge Function "openai")
     refuses a call over the limit. Limits: Administration → Réglages → Intelligence artificielle.

Replaces 002_guests.sql. Can be run again without risk.
*/

create or replace function public.jnum(v jsonb, d numeric)
returns numeric language sql immutable set search_path = public as $$
  select case
    when v is null then d
    when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric
    when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^-?[0-9]+([.][0-9]+)?$' then (v #>> '{}')::numeric
    else d
  end;
$$;

-- ---------- catalogue and settings: internal tables read by the atelier only ----------
drop policy if exists "designs: everyone signed in reads" on public.designs;
drop policy if exists "designs: everyone reads" on public.designs;
drop policy if exists "settings: everyone signed in reads" on public.settings;
drop policy if exists "settings: everyone reads" on public.settings;
-- (the policies "staff writes" are FOR ALL: they already let the atelier read)

-- margin as a factor, e.g. 1.35; 1 while the atelier has not saved its referential
create or replace function public.price_factor()
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select 1 + public.jnum(value #> '{settings,marge}', 35) / 100 from public.settings where key = 'referential'), 1);
$$;
revoke all on function public.price_factor() from public, anon, authenticated;

create or replace function public.public_settings()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  ref jsonb;
  shop jsonb;
  st jsonb;
  f numeric := public.price_factor();
  waste numeric;
begin
  select value into ref from public.settings where key = 'referential';
  select value into shop from public.settings where key = 'shop';
  if ref is not null then
    st := coalesce(ref -> 'settings', '{}'::jsonb);
    waste := 1 + public.jnum(st -> 'chute', 30) / 100;
    ref := ref || jsonb_build_object(
      'artisans', '[]'::jsonb,
      'settings', (st - 'iaImagesJour' - 'iaAnalysesJour' - 'iaImagesTotal') || jsonb_build_object(
        'taux', round(public.jnum(st -> 'taux', 45) * f, 4), 'marge', 0, 'chute', 0),
      'matieres', coalesce((
        select jsonb_agg(m || jsonb_build_object('cost', round(
          public.jnum(m -> 'cost', 0) * f * case when m ->> 'family' = 'tissu' then waste else 1 end, 6)) order by i)
        from jsonb_array_elements(case when jsonb_typeof(ref -> 'matieres') = 'array' then ref -> 'matieres' else '[]' end)
          with ordinality as x(m, i)), '[]'::jsonb));
  end if;
  if shop is not null and jsonb_typeof(shop -> 'tarif_pose_defaut') = 'number' then
    shop := shop || jsonb_build_object('tarif_pose_defaut', round(public.jnum(shop -> 'tarif_pose_defaut', 0) * f, 4));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('shop', shop)) ||
    case when ref is null then '{}'::jsonb else jsonb_build_object('referential', ref) end;
end;
$$;

create or replace function public.public_catalog()
returns setof jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(d) || jsonb_build_object('info',
    case when jsonb_typeof(d.info -> 'pose') = 'number'
      then d.info || jsonb_build_object('pose', round(public.jnum(d.info -> 'pose', 0) * public.price_factor(), 4))
      else d.info end)
  from public.designs d
  where not d.hidden and (d.kind = 'garments' or coalesce(d.info ->> 'valide', 'true') <> 'false')
  order by d.created_at;
$$;
revoke all on function public.public_settings() from public;
revoke all on function public.public_catalog() from public;
grant execute on function public.public_settings() to anon, authenticated;
grant execute on function public.public_catalog() to anon, authenticated;

-- images stay readable by their public URL; only the atelier can list the bucket
drop policy if exists "catalog: everyone reads" on storage.objects;
drop policy if exists "catalog: staff reads" on storage.objects;
create policy "catalog: staff reads" on storage.objects
  for select to authenticated using (bucket_id = 'catalog' and public.is_staff());

-- ---------- projects: sent once, then handled by the atelier ----------
drop policy if exists "records: owner or staff updates" on public.records;
create policy "records: owner or staff updates" on public.records
  for update using ((owner = auth.uid() and store <> 'projects') or (public.is_staff() and store = 'projects'))
  with check ((owner = auth.uid() and store <> 'projects') or (public.is_staff() and store = 'projects'));
drop policy if exists "records: owner or staff deletes" on public.records;
create policy "records: owner or staff deletes" on public.records
  for delete using ((owner = auth.uid() and store <> 'projects') or (public.is_staff() and store = 'projects'));

create or replace function public.new_project()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if new.store <> 'projects' or auth.uid() is null or public.is_staff() then return new; end if;
  if (select count(*) from public.records
      where owner = auth.uid() and store = 'projects' and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Trop de projets envoyés aujourd’hui. Réessayez demain.';
  end if;
  new.created_at := now();
  new.data := new.data || jsonb_build_object(
    'status', 'a_attribuer', 'artisan', null, 'created', now_ms, 'updated', now_ms,
    'history', jsonb_build_array(jsonb_build_object('t', now_ms, 'status', 'a_attribuer', 'note', 'Projet envoyé')));
  return new;
end;
$$;
drop trigger if exists on_new_project on public.records;
create trigger on_new_project before insert on public.records
  for each row execute function public.new_project();

drop policy if exists "private: owner or staff updates" on storage.objects;
create policy "private: owner or staff updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'private' and (public.is_staff() or ((storage.foldername(name))[1] = auth.uid()::text
    and coalesce((storage.foldername(name))[2], '') <> 'projects')));
drop policy if exists "private: owner deletes" on storage.objects;
drop policy if exists "private: owner or staff deletes" on storage.objects;
create policy "private: owner or staff deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'private' and (
    ((storage.foldername(name))[1] = auth.uid()::text and coalesce((storage.foldername(name))[2], '') <> 'projects')
    or (public.is_staff() and (storage.foldername(name))[2] = 'projects')));

-- ---------- artificial intelligence: daily limits ----------
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  kind text not null check (kind in ('image', 'analyse')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.ai_usage enable row level security;
drop policy if exists "ai_usage: read own or staff" on public.ai_usage;
create policy "ai_usage: read own or staff" on public.ai_usage
  for select using (user_id = auth.uid() or public.is_staff());

-- counts p_n uses and returns null, or the reason of the refusal
create or replace function public.ai_take(p_kind text, p_n integer default 1)
returns text language plpgsql security definer set search_path = public as $$
declare
  st jsonb;
  mine integer;
  everyone integer;
  staff boolean := public.is_staff();
begin
  if auth.uid() is null then return 'Connexion nécessaire.'; end if;
  if p_kind not in ('image', 'analyse') or p_n is null or p_n < 1 or p_n > 4 then return 'Demande refusée.'; end if;
  perform pg_advisory_xact_lock(hashtext('ai_usage'));
  if not staff then
    select value -> 'settings' into st from public.settings where key = 'referential';
    select coalesce(sum(n), 0) into mine from public.ai_usage
      where user_id = auth.uid() and day = current_date and kind = p_kind;
    if mine + p_n > public.jnum(st -> case p_kind when 'image' then 'iaImagesJour' else 'iaAnalysesJour' end,
        case p_kind when 'image' then 10 else 20 end) then
      return 'Vous avez atteint la limite du jour pour l’intelligence artificielle. Elle sera de nouveau disponible demain.';
    end if;
    if p_kind = 'image' then
      select coalesce(sum(u.n), 0) into everyone from public.ai_usage u join public.profiles p on p.id = u.user_id
        where u.day = current_date and u.kind = 'image' and p.role = 'client';
      if everyone + p_n > public.jnum(st -> 'iaImagesTotal', 100) then
        return 'L’intelligence artificielle est très demandée aujourd’hui. Réessayez demain.';
      end if;
    end if;
  end if;
  insert into public.ai_usage (user_id, kind, n) values (auth.uid(), p_kind, p_n)
    on conflict (user_id, day, kind) do update set n = public.ai_usage.n + excluded.n;
  return null;
end;
$$;
revoke all on function public.ai_take(text, integer) from public, anon;
grant execute on function public.ai_take(text, integer) to authenticated;
