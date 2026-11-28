-- OdontoClinic — usuarios con nombre de usuario, firmas y archivos (Supabase Storage)
-- Ejecutar después de 20261128000000_esquema_inicial.sql

-- ───────────────────────── Usuarios ─────────────────────────
alter table public.operadores
  add column usuario text,
  add column correo  text,
  add column activo  boolean not null default true;

-- Usuario: minúsculas, números, punto, guion y guion bajo (3 a 30 caracteres).
alter table public.operadores
  add constraint operadores_usuario_formato check (usuario ~ '^[a-z0-9._-]{3,30}$');

create unique index operadores_usuario_unico on public.operadores (usuario);

-- Rellena los perfiles existentes con su correo y un usuario derivado del correo.
update public.operadores o
set correo  = u.email,
    usuario = coalesce(o.usuario,
                       left(regexp_replace(lower(split_part(u.email, '@', 1)), '[^a-z0-9._-]', '', 'g'), 22)
                       || '.' || left(o.id::text, 6))
from auth.users u
where u.id = o.id;

-- El perfil se crea con usuario, nombre y rol enviados en user_metadata.
create or replace function public.crear_operador()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_usuario text := lower(nullif(new.raw_user_meta_data ->> 'usuario', ''));
begin
  if v_usuario is null or v_usuario !~ '^[a-z0-9._-]{3,30}$' then
    v_usuario := left(regexp_replace(lower(split_part(new.email, '@', 1)), '[^a-z0-9._-]', '', 'g'), 22)
                 || '.' || left(new.id::text, 6);
  end if;

  insert into public.operadores (id, nombre_completo, usuario, correo, rol)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(new.email, '@', 1)),
    v_usuario,
    new.email,
    case when new.raw_user_meta_data ->> 'rol' in ('operador', 'docente', 'admin')
         then new.raw_user_meta_data ->> 'rol' else 'operador' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ───────────────────────── Firmas ─────────────────────────
-- La imagen (PNG) vive en Storage: bucket "odontoclinic", ruta firmas/<historia>/<firmante>-<marca>.png
create table public.firmas (
  historia_id uuid not null references public.historias_clinicas (id) on delete cascade,
  firmante    text not null,           -- paciente | apoderado | operador | docente (según el formato)
  ruta        text not null,
  nombre      text,                    -- nombre de quien firma, impreso bajo la firma
  firmado_por uuid references public.operadores (id) on delete set null,
  firmado_en  timestamptz not null default now(),
  primary key (historia_id, firmante)
);

-- ───────────────────────── PDF archivados ─────────────────────────
-- Cada vez que una historia se finaliza (o el docente firma después) se guarda una versión del PDF.
create table public.documentos (
  id           uuid primary key default gen_random_uuid(),
  historia_id  uuid not null references public.historias_clinicas (id) on delete cascade,
  version      int  not null,
  ruta         text not null,
  tamano_bytes int  not null,
  generado_por uuid references public.operadores (id) on delete set null,
  generado_en  timestamptz not null default now(),
  unique (historia_id, version)
);

alter table public.firmas     enable row level security;
alter table public.documentos enable row level security;

-- ───────────────────────── Storage ─────────────────────────
-- Bucket privado: solo la API (con la clave secreta) lee y escribe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('odontoclinic', 'odontoclinic', false, 10485760, array['image/png', 'application/pdf'])
on conflict (id) do nothing;
