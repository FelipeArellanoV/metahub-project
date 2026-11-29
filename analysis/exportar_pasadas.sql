-- Pasadas de la jornada de validación para fiabilidad_ipt.py (ADR-028).
-- Uso (desde la raíz del proyecto, con la fecha de la jornada):
--   docker compose exec -T db psql -U postgres -d metahub_db -v fecha="'2026-12-05'" < analysis/exportar_pasadas.sql > pasadas.csv
-- Identifica a cada atleta por su número interno, sin nombre (son menores de edad).
-- Solo entran análisis con IPT v3; una pasada sin IPT (video rechazado) queda con la celda vacía.
COPY (
  SELECT s.athlete_id AS atleta,
         row_number() OVER (PARTITION BY s.athlete_id ORDER BY s.session_date, s.id) AS pasada,
         s.ipt_score AS ipt,
         (s.analysis #>> '{cinematica_eventos,variables,rodilla_contacto,media}')::float AS rodilla_contacto,
         (s.analysis #>> '{cinematica_eventos,variables,rodilla_despegue,media}')::float AS rodilla_despegue,
         (s.analysis #>> '{cinematica_eventos,variables,muslo_contacto,media}')::float AS muslo_contacto,
         (s.analysis #>> '{cinematica_eventos,variables,muslo_despegue,media}')::float AS muslo_despegue,
         (s.analysis #>> '{cinematica_eventos,variables,distancia_relativa_contacto,media}')::float AS distancia_relativa_contacto,
         (s.analysis #>> '{cinematica_eventos,variables,rodilla_min_balanceo,media}')::float AS rodilla_min_balanceo,
         (s.analysis #>> '{cinematica_eventos,variables,muslo_max_elevacion,media}')::float AS muslo_max_elevacion,
         (s.analysis #>> '{cinematica_eventos,variables,frecuencia_paso_hz,media_global}')::float AS frecuencia_paso_hz
    FROM sessions s
   WHERE s.session_date::date = :fecha::date
     AND s.analysis ->> 'version' LIKE '3%'
   ORDER BY s.athlete_id, pasada
) TO STDOUT WITH CSV HEADER;
