-- =====================================================================
-- Crea SOLO las tablas que necesita "Sobre mí": site_settings y skills.
-- Supabase → SQL Editor → New query → pegar todo → Run.
-- Requiere que ya exista public.is_admin() (la crea schema.sql).
-- Se puede ejecutar más de una vez.
-- =====================================================================

-- ---------- Ajustes del sitio (link del currículum…) ----------
create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  value text not null default '' check (char_length(value) <= 2000),
  updated_at timestamptz not null default now(),
  check (key <> 'cv_url' or value = '' or value ~* '^https?://[^\s]+$')
);
alter table public.site_settings enable row level security;
drop policy if exists "ajustes: lectura publica" on public.site_settings;
create policy "ajustes: lectura publica" on public.site_settings for select using (true);
drop policy if exists "ajustes: admin" on public.site_settings;
create policy "ajustes: admin" on public.site_settings for all using (public.is_admin()) with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- ---------- Habilidades y herramientas (logos de programas) ----------
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  image_url text not null,
  image_path text,
  visible boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.skills enable row level security;
drop policy if exists "habilidades: visibles" on public.skills;
create policy "habilidades: visibles" on public.skills for select using (visible or public.is_admin());
drop policy if exists "habilidades: admin" on public.skills;
create policy "habilidades: admin" on public.skills for all using (public.is_admin()) with check (public.is_admin());
grant select on public.skills to anon, authenticated;
grant insert, update, delete on public.skills to authenticated;

-- Avisa a la API de Supabase que hay tablas nuevas
notify pgrst, 'reload schema';
