# ADR-028: herramientas de validación por paso y fiabilidad test-retest

- Estado: aceptado
- Fecha: 2026-11-25
- Relacionado: ADR-019 (referencias y error del método), ADR-023 (medición por evento), ADR-024 (IPT v3), ADR-027 (corrección)

## Contexto
Los scripts de validación existentes (`analysis/validar_kinovea.py`) comparan ángulos de cuadros sueltos con los rótulos izquierda/derecha de MediaPipe. Desde ADR-023, MetaHub mide por paso (contacto, despegue y recobro) y sin esos rótulos, porque en vista lateral MediaPipe intercambia las piernas. La tesis necesita validar lo que la app mide hoy y saber cuánto debe cambiar un atleta para que el cambio sea real.

## Decisión
- `analysis/estadistica_fiabilidad.py`: módulo común sin dependencias obligatorias.
  - ICC(A,1) con IC 95 % (McGraw y Wong, 1996).
  - SEM y MDC95 (Weir, 2005).
  - Bland-Altman.
  - Nivel del ICC según Koo y Li (2016), aplicado al límite inferior del IC.
  - Comprobado con el ejemplo de Shrout y Fleiss (1979): ICC(2,1) = 0,29, IC 0,019-0,76.
- `analysis/exportar_eventos.py`: exporta los pasos de un análisis a una planilla de observador. La planilla da una ventana de tiempo por paso, en tiempo del archivo de video, y no revela el cuadro que eligió MetaHub. Así el observador elige sus propios instantes de contacto y despegue, y la validación mide también el error de detección de eventos.
- `analysis/validar_eventos.py`: compara MetaHub con la media de dos observadores, por variable (Bland-Altman e ICC). Mide el acuerdo entre observadores y el error de los eventos en ms.
- `analysis/fiabilidad_ipt.py` y `analysis/exportar_pasadas.sql`: fiabilidad test-retest del IPT v3 y de cada variable con varias pasadas del mismo día. Los atletas se identifican por número, sin nombre.
- `concordancia.py` acepta los objetivos de corrección de ADR-027.
- El servicio de visión guarda `video_info.factor_camara_lenta` en el análisis, para convertir el tiempo real en tiempo del video.
- `docs/PROTOCOLO_VALIDACION.md`: procedimiento de la jornada, criterios de aceptación definidos antes de ver los datos y qué cambia en la app según los resultados.

## Consecuencias
- La jornada de grabación puede analizarse el mismo día, con métodos estándar y citables.
- El MAE medido reemplazará el error del piloto (14,6°). El MDC95 del IPT podrá usarse para decir si un cambio es real.
- `validar_kinovea.py` queda solo para el análisis histórico del piloto (Etapa 3).
- Pruebas: `python -m pytest analysis -q` (6).
