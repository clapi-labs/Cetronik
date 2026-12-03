-- Usuarios de base de datos con permisos mínimos para producción (#9).
--
--   cetronik_owner     dueño del esquema; SOLO para `prisma migrate deploy`. La API no lo usa.
--   cetronik_app       el que usa la API: leer y escribir datos, sin DDL ni acceso al historial de migraciones.
--   cetronik_readonly  consultas y reportes manuales; solo lectura.
--
-- Uso (como superusuario, sobre la base "cetronik"):
--   psql -v ON_ERROR_STOP=1 \
--        -v owner_pw="'...'" -v app_pw="'...'" -v ro_pw="'...'" -f db-roles.sql
-- Las contraseñas se generan con `openssl rand -base64 32` y se guardan en el gestor de secretos.
-- Es idempotente: correrlo de nuevo tras cada `prisma migrate deploy` deja los permisos al día.

SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE', r)
FROM unnest(ARRAY['cetronik_owner', 'cetronik_app', 'cetronik_readonly']) AS r
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) \gexec

ALTER ROLE cetronik_owner    PASSWORD :owner_pw;
ALTER ROLE cetronik_app      PASSWORD :app_pw CONNECTION LIMIT 30;
ALTER ROLE cetronik_readonly PASSWORD :ro_pw  CONNECTION LIMIT 5;

-- Nadie más se conecta ni crea objetos en public.
REVOKE ALL ON DATABASE cetronik FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE cetronik TO cetronik_owner, cetronik_app, cetronik_readonly;
ALTER SCHEMA public OWNER TO cetronik_owner;
GRANT USAGE ON SCHEMA public TO cetronik_app, cetronik_readonly;

-- Tablas que creen las migraciones futuras (las crea cetronik_owner).
ALTER DEFAULT PRIVILEGES FOR ROLE cetronik_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cetronik_app;
ALTER DEFAULT PRIVILEGES FOR ROLE cetronik_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO cetronik_app;
ALTER DEFAULT PRIVILEGES FOR ROLE cetronik_owner IN SCHEMA public GRANT SELECT ON TABLES TO cetronik_readonly;

-- Tablas que ya existen. Si las migraciones se corrieron antes con otro usuario, primero:
--   REASSIGN OWNED BY <usuario anterior> TO cetronik_owner;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cetronik_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cetronik_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO cetronik_readonly;

-- El historial de migraciones no es asunto de la app ni de los reportes.
SELECT 'REVOKE ALL ON TABLE public."_prisma_migrations" FROM cetronik_app, cetronik_readonly'
WHERE to_regclass('public."_prisma_migrations"') IS NOT NULL \gexec

-- pg-boss (cola de trabajos) crea sus tablas en su propio esquema al arrancar: ese esquema es de la app.
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION cetronik_app;
