-- =========================================================================================
-- PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
-- Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
-- 
-- Memoria / Trabajo de Título:
-- Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
-- Profesor Guía: Dr. Marcos Lévano
-- 
-- Módulo: Esquema de Base de Datos PostgreSQL + Extensión TimescaleDB (schema.sql)
-- Descripción: Modelado relacional e Hypertables para series temporales de métricas biomecánicas.
-- =========================================================================================

-- 1. Habilitar extensión TimescaleDB para análisis de series temporales
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;

-- 2. Tabla de Usuarios / Entrenadores
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'entrenador',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabla de Atletas (Aislamiento por entrenador)
CREATE TABLE IF NOT EXISTS athletes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    age INT,
    birth_date DATE,
    consent BOOLEAN DEFAULT FALSE,
    trainer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Cuenta de acceso del atleta (rol 'atleta'); NULL si el atleta no tiene login propio
    user_id INT UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Tabla de Sesiones de Carrera
CREATE TABLE IF NOT EXISTS sessions (
    id SERIAL PRIMARY KEY,
    athlete_id INT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    trainer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    video_url TEXT,
    notes TEXT,
    -- Resultado del analisis biomecanico (Indice IPT MetaHub UCT) y resumen compacto del analisis
    ipt_score DOUBLE PRECISION,
    analysis JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4b. Migracion para bases existentes (idempotente)
ALTER TABLE athletes ADD COLUMN IF NOT EXISTS birth_date DATE;
ALTER TABLE athletes ADD COLUMN IF NOT EXISTS user_id INT UNIQUE REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ipt_score DOUBLE PRECISION;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS analysis JSONB;

-- 5. Tabla de Métricas Biomecánicas (Series temporales)
CREATE TABLE IF NOT EXISTS biomechanical_metrics (
    time TIMESTAMP WITH TIME ZONE NOT NULL,
    session_id INT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    athlete_id INT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    metric_type VARCHAR(50) NOT NULL, -- ej: 'knee_angle', 'hip_angle', 'stride_symmetry'
    value DOUBLE PRECISION NOT NULL,
    side VARCHAR(10) DEFAULT 'both',  -- 'left', 'right', 'both'
    raw_metadata JSONB
);

-- 6. Convertir la tabla de métricas en una Hypertable de TimescaleDB particionada por tiempo
SELECT create_hypertable('biomechanical_metrics', 'time', if_not_exists => TRUE);

-- 7. Tabla de Consentimientos Informados (Ley 19.628 / 21.719 - Menores de edad)
CREATE TABLE IF NOT EXISTS consents (
    id SERIAL PRIMARY KEY,
    athlete_id INT NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
    guardian_id INT REFERENCES users(id) ON DELETE SET NULL,
    consent_type VARCHAR(50) NOT NULL DEFAULT 'grabacion_biomecanica',
    status VARCHAR(20) NOT NULL DEFAULT 'granted', -- 'granted', 'revoked', 'pending'
    granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Índices optimizados para consultas longitudinales
CREATE INDEX IF NOT EXISTS idx_athletes_trainer ON athletes(trainer_id);
CREATE INDEX IF NOT EXISTS idx_sessions_athlete ON sessions(athlete_id);
CREATE INDEX IF NOT EXISTS idx_metrics_session ON biomechanical_metrics(session_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_consents_athlete ON consents(athlete_id);


-- Ejecutar después del schema.sql de main. No borra datos.
BEGIN;
CREATE TABLE IF NOT EXISTS collaboration_tasks (
  id TEXT PRIMARY KEY,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  details VARCHAR(2000) NOT NULL DEFAULT '',
  done BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS collaboration_appointments (
  id TEXT PRIMARY KEY,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  location VARCHAR(200) NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  attendance VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (attendance IN ('pending','confirmed','declined')),
  cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (ends_at > starts_at)
);
CREATE TABLE IF NOT EXISTS collaboration_messages (
  id TEXT PRIMARY KEY,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role VARCHAR(20) NOT NULL,
  body VARCHAR(2000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS collaboration_receipts (
  actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id VARCHAR(80) NOT NULL,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  fingerprint TEXT NOT NULL,
  result JSONB NOT NULL,
  PRIMARY KEY (actor_id, request_id)
);
CREATE TABLE IF NOT EXISTS collaboration_events (
  id TEXT PRIMARY KEY,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(80) NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS collaboration_tasks_athlete ON collaboration_tasks(athlete_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS collaboration_appointments_athlete ON collaboration_appointments(athlete_id, starts_at);
CREATE INDEX IF NOT EXISTS collaboration_messages_athlete ON collaboration_messages(athlete_id, created_at DESC);
CREATE INDEX IF NOT EXISTS collaboration_events_athlete ON collaboration_events(athlete_id, created_at DESC);
COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS clubs (
 id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL,
 owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS club_memberships (
 club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY (club_id,user_id)
);
CREATE TABLE IF NOT EXISTS club_invitations (
 token_hash TEXT PRIMARY KEY,
 club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
 email VARCHAR(150) NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS club_memberships_user ON club_memberships(user_id,club_id);
COMMIT;

BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_name VARCHAR(160) NOT NULL DEFAULT '';
ALTER TABLE athletes ADD COLUMN IF NOT EXISTS organization_name VARCHAR(160) NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS athlete_video_uploads (
 id UUID PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
 session_id INTEGER UNIQUE NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
 request_id UUID NOT NULL,
 stored_name TEXT NOT NULL UNIQUE,
 original_name VARCHAR(180) NOT NULL,
 mime VARCHAR(80) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'uploaded' CHECK(status IN('uploaded','processing','completed','failed')),
 error VARCHAR(300),
 process_key UUID,
 started_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,request_id)
);
CREATE INDEX IF NOT EXISTS athlete_video_uploads_athlete ON athlete_video_uploads(athlete_id,created_at DESC);
COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS session_reviews (
 session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
 athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
 reviewer_id INTEGER NOT NULL REFERENCES users(id),
 status VARCHAR(30) NOT NULL CHECK(status IN('pending','reviewed','requires_new_video')),
 observations VARCHAR(3000) NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE collaboration_tasks ADD COLUMN IF NOT EXISTS source_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL;
ALTER TABLE collaboration_tasks ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS session_reviews_athlete ON session_reviews(athlete_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS tasks_source_session ON collaboration_tasks(source_session_id);
COMMIT;

-- 007: cola de análisis de video en segundo plano y datos del apoderado en el consentimiento.
-- Idempotente; no borra datos. Ejecutar después de 006.
BEGIN;

-- Cola de análisis: estados queued (en cola) -> processing (analizando) -> completed (listo) | failed (falló).
-- 'uploaded' se mantiene solo por compatibilidad con filas anteriores y se convierte en 'queued'.
ALTER TABLE athlete_video_uploads DROP CONSTRAINT IF EXISTS athlete_video_uploads_status_check;
ALTER TABLE athlete_video_uploads ADD CONSTRAINT athlete_video_uploads_status_check
  CHECK (status IN ('uploaded','queued','processing','completed','failed'));
ALTER TABLE athlete_video_uploads ALTER COLUMN status SET DEFAULT 'queued';
ALTER TABLE athlete_video_uploads ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE athlete_video_uploads ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE athlete_video_uploads ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
-- Quién pidió el análisis (subida o reintento); el trabajo se autoriza con esa identidad.
ALTER TABLE athlete_video_uploads ADD COLUMN IF NOT EXISTS requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
UPDATE athlete_video_uploads SET status = 'queued', next_attempt_at = CURRENT_TIMESTAMP WHERE status = 'uploaded';
CREATE INDEX IF NOT EXISTS athlete_video_uploads_queue
  ON athlete_video_uploads (next_attempt_at) WHERE status IN ('queued','processing');

-- Consentimiento informado: identificación del apoderado y de quien lo registró.
ALTER TABLE consents ADD COLUMN IF NOT EXISTS guardian_name VARCHAR(120);
ALTER TABLE consents ADD COLUMN IF NOT EXISTS guardian_relationship VARCHAR(60);
ALTER TABLE consents ADD COLUMN IF NOT EXISTS guardian_phone VARCHAR(30);
ALTER TABLE consents ADD COLUMN IF NOT EXISTS recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
-- Antes no se validaba el estado: cualquier valor distinto se deja como 'pending' (no habilita captura).
UPDATE consents SET status = 'pending' WHERE status NOT IN ('granted','revoked','pending');
ALTER TABLE consents DROP CONSTRAINT IF EXISTS consents_status_check;
ALTER TABLE consents ADD CONSTRAINT consents_status_check CHECK (status IN ('granted','revoked','pending'));

COMMIT;

-- 008: factor de cámara lenta del video subido (ADR-023). Idempotente; no borra datos.
-- Un celular puede guardar la cámara lenta a 25-30 cuadros/s aunque la captó a 60-240: el factor
-- (captura / reproducción) permite que el análisis use el tiempo real. 1 = video normal.
BEGIN;
ALTER TABLE athlete_video_uploads ADD COLUMN IF NOT EXISTS slow_motion_factor REAL NOT NULL DEFAULT 1;
ALTER TABLE athlete_video_uploads DROP CONSTRAINT IF EXISTS athlete_video_uploads_slow_motion_check;
ALTER TABLE athlete_video_uploads ADD CONSTRAINT athlete_video_uploads_slow_motion_check
  CHECK (slow_motion_factor >= 1 AND slow_motion_factor <= 16);
COMMIT;

-- 009: perfil deportivo del atleta (ADR-026). No entra al IPT.
CREATE TABLE IF NOT EXISTS athlete_sport_profiles (
  athlete_id INTEGER PRIMARY KEY REFERENCES athletes(id) ON DELETE CASCADE,
  main_event VARCHAR(20) CHECK (main_event IN ('60m','80m','100m','150m','200m','400m','vallas','relevos','otra')),
  dominant_leg VARCHAR(10) CHECK (dominant_leg IN ('derecha','izquierda')),
  height_cm SMALLINT CHECK (height_cm BETWEEN 100 AND 230),
  best_mark VARCHAR(60),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Carga percibida de la sesión (ADR-030, migración 010)
CREATE TABLE IF NOT EXISTS session_load (
  session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  rpe SMALLINT NOT NULL CHECK (rpe BETWEEN 0 AND 10),
  molestia VARCHAR(20) NOT NULL DEFAULT 'ninguna' CHECK (molestia IN
    ('ninguna','isquiotibiales','cuadriceps','gemelos','tobillo','rodilla','cadera','espalda','otra')),
  nota VARCHAR(140),
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Plan de entrenamiento con calendario (ADR-035, migración 011)
-- El entrenador programa ejercicios en días de la semana durante N semanas y, opcionalmente, videos de control.
-- Cada día programado queda como una fila: el alumno marca cada una y el cumplimiento se calcula sobre ellas.
CREATE TABLE IF NOT EXISTS training_plans (
  id TEXT PRIMARY KEY,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  goal VARCHAR(300) NOT NULL DEFAULT '',
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  weeks SMALLINT NOT NULL CHECK (weeks BETWEEN 1 AND 12),
  source_session_id INTEGER REFERENCES sessions(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  request_id VARCHAR(80) NOT NULL,
  cancelled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (ends_on >= starts_on),
  UNIQUE (created_by, request_id)
);
CREATE TABLE IF NOT EXISTS training_plan_items (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
  athlete_id INTEGER NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  fecha DATE NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('ejercicio','video_control')),
  drill_id VARCHAR(8),
  title VARCHAR(160) NOT NULL,
  dose VARCHAR(300) NOT NULL DEFAULT '',
  details VARCHAR(600) NOT NULL DEFAULT '',
  done BOOLEAN NOT NULL DEFAULT FALSE,
  done_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX IF NOT EXISTS training_plans_athlete ON training_plans(athlete_id, starts_on DESC);
CREATE INDEX IF NOT EXISTS training_plan_items_athlete ON training_plan_items(athlete_id, fecha);
CREATE INDEX IF NOT EXISTS training_plan_items_plan ON training_plan_items(plan_id, fecha);

CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets(user_id);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoke_reason VARCHAR(10) CHECK (revoke_reason IN ('rotado','cierre','todas')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
