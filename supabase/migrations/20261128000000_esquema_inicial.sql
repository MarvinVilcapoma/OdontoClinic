-- OdontoClinic — esquema inicial para Supabase (Postgres)
-- Ejecutar con `supabase db push` o pegando el archivo en el SQL Editor del proyecto.
--
-- Modelo de acceso:
--   * El frontend (Angular) usa Supabase solo para autenticación.
--   * Los datos se leen y escriben a través de la API .NET, que se conecta
--     con la cadena de conexión del proyecto (rol postgres, omite RLS).
--   * RLS queda activado en todas las tablas para que la clave pública
--     (anon / publishable) no pueda leer datos clínicos directamente.

-- ───────────────────────── Operadores (perfil de auth.users) ─────────────────────────
create table public.operadores (
  id              uuid primary key references auth.users (id) on delete cascade,
  nombre_completo text        not null default '',
  rol             text        not null default 'operador'
                  check (rol in ('operador', 'docente', 'admin')),
  creado_en       timestamptz not null default now()
);

comment on table public.operadores is 'Perfil del usuario que llena las historias (operador, docente o admin).';

-- ───────────────────────── Pacientes ─────────────────────────
create table public.pacientes (
  id               uuid primary key default gen_random_uuid(),
  apellidos        text,
  nombres          text,
  fecha_nacimiento date,
  sexo             char(1) check (sexo in ('M', 'F')),
  celular          text,
  correo           text,
  domicilio        text,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

create index pacientes_busqueda_idx on public.pacientes
  using gin (to_tsvector('spanish', coalesce(apellidos, '') || ' ' || coalesce(nombres, '')));

-- ───────────────────────── Historias clínicas ─────────────────────────
create table public.historias_clinicas (
  id              uuid primary key default gen_random_uuid(),
  numero          bigint generated always as identity unique,
  formato         text not null check (formato in ('adulto', 'nino')),
  tipo            text not null default 'integral' check (tipo in ('integral', 'especifico')),
  fecha_registro  date not null default current_date,
  hora_registro   time,
  paciente_id     uuid not null references public.pacientes (id) on delete restrict,
  operador_id     uuid not null references public.operadores (id) on delete restrict,
  operador_nombre text,
  estado          text not null default 'borrador' check (estado in ('borrador', 'completa')),
  seccion_actual  text,
  avance          smallint not null default 0 check (avance between 0 and 100),
  -- Respuestas del formato, por sección: { "filiacion": { "apellidos": "…" }, "odontograma": { … } }
  datos           jsonb not null default '{}'::jsonb,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  finalizada_en   timestamptz
);

create index historias_operador_idx on public.historias_clinicas (operador_id, actualizado_en desc);
create index historias_paciente_idx on public.historias_clinicas (paciente_id);
create index historias_estado_idx   on public.historias_clinicas (estado);

-- ───────────────────────── Triggers ─────────────────────────
create or replace function public.tocar_actualizado_en()
returns trigger language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

create trigger pacientes_actualizado
  before update on public.pacientes
  for each row execute function public.tocar_actualizado_en();

create trigger historias_actualizado
  before update on public.historias_clinicas
  for each row execute function public.tocar_actualizado_en();

-- Crea el perfil del operador al registrarse un usuario en Supabase Auth.
-- El nombre se toma de user_metadata.nombre (lo envía la pantalla de registro).
create or replace function public.crear_operador()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.operadores (id, nombre_completo)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nombre', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_operador();

-- ───────────────────────── Seguridad (RLS) ─────────────────────────
alter table public.operadores         enable row level security;
alter table public.pacientes          enable row level security;
alter table public.historias_clinicas enable row level security;

-- Cada usuario puede leer su propio perfil desde el cliente.
create policy "operador lee su perfil" on public.operadores
  for select to authenticated using (id = (select auth.uid()));

-- Pacientes e historias no tienen políticas para anon/authenticated:
-- solo la API (.NET) accede a ellos.
