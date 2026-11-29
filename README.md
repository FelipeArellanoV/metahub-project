# MetaHub Project

**Plataforma Web Progresiva para el Seguimiento Longitudinal de la Técnica de Carrera en Atletismo Escolar**

Trabajo de Título — Universidad Católica de Temuco, Ingeniería Civil en Informática
*Estudiantes:* Felipe Arellano Vargas y Sofía Henríquez Soto · *Profesor guía:* Marcos Levano

## Descripción

MetaHub analiza videos de sprint grabados de lado con un celular. Estima la pose con MediaPipe y mide cada paso en el contacto, el despegue y el recobro. Compara cada variable con una referencia publicada de velocistas (Miyashiro et al., 2019) y reconoce como falla solo lo que se aleja más de 2 DE, supera el error del método y queda confirmado por los pasos del atleta. Propone la corrección según el sentido del error y, en la sesión siguiente, comprueba si la falla mejoró. El IPT v3 (100 − 10 · RMS de los z) resume el perfil con un intervalo de confianza.

Documentos clave: [protocolo de validación](docs/PROTOCOLO_VALIDACION.md), [fundamentación científica del IPT](docs/FUNDAMENTACION_CIENTIFICA_IPT.md) y ADR-023, ADR-024, ADR-027, ADR-028 y ADR-029.

## Arquitectura

| Servicio | Tecnología | Puerto | Responsabilidad |
|---|---|---|---|
| `frontend` | React + Vite (PWA instalable), Nginx | 80 | Única entrada del navegador (`/`); interfaz de entrenador, atleta y club; reenvía `/api` |
| `api-backend` | Node.js | 3000 (solo local) | Autenticación JWT, roles, atletas, consentimientos, carga de videos y **cola de análisis en segundo plano**; puerta autenticada a `/api/cv` |
| `cv-service` | Python + FastAPI + MediaPipe + OpenCV | 8000 (solo local) | Estimación de pose y métricas biomecánicas; solo lo llama la API |
| `db` | PostgreSQL + TimescaleDB | 5432 (solo local) | Persistencia |

En desarrollo, los puertos 3000, 8000 y 5432 se publican solo en `127.0.0.1`. La aplicación se usa
desde `http://localhost`. Los prototipos HTML anteriores quedaron en `apps/frontend/legacy/` y ya no se publican.

**Producción** (HTTPS con Let's Encrypt, variables obligatorias, respaldos diarios y healthchecks):
ver [`docs/despliegue.md`](docs/despliegue.md).

Las decisiones de arquitectura están en [`docs/adr/`](docs/adr) (ADR-001 a ADR-031). El historial de cambios está en [`CHANGELOG.md`](CHANGELOG.md).

## Puesta en marcha

```bash
cp .env.example .env            # y reemplace JWT_SECRET y la clave de la base de datos
docker compose up --build -d     # levanta los cuatro servicios; app en http://localhost
```

`JWT_SECRET` es obligatorio (el compose no arranca sin él); `POSTGRES_USER` y `POSTGRES_PASSWORD` tienen valores por defecto solo para desarrollo. Sin PostgreSQL la API usa un archivo JSON (`apps/api-backend/data/database.json`); los datos de demostración solo se crean con `ALLOW_DEMO_SEED=true` (ADR-018); **la carga de videos requiere PostgreSQL**.

## Flujo de análisis

1. El entrenador (o el atleta, en su propia ficha) sube un video MP4, WebM o MOV de hasta 50 MB, con su factor de cámara lenta. Se exige un consentimiento vigente (error 403 si falta).
2. La API guarda el video, crea la sesión y lo deja en la **cola de análisis** (PostgreSQL, con reintentos; ADR-020).
3. El `cv-service` recorre el video cuadro a cuadro, estima la pose y aplica controles de calidad (detección, encuadre, pasos regulares, apoyo estable, sprint y cuadros por segundo). Si el video no sirve, lo dice y explica cómo grabarlo mejor.
4. **Medición por paso** (ADR-023): sin rótulos izquierda/derecha, porque MediaPipe los intercambia en vista lateral. Usa las piernas A y B por alternancia.
5. **Fallas y corrección:** se compara con la referencia (ADR-029) y se arma el plan de corrección según el sentido del error (ADR-027). Con eso se calcula el IPT v3 con su IC 95 % (ADR-024).
6. La API guarda el análisis en la sesión y la trayectoria de pose para superponer el esqueleto en el video.

## Pruebas

| Suite | Comando |
|---|---|
| API (integración, permisos, cola de video, seguridad, Jest) | `cd apps/api-backend && npm test` |
| API contra PostgreSQL real | `cd apps/api-backend && DATABASE_URL=postgres://… npm run test:pg` |
| Frontend (geometría, comparación, validación de video) | `cd apps/frontend && npm test && npm run build` |
| Servicio de visión | `cd apps/cv-service && python -m pytest -q` |
| Herramientas de validación (ICC, SEM, MDC, Bland-Altman) | `python -m pytest analysis -q` |
| Despliegue en producción | `sh deploy/verificar-despliegue.sh <dominio>` |
| Rendimiento | `python analysis/medir_rendimiento_cv.py VIDEO 5` |
| Carga | `python analysis/prueba_carga_cv.py http://localhost:8000 VIDEO 1,3,5` |

El CI (`.github/workflows/ci.yml`) ejecuta estas suites.

## Estado y limitaciones

- **Implementado:**
  - autenticación y roles, atletas, consentimientos y cola de análisis de video;
  - medición por paso, controles de calidad, fallas frente a la referencia, corrección según el error y seguimiento entre sesiones;
  - IPT v3 con IC 95 %, gráficos e informe PDF;
  - línea base personal, carga de la sesión (RPE y molestias) y plan del equipo (ADR-030);
  - fotogramas clave del cuerpo real en cada fase e historia técnica de cada falla (ADR-031);
  - portal del atleta, ejercicios, revisiones y comparador con esqueleto.
- **Sin datos simulados:** ninguna pantalla muestra mediciones inventadas. Si falta un dato, la app lo dice.
- **Pendiente:**
  - la jornada de validación frente a Kinovea y la fiabilidad test-retest ([protocolo](docs/PROTOCOLO_VALIDACION.md));
  - la revisión profesional de la tabla de corrección (ADR-027);
  - la prueba de usabilidad (T-15).
- **No validado:** el error del método usado (14,6°) sale de un piloto pequeño, la referencia es de velocistas adultos y la adaptación del IPT al sprint 2D falta validarla. Es apoyo al entrenador; no sirve para decisiones médicas.

## Datos y privacidad

El sistema trata datos de menores de edad (leyes 19.628 y 21.719). No suba videos de personas sin consentimiento registrado. Los datos de `database.json` son de demostración.
