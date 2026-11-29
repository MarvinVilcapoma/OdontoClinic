-- OdontoClinic — el rol de un usuario nuevo sale de app_metadata (solo lo escribe el servidor)
-- Ejecutar después de 20261128040000_centro.sql
--
-- Antes se leía de user_metadata, que cualquiera puede enviar al registrarse con la clave pública:
-- alguien podía crearse una cuenta de administrador directamente en Supabase Auth.

create or replace function public.crear_operador()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_usuario text := lower(nullif(new.raw_user_meta_data ->> 'usuario', ''));
  v_rol     text := new.raw_app_meta_data ->> 'rol';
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
    case when v_rol in ('operador', 'docente', 'admin') then v_rol else 'operador' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Si alguien ya se dio un rol desde user_metadata sin pasar por la API, vuelve a operador
-- (se respetan los roles asignados por la API, que ahora van en app_metadata).
update public.operadores o
set rol = 'operador'
from auth.users u
where u.id = o.id
  and o.rol <> 'operador'
  and coalesce(u.raw_app_meta_data ->> 'rol', '') <> o.rol
  and (u.raw_user_meta_data ->> 'rol') = o.rol;

-- Superadministradora del sistema.
update public.operadores set rol = 'admin', activo = true where usuario = 'mariela.llaque';
