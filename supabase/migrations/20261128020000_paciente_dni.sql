-- OdontoClinic — documento de identidad del paciente (evita pacientes duplicados)
-- Ejecutar después de 20261128010000_usuarios_firmas_archivos.sql

alter table public.pacientes add column dni text;

-- Un documento solo puede pertenecer a un paciente.
create unique index pacientes_dni_unico on public.pacientes (dni) where dni is not null;
