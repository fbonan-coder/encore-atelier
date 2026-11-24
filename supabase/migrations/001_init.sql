-- Encore · L'atelier : database schema (Supabase / Postgres)
-- Run once in the Supabase SQL editor, or with `supabase db push`.
--
-- profiles   one row per account; role 'staff' (the atelier: admin, catalogue, all projects) or 'client'
-- designs    the shop catalogue: garments, pieces (patches) and brooches; images in the public bucket "catalog"
-- settings   shop details ('shop') and the referential of materials, techniques, rules… ('referential')
-- records    each user's own data: store 'dressing' (their garments), 'aiPieces', 'projects';
--            data is the JSON the app keeps, images inside it are files of the private bucket "private"

-- ---------- profiles & roles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'client' check (role in ('staff', 'client')),
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff');
$$;

-- every new account gets a profile; the very first account of the project becomes staff
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (
    new.id,
    new.email,
    case when exists (select 1 from public.profiles where role = 'staff') then 'client' else 'staff' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
drop policy if exists "profiles: read own or staff" on public.profiles;
create policy "profiles: read own or staff" on public.profiles
  for select using (id = auth.uid() or public.is_staff());
drop policy if exists "profiles: staff manage roles" on public.profiles;
create policy "profiles: staff manage roles" on public.profiles
  for update using (public.is_staff()) with check (public.is_staff());

-- ---------- catalogue ----------
create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('garments', 'parts', 'pins')),
  name text not null default '',
  section text not null default '',          -- group shown in the palettes, e.g. "Nature / Fleurs"
  hidden boolean not null default false,     -- hidden in the atelier, kept in the catalogue
  cut boolean not null default false,        -- image was cut out on a white background
  image_path text,                           -- path in the bucket "catalog"
  info jsonb not null default '{}'::jsonb,   -- reference, prix, stock, pose, delai, largeur, description,
                                             -- nom_en, technique, univers, zones, valide, compo…
  details jsonb,                             -- garments: materials, lining, buttons, calibration…
  w integer,                                 -- garments: photo size in pixels
  h integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists designs_kind_idx on public.designs (kind);

alter table public.designs enable row level security;
drop policy if exists "designs: everyone signed in reads" on public.designs;
create policy "designs: everyone signed in reads" on public.designs
  for select using (auth.role() = 'authenticated');
drop policy if exists "designs: staff writes" on public.designs;
create policy "designs: staff writes" on public.designs
  for all using (public.is_staff()) with check (public.is_staff());

-- ---------- settings ----------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "settings: everyone signed in reads" on public.settings;
create policy "settings: everyone signed in reads" on public.settings
  for select using (auth.role() = 'authenticated');
drop policy if exists "settings: staff writes" on public.settings;
create policy "settings: staff writes" on public.settings
  for all using (public.is_staff()) with check (public.is_staff());

-- ---------- per-user records ----------
create table if not exists public.records (
  store text not null check (store in ('dressing', 'aiPieces', 'projects')),
  id text not null,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (store, id)
);
create index if not exists records_owner_idx on public.records (owner, store);

alter table public.records enable row level security;
drop policy if exists "records: owner or staff reads" on public.records;
create policy "records: owner or staff reads" on public.records
  for select using (owner = auth.uid() or public.is_staff());
drop policy if exists "records: owner inserts" on public.records;
create policy "records: owner inserts" on public.records
  for insert with check (owner = auth.uid());
-- staff update projects (status, artisan…) of every client
drop policy if exists "records: owner or staff updates" on public.records;
create policy "records: owner or staff updates" on public.records
  for update using (owner = auth.uid() or (public.is_staff() and store = 'projects'))
  with check (owner = auth.uid() or (public.is_staff() and store = 'projects'));
drop policy if exists "records: owner or staff deletes" on public.records;
create policy "records: owner or staff deletes" on public.records
  for delete using (owner = auth.uid() or (public.is_staff() and store = 'projects'));

-- ---------- storage ----------
insert into storage.buckets (id, name, public)
values ('catalog', 'catalog', true), ('private', 'private', false)
on conflict (id) do nothing;

-- catalog: public read (the app fetches images by URL), staff write
drop policy if exists "catalog: everyone reads" on storage.objects;
create policy "catalog: everyone reads" on storage.objects
  for select using (bucket_id = 'catalog');
drop policy if exists "catalog: staff writes" on storage.objects;
create policy "catalog: staff writes" on storage.objects
  for insert to authenticated with check (bucket_id = 'catalog' and public.is_staff());
drop policy if exists "catalog: staff updates" on storage.objects;
create policy "catalog: staff updates" on storage.objects
  for update to authenticated using (bucket_id = 'catalog' and public.is_staff());
drop policy if exists "catalog: staff deletes" on storage.objects;
create policy "catalog: staff deletes" on storage.objects
  for delete to authenticated using (bucket_id = 'catalog' and public.is_staff());

-- private: files under "<user id>/…"; staff also reach the clients' project files
drop policy if exists "private: owner or staff reads" on storage.objects;
create policy "private: owner or staff reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'private' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists "private: owner or staff writes" on storage.objects;
create policy "private: owner or staff writes" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'private' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists "private: owner or staff updates" on storage.objects;
create policy "private: owner or staff updates" on storage.objects
  for update to authenticated
  using (bucket_id = 'private' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists "private: owner deletes" on storage.objects;
create policy "private: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'private' and (storage.foldername(name))[1] = auth.uid()::text);
