-- =====================================================================
-- Portafolio · esquema de base de datos para Supabase
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run.
-- Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Administradores ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Es admin solo si está en la tabla admins Y entró con doble verificación (código de la app, nivel aal2).
-- Así, aunque alguien obtenga la contraseña, sin el código no puede leer ni cambiar nada.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- ---------- Categorías y etiquetas (filtros del portafolio) ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_es text not null check (char_length(name_es) between 1 and 60),
  name_en text not null check (char_length(name_en) between 1 and 60),
  desc_es text not null default '' check (char_length(desc_es) <= 200),
  desc_en text not null default '' check (char_length(desc_en) <= 200),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_es text not null check (char_length(name_es) between 1 and 40),
  name_en text not null check (char_length(name_en) between 1 and 40),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- Proyectos y piezas ----------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null default 'proyecto' check (kind in ('proyecto', 'pieza')),
  category_id uuid references public.categories (id) on delete set null,
  title_es text not null check (char_length(title_es) between 1 and 120),
  title_en text not null check (char_length(title_en) between 1 and 120),
  summary_es text not null default '',
  summary_en text not null default '',
  client text not null default '',
  year text not null default '',
  role_es text not null default '',
  role_en text not null default '',
  deliverables_es text not null default '',
  deliverables_en text not null default '',
  brief_es text not null default '',
  brief_en text not null default '',
  done_es text not null default '',
  done_en text not null default '',
  after_es text not null default '',
  after_en text not null default '',
  cover_url text not null default '',
  cover_path text not null default '',
  video_url text not null default '',
  featured boolean not null default false,
  published boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

create table if not exists public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  url text not null,
  path text not null default '',
  layout text not null default 'full',
  alt_es text not null default '',
  alt_en text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists project_images_project on public.project_images (project_id, sort);
alter table public.project_images drop constraint if exists project_images_layout_check;
alter table public.project_images add constraint project_images_layout_check
  check (layout in ('full', 'two-thirds', 'half', 'third', 'quarter'));

create table if not exists public.project_tags (
  project_id uuid not null references public.projects (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (project_id, tag_id)
);

-- ---------- Solicitudes de cotización ----------
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  phone text not null default '' check (char_length(phone) <= 40),
  service text not null default '' check (char_length(service) <= 80),
  timeline text not null default '' check (char_length(timeline) <= 80),
  budget text not null default '' check (char_length(budget) <= 120),
  details text not null check (char_length(details) between 1 and 5000),
  lang text not null default 'es' check (lang in ('es', 'en')),
  status text not null default 'nueva' check (status in ('nueva', 'revision', 'respondida', 'archivada')),
  notes text not null default ''
);
create index if not exists quotes_created on public.quotes (created_at desc);

-- ---------- Permisos (Row Level Security) ----------
alter table public.admins enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.projects enable row level security;
alter table public.project_images enable row level security;
alter table public.project_tags enable row level security;
alter table public.quotes enable row level security;

drop policy if exists "admins: ver el propio" on public.admins;
create policy "admins: ver el propio" on public.admins for select using (user_id = auth.uid());

drop policy if exists "categorias: lectura publica" on public.categories;
create policy "categorias: lectura publica" on public.categories for select using (true);
drop policy if exists "categorias: admin" on public.categories;
create policy "categorias: admin" on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "etiquetas: lectura publica" on public.tags;
create policy "etiquetas: lectura publica" on public.tags for select using (true);
drop policy if exists "etiquetas: admin" on public.tags;
create policy "etiquetas: admin" on public.tags for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "proyectos: publicados" on public.projects;
create policy "proyectos: publicados" on public.projects for select using (published or public.is_admin());
drop policy if exists "proyectos: admin" on public.projects;
create policy "proyectos: admin" on public.projects for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "imagenes: de publicados" on public.project_images;
create policy "imagenes: de publicados" on public.project_images for select using (
  exists (select 1 from public.projects p where p.id = project_id and (p.published or public.is_admin()))
);
drop policy if exists "imagenes: admin" on public.project_images;
create policy "imagenes: admin" on public.project_images for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "proyecto-etiquetas: de publicados" on public.project_tags;
create policy "proyecto-etiquetas: de publicados" on public.project_tags for select using (
  exists (select 1 from public.projects p where p.id = project_id and (p.published or public.is_admin()))
);
drop policy if exists "proyecto-etiquetas: admin" on public.project_tags;
create policy "proyecto-etiquetas: admin" on public.project_tags for all using (public.is_admin()) with check (public.is_admin());

