-- 011: plan de entrenamiento con calendario (ADR-035). Idempotente; no borra datos.
-- El entrenador programa ejercicios en días de la semana durante N semanas y, opcionalmente, videos de control.
-- Cada día programado queda como una fila: el alumno marca cada una y el cumplimiento se calcula sobre ellas.
BEGIN;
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
COMMIT;
