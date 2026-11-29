-- 010: carga percibida de la sesión (ADR-030). Idempotente; no borra datos.
-- RPE de la sesión en la escala CR-10 de Borg (0 a 10), registrada unos 30 minutos después (Foster et al., 2001),
-- y molestia física declarada. Contexto para interpretar la técnica y avisar al entrenador; no entra al IPT.
BEGIN;
CREATE TABLE IF NOT EXISTS session_load (
  session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  rpe SMALLINT NOT NULL CHECK (rpe BETWEEN 0 AND 10),
  molestia VARCHAR(20) NOT NULL DEFAULT 'ninguna' CHECK (molestia IN
    ('ninguna','isquiotibiales','cuadriceps','gemelos','tobillo','rodilla','cadera','espalda','otra')),
  nota VARCHAR(140),
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMIT;