-- Las solicitudes solo las ve y edita el admin. Se crean desde /api/cotizar (clave de servicio).
drop policy if exists "cotizaciones: admin" on public.quotes;
create policy "cotizaciones: admin" on public.quotes for all using (public.is_admin()) with check (public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.tags, public.projects, public.project_images, public.project_tags to anon, authenticated;
grant insert, update, delete on public.categories, public.tags, public.projects, public.project_images, public.project_tags to authenticated;
grant select, update, delete on public.quotes to authenticated;
grant select on public.admins to authenticated;
revoke all on public.quotes from anon;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- Stickers de la página de Inicio ----------
-- Hasta 4 visibles; el orden (sort) define la posición: 1 arriba-izq, 2 abajo-izq, 3 arriba-der, 4 abajo-der.
create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'imagen' check (kind in ('imagen', 'texto')),
  image_url text,
  image_path text,
  text_es text check (char_length(text_es) <= 40),
  text_en text check (char_length(text_en) <= 40),
  color text not null default 'naranja' check (color in ('naranja', 'crema', 'azul')),
  shape text not null default 'redondeado' check (shape in ('redondeado', 'circulo')),
  size text not null default 'm' check (size in ('s', 'm', 'l')),
  visible boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  check (kind <> 'imagen' or image_url is not null),
  check (kind <> 'texto' or (coalesce(text_es, '') <> '' and coalesce(text_en, '') <> ''))
);
alter table public.stickers enable row level security;
drop policy if exists "stickers: visibles" on public.stickers;
create policy "stickers: visibles" on public.stickers for select using (visible or public.is_admin());
drop policy if exists "stickers: admin" on public.stickers;
create policy "stickers: admin" on public.stickers for all using (public.is_admin()) with check (public.is_admin());
grant select on public.stickers to anon, authenticated;
grant insert, update, delete on public.stickers to authenticated;

-- ---------- Ajustes del sitio (link del currículum…) ----------
-- Pares clave → valor. cv_url: link del botón "Ver currículum" en Sobre mí (solo http/https).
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

-- ---------- Habilidades y herramientas (Sobre mí): logos de programas ----------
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

-- ---------- Imágenes (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portafolio', 'portafolio', true, 52428800, array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif', 'video/mp4', 'video/webm'])
on conflict (id) do update set public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "portafolio: admin sube" on storage.objects;
create policy "portafolio: admin sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'portafolio' and public.is_admin());
drop policy if exists "portafolio: admin edita" on storage.objects;
create policy "portafolio: admin edita" on storage.objects for update to authenticated
  using (bucket_id = 'portafolio' and public.is_admin());
drop policy if exists "portafolio: admin borra" on storage.objects;
create policy "portafolio: admin borra" on storage.objects for delete to authenticated
  using (bucket_id = 'portafolio' and public.is_admin());

-- ---------- Datos iniciales ----------
insert into public.categories (slug, name_es, name_en, desc_es, desc_en, sort) values
  ('branding', 'Branding', 'Branding', 'Identidades de marca completas.', 'Complete brand identities.', 1),
  ('grafico', 'Diseño Gráfico', 'Graphic Design', 'Piezas impresas y digitales.', 'Print and digital pieces.', 2),
  ('multimedia', 'Diseño Multimedia', 'Multimedia Design', 'Motion, video y contenido interactivo.', 'Motion, video and interactive content.', 3)
on conflict (slug) do nothing;

insert into public.tags (slug, name_es, name_en, sort) values
  ('logo', 'Logo', 'Logo', 1),
  ('identidad', 'Identidad Visual', 'Visual Identity', 2),
  ('packaging', 'Packaging', 'Packaging', 3),
  ('motion', 'Motion Graphics', 'Motion Graphics', 4),
  ('foto', 'Fotografía', 'Photography', 5),
  ('redes', 'Redes Sociales', 'Social Media', 6),
  ('video', 'Video', 'Video', 7)
on conflict (slug) do nothing;

-- =====================================================================
-- PASO FINAL (después de crear tu usuario en Authentication → Users):
-- cambia el correo y ejecuta solo esta línea para darle acceso al panel.
--
-- insert into public.admins (user_id) select id from auth.users where email = 'leevieart@gmail.com' on conflict do nothing;
-- =====================================================================
