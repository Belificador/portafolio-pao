-- =====================================================================
-- Galería: más anchos de columna y videos.
-- Supabase → SQL Editor → New query → pegar todo → Run.
-- Se puede ejecutar más de una vez. No borra datos.
-- =====================================================================

-- Anchos: completo, dos tercios, mitad, un tercio y un cuarto
alter table public.project_images drop constraint if exists project_images_layout_check;
alter table public.project_images add constraint project_images_layout_check
  check (layout in ('full', 'two-thirds', 'half', 'third', 'quarter'));

-- Almacenamiento: admite videos MP4/WebM y archivos de hasta 50 MB
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif', 'video/mp4', 'video/webm']
where id = 'portafolio';
