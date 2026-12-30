-- =============================================================================
-- LogKegiatan — Supabase Database Schema, RLS Policies & Storage Bucket Setup
-- =============================================================================
-- Cara pakai:
-- 1. Buka Supabase Dashboard -> SQL Editor -> New Query.
-- 2. Paste seluruh isi file ini, lalu klik Run.
-- 3. Buat akun Developer di Authentication -> Users (Add user).
-- 4. Set role akun Developer Anda secara manual via SQL:
--      update public.profiles
--      set role = 'developer', username = 'devadmin', full_name = 'Administrator'
--      where email = 'GANTI_DENGAN_EMAIL_DEVELOPER_ANDA';
-- 5. Jangan pernah menuliskan email/password Developer di kode sumber frontend.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tabel profiles (terhubung ke auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  username text unique,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'developer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_username_lower
  on public.profiles (lower(username));

-- Helper SECURITY DEFINER untuk menghindari rekursi RLS saat cek role Developer
create or replace function public.is_developer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'developer'
  );
$$;

revoke all on function public.is_developer() from public;
grant execute on function public.is_developer() to authenticated;

-- Trigger otomatis membuat baris profiles saat user baru dibuat di Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_full_name text;
begin
  v_username := nullif(trim(coalesce(new.raw_user_meta_data ->> 'username', '')), '');
  v_full_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, email, username, full_name, role)
  values (
    new.id,
    lower(new.email),
    case when v_username is not null then lower(v_username) else null end,
    v_full_name,
    'user'
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RPC aman untuk lookup email dari username saat Login (hanya mengembalikan 1 email)
create or replace function public.resolve_login_email(p_username text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_email text;
begin
  v_clean := lower(trim(coalesce(p_username, '')));
  if v_clean = '' or length(v_clean) > 100 then
    return null;
  end if;

  select email into v_email
  from public.profiles
  where lower(username) = v_clean
  limit 1;

  return v_email;
end;
$$;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- Proteksi kolom role agar user biasa tidak bisa menaikkan role sendiri
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role and not public.is_developer() then
    raise exception 'Hanya akun Developer yang dapat mengubah role pengguna.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_escalation();

alter table public.profiles enable row level security;

drop policy if exists "Profiles select own or developer" on public.profiles;
create policy "Profiles select own or developer"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_developer());

drop policy if exists "Profiles update own or developer" on public.profiles;
create policy "Profiles update own or developer"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_developer())
  with check (id = auth.uid() or public.is_developer());

-- -----------------------------------------------------------------------------
-- 2. Tabel activities_master (Daftar Master Kegiatan global)
-- -----------------------------------------------------------------------------
create table if not exists public.activities_master (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_activities_master_name_lower
  on public.activities_master (lower(trim(name)));

alter table public.activities_master enable row level security;

drop policy if exists "Master select authenticated" on public.activities_master;
create policy "Master select authenticated"
  on public.activities_master for select
  to authenticated
  using (true);

drop policy if exists "Master insert authenticated" on public.activities_master;
create policy "Master insert authenticated"
  on public.activities_master for insert
  to authenticated
  with check (auth.uid() is not null);

drop policy if exists "Master update developer only" on public.activities_master;
create policy "Master update developer only"
  on public.activities_master for update
  to authenticated
  using (public.is_developer())
  with check (public.is_developer());

drop policy if exists "Master delete developer only" on public.activities_master;
create policy "Master delete developer only"
  on public.activities_master for delete
  to authenticated
  using (public.is_developer());

-- Seed contoh Master Kegiatan awal (opsional, aman dijalankan berulang)
insert into public.activities_master (name)
values
  ('Briefing Pagi Tim'),
  ('Rapat Koordinasi Mingguan'),
  ('Inspeksi Panel & Fasilitas'),
  ('Penataan Arsip Administrasi'),
  ('Evaluasi Kinerja Bulanan')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 3. Tabel activity_logs (Laporan kegiatan + lokasi GPS + metadata foto)
-- -----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  activity_id uuid references public.activities_master(id) on delete set null,
  activity_name text not null check (length(trim(activity_name)) > 0),
  description text not null check (length(trim(description)) >= 5),
  -- Metadata foto terstruktur: [{ id, url, path, capturedAtWib, capturedAtIso, stampedActivityName, width, height, sizeBytes }]
  photo_urls jsonb not null default '[]'::jsonb,
  -- Kolom lokasi GPS / manual (nullable agar data lama tetap kompatibel)
  lat double precision,
  lng double precision,
  accuracy double precision,
  location_label text,
  location_source text not null default 'unavailable'
    check (location_source in ('gps', 'manual', 'unavailable')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create index if not exists idx_activity_logs_user_created
  on public.activity_logs (user_id, created_at desc);

create index if not exists idx_activity_logs_created
  on public.activity_logs (created_at desc);

alter table public.activity_logs enable row level security;

drop policy if exists "Logs select own or developer" on public.activity_logs;
create policy "Logs select own or developer"
  on public.activity_logs for select
  to authenticated
  using (user_id = auth.uid() or public.is_developer());

drop policy if exists "Logs insert own or developer" on public.activity_logs;
create policy "Logs insert own or developer"
  on public.activity_logs for insert
  to authenticated
  with check (user_id = auth.uid() or public.is_developer());

drop policy if exists "Logs update own or developer" on public.activity_logs;
create policy "Logs update own or developer"
  on public.activity_logs for update
  to authenticated
  using (user_id = auth.uid() or public.is_developer())
  with check (user_id = auth.uid() or public.is_developer());

drop policy if exists "Logs delete own or developer" on public.activity_logs;
create policy "Logs delete own or developer"
  on public.activity_logs for delete
  to authenticated
  using (user_id = auth.uid() or public.is_developer());

-- -----------------------------------------------------------------------------
-- 4. Storage Bucket: activity-photos & Kebijakan Akses
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'activity-photos',
  'activity-photos',
  true,
  5242880, -- maks 5 MB per foto (hasil kompresi canvas biasanya ~80-250 KB)
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Membaca foto (diizinkan agar gambar tampil cepat pada preview & PDF cetak)
drop policy if exists "Activity photos public read" on storage.objects;
create policy "Activity photos public read"
  on storage.objects for select
  using (bucket_id = 'activity-photos');

-- Upload foto hanya ke folder UID sendiri (atau Developer)
drop policy if exists "Activity photos insert own folder" on storage.objects;
create policy "Activity photos insert own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'activity-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_developer()
    )
  );

-- Update foto hanya milik sendiri (atau Developer)
drop policy if exists "Activity photos update own folder" on storage.objects;
create policy "Activity photos update own folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'activity-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_developer()
    )
  );

-- Hapus foto hanya milik sendiri (atau Developer)
drop policy if exists "Activity photos delete own folder" on storage.objects;
create policy "Activity photos delete own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'activity-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_developer()
    )
  );
