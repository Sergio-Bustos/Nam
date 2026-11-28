-- Convierte usuarios en repartidor o administrador (cocina). Cambia los correos y ejecútalo.
-- Primero la persona debe haberse registrado en la app.
update public.profiles set role = 'admin'   where id = (select id from auth.users where email = 'TU_CORREO@gmail.com');
update public.profiles set role = 'courier' where id = (select id from auth.users where email = 'REPARTIDOR@gmail.com');
