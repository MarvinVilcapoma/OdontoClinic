-- OdontoClinic — anotaciones dibujadas sobre el PDF (figuras, textos, cuadros de texto)
-- Ejecutar después de 20261128020000_paciente_dni.sql

create table public.anotaciones_pdf (
  historia_id    uuid primary key references public.historias_clinicas (id) on delete cascade,
  -- { "version": 1, "paginas": { "1": { "objetos": [ …Fabric.js… ] } } } en puntos PDF
  datos          jsonb not null default '{}'::jsonb,
  actualizado_por uuid references public.operadores (id) on delete set null,
  actualizado_en timestamptz not null default now()
);

alter table public.anotaciones_pdf enable row level security;
