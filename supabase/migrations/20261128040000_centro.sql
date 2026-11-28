-- OdontoClinic — datos del centro y logo que se imprime en el PDF
-- Ejecutar después de 20261128030000_anotaciones_pdf.sql

create table public.centro (
  id             smallint primary key default 1 check (id = 1),   -- una sola fila
  nombre         text not null default 'Centro odontológico',
  -- original: logo impreso en el formato · otro: logo subido (Storage centro/logo.*) · ninguno: sin logo
  logo           text not null default 'original' check (logo in ('original', 'otro', 'ninguno')),
  logo_ruta      text,
  logo_tipo      text,
  actualizado_en timestamptz not null default now()
);

insert into public.centro (id) values (1) on conflict do nothing;

alter table public.centro enable row level security;
