-- OdontoClinic — esquema para MySQL 8.4 (equivalente a supabase/migrations, más usuarios, sesiones y archivos).
-- Se puede ejecutar varias veces: solo crea lo que falta.
--
--   mysql -u root -p < esquema.sql
--
-- Notas:
--   * Todo en utf8mb4 con intercalación sin distinción de mayúsculas ni tildes (búsquedas "Perez" = "Pérez").
--   * Fechas y horas en UTC: la API y la herramienta de migración fijan time_zone = '+00:00' al conectarse.
--   * Ya no hay Supabase Auth ni Storage: las contraseñas (bcrypt) van en operadores.clave_hash
--     y los archivos (firmas, logo, PDF) en la tabla archivos.

CREATE DATABASE IF NOT EXISTS odontoclinic
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE odontoclinic;

SET time_zone = '+00:00';

-- ───────────────────────── Operadores (usuarios del sistema) ─────────────────────────
CREATE TABLE IF NOT EXISTS operadores (
  id              CHAR(36)     NOT NULL,
  nombre_completo VARCHAR(200) NOT NULL DEFAULT '',
  usuario         VARCHAR(30)  NULL,
  correo          VARCHAR(255) NULL,
  rol             VARCHAR(10)  NOT NULL DEFAULT 'operador',
  activo          TINYINT(1)   NOT NULL DEFAULT 1,
  clave_hash      VARCHAR(100) NULL,
  creado_en       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY operadores_usuario_unico (usuario),
  UNIQUE KEY operadores_correo_unico (correo),
  CONSTRAINT operadores_rol CHECK (rol IN ('operador', 'docente', 'admin')),
  CONSTRAINT operadores_usuario_formato CHECK (usuario IS NULL OR usuario REGEXP '^[a-z0-9._-]{3,30}$')
) ENGINE = InnoDB;

-- ───────────────────────── Pacientes ─────────────────────────
CREATE TABLE IF NOT EXISTS pacientes (
  id               CHAR(36)     NOT NULL,
  apellidos        VARCHAR(255) NULL,
  nombres          VARCHAR(255) NULL,
  fecha_nacimiento DATE         NULL,
  sexo             CHAR(1)      NULL,
  celular          VARCHAR(50)  NULL,
  correo           VARCHAR(255) NULL,
  domicilio        TEXT         NULL,
  dni              VARCHAR(30)  NULL,
  creado_en        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  actualizado_en   DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY pacientes_dni_unico (dni),          -- varios NULL están permitidos
  KEY pacientes_nombre_idx (apellidos, nombres),
  CONSTRAINT pacientes_sexo CHECK (sexo IS NULL OR sexo IN ('M', 'F'))
) ENGINE = InnoDB;

-- ───────────────────────── Historias clínicas ─────────────────────────
CREATE TABLE IF NOT EXISTS historias_clinicas (
  id              CHAR(36)     NOT NULL,
  numero          BIGINT       NOT NULL AUTO_INCREMENT,
  formato         VARCHAR(10)  NOT NULL,
  tipo            VARCHAR(12)  NOT NULL DEFAULT 'integral',
  fecha_registro  DATE         NOT NULL DEFAULT (CURRENT_DATE),
  hora_registro   TIME         NULL,
  paciente_id     CHAR(36)     NOT NULL,
  operador_id     CHAR(36)     NOT NULL,
  operador_nombre VARCHAR(200) NULL,
  estado          VARCHAR(10)  NOT NULL DEFAULT 'borrador',
  seccion_actual  VARCHAR(80)  NULL,
  avance          SMALLINT     NOT NULL DEFAULT 0,
  -- Respuestas del formato, por sección: { "filiacion": { "apellidos": "…" }, "odontograma": { … } }
  datos           JSON         NOT NULL DEFAULT (JSON_OBJECT()),
  creado_en       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  actualizado_en  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  finalizada_en   DATETIME(6)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY historias_numero_unico (numero),
  KEY historias_operador_idx (operador_id, actualizado_en),
  KEY historias_paciente_idx (paciente_id),
  KEY historias_estado_idx (estado),
  CONSTRAINT historias_paciente_fk FOREIGN KEY (paciente_id) REFERENCES pacientes (id) ON DELETE RESTRICT,
  CONSTRAINT historias_operador_fk FOREIGN KEY (operador_id) REFERENCES operadores (id) ON DELETE RESTRICT,
  CONSTRAINT historias_formato CHECK (formato IN ('adulto', 'nino')),
  CONSTRAINT historias_tipo CHECK (tipo IN ('integral', 'especifico')),
  CONSTRAINT historias_estado CHECK (estado IN ('borrador', 'completa')),
  CONSTRAINT historias_avance CHECK (avance BETWEEN 0 AND 100)
) ENGINE = InnoDB;

-- ───────────────────────── Firmas (la imagen PNG está en archivos) ─────────────────────────
CREATE TABLE IF NOT EXISTS firmas (
  historia_id CHAR(36)     NOT NULL,
  firmante    VARCHAR(30)  NOT NULL,
  ruta        VARCHAR(300) NOT NULL,
  nombre      VARCHAR(200) NULL,
  firmado_por CHAR(36)     NULL,
  firmado_en  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (historia_id, firmante),
  CONSTRAINT firmas_historia_fk FOREIGN KEY (historia_id) REFERENCES historias_clinicas (id) ON DELETE CASCADE,
  CONSTRAINT firmas_operador_fk FOREIGN KEY (firmado_por) REFERENCES operadores (id) ON DELETE SET NULL
) ENGINE = InnoDB;

-- ───────────────────────── PDF archivados ─────────────────────────
CREATE TABLE IF NOT EXISTS documentos (
  id           CHAR(36)     NOT NULL,
  historia_id  CHAR(36)     NOT NULL,
  version      INT          NOT NULL,
  ruta         VARCHAR(300) NOT NULL,
  tamano_bytes INT          NOT NULL,
  generado_por CHAR(36)     NULL,
  generado_en  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY documentos_version_unica (historia_id, version),
  CONSTRAINT documentos_historia_fk FOREIGN KEY (historia_id) REFERENCES historias_clinicas (id) ON DELETE CASCADE,
  CONSTRAINT documentos_operador_fk FOREIGN KEY (generado_por) REFERENCES operadores (id) ON DELETE SET NULL
) ENGINE = InnoDB;

-- ───────────────────────── Anotaciones sobre el PDF ─────────────────────────
CREATE TABLE IF NOT EXISTS anotaciones_pdf (
  historia_id     CHAR(36)    NOT NULL,
  datos           JSON        NOT NULL DEFAULT (JSON_OBJECT()),
  actualizado_por CHAR(36)    NULL,
  actualizado_en  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (historia_id),
  CONSTRAINT anotaciones_historia_fk FOREIGN KEY (historia_id) REFERENCES historias_clinicas (id) ON DELETE CASCADE,
  CONSTRAINT anotaciones_operador_fk FOREIGN KEY (actualizado_por) REFERENCES operadores (id) ON DELETE SET NULL
) ENGINE = InnoDB;

-- ───────────────────────── Centro (una sola fila) ─────────────────────────
CREATE TABLE IF NOT EXISTS centro (
  id             SMALLINT     NOT NULL DEFAULT 1,
  nombre         VARCHAR(200) NOT NULL DEFAULT 'Centro odontológico',
  logo           VARCHAR(10)  NOT NULL DEFAULT 'original',
  logo_ruta      VARCHAR(300) NULL,
  logo_tipo      VARCHAR(50)  NULL,
  actualizado_en DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT centro_una_fila CHECK (id = 1),
  CONSTRAINT centro_logo CHECK (logo IN ('original', 'otro', 'ninguno'))
) ENGINE = InnoDB;

INSERT IGNORE INTO centro (id) VALUES (1);

-- ───────────────────────── Sesiones (refresh tokens, solo su hash SHA-256) ─────────────────────────
CREATE TABLE IF NOT EXISTS sesiones (
  id          CHAR(36)    NOT NULL,
  operador_id CHAR(36)    NOT NULL,
  token_hash  CHAR(64)    NOT NULL,
  creada_en   DATETIME(6) NOT NULL,
  expira_en   DATETIME(6) NOT NULL,
  revocada_en DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY sesiones_token_unico (token_hash),
  KEY sesiones_operador_idx (operador_id),
  CONSTRAINT sesiones_operador_fk FOREIGN KEY (operador_id) REFERENCES operadores (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ───────────────────────── Archivos (reemplaza Supabase Storage) ─────────────────────────
CREATE TABLE IF NOT EXISTS archivos (
  ruta      VARCHAR(300) NOT NULL,
  tipo      VARCHAR(100) NOT NULL,
  contenido LONGBLOB     NOT NULL,
  tamano    INT          NOT NULL,
  creado_en DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (ruta)
) ENGINE = InnoDB;
