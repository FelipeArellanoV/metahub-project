# ADR-033: base de evidencia de las correcciones y asistente técnico

- Estado: aceptado (la base debe validarla un panel de expertos antes de usarse fuera del estudio)
- Fecha: 2026-11-29
- Relacionado: ADR-009 (asistente desacoplado), ADR-023 (medición por evento), ADR-027 (corrección según el sentido del error), ADR-028 (validación)

## Contexto
La app detecta fallas por reglas medidas (ADR-023 y 029) y asocia cada sentido del error a un objetivo de corrección y a sus ejercicios (ADR-027). Esa tabla era criterio de entrenamiento sin respaldo declarado. El autor pidió:
- detectar y explicar las fallas con bibliografía;
- un plan de mejora con ejercicios recomendados;
- un asistente que lo explique, validable.

Se hizo una búsqueda bibliográfica el 2026-11-29. Cada cita se verificó en su fuente (resumen o texto completo). Los DOI que no aparecieron en la fuente quedan vacíos. Tres hallazgos cambian la tabla:

1. **La "mecánica de adelante" no se asoció con el rendimiento en máxima velocidad**; sí el tiempo de contacto, la frecuencia de paso y la velocidad horizontal del tobillo (Haugen et al., 2018, IJSPP). Elevar el muslo era el objetivo `front_side`.
2. **La asimetría cinemática entre piernas no se asoció ni con el rendimiento ni con lesiones** en velocistas (Haugen et al., 2018, SJMSS). La app prescribía ejercicios por asimetría.
3. **Casi no hay estudios de transferencia de los ejercicios técnicos** (skipping, talón al glúteo, zarpazo). La revisión de Haugen et al. (2019) califica el entrenamiento técnico como de "acuerdo pobre". La pliometría y la fuerza, en cambio, tienen metaanálisis a favor del sprint, también en jóvenes (Sáez de Villarreal et al., 2012; Seitz et al., 2014; Rumpf et al., 2012).

## Decisión

### 1. Base de evidencia (`cv-service/evidencia.py`)
- `BIBLIOGRAFIA`: 20 referencias verificadas, cada una con tipo de estudio y población.
- Escala de nivel propia:
  - **A**: síntesis (metaanálisis o revisión sistemática) o ensayo controlado.
  - **B**: estudio con medición directa.
  - **C**: revisión narrativa, consenso o simulación.
  - **D**: práctica de entrenadores sin estudio.
  - **en_contra**: hay estudios que no encuentran la asociación.
- Una ficha por objetivo, con dos preguntas separadas y cada una con su nivel y sus citas:
  - **relevancia**: ¿la falla se asocia con rendimiento o lesión?
  - **corrección**: ¿los ejercicios la cambian?
- Un respaldo por ejercicio (`EVIDENCIA_EJERCICIO`).
- Para menores de 18, una nota escolar: la referencia es adulta y los prepúberes difieren en el tobillo y la rodilla libre (Chatzilazaridis et al., 2024). La fuerza supervisada es segura (consenso de Lloyd et al., 2014). La pliometría es lo que más mejora el sprint antes del estirón (Rumpf et al., 2012).
- Indicaciones con foco externo (metaanálisis de Li et al., 2022).

### 2. Cambios en las correcciones
- El plan de corrección lleva la ficha de cada objetivo y el respaldo de cada ejercicio. La prescripción principal lleva su ficha.
- **Orden del plan:** los objetivos con relevancia "en_contra" (`front_side`, `backside`) van al final aunque su |z| sea mayor. Dentro de cada grupo se mantiene el orden por |z| (ADR-027).
- **Asimetría:** se informa sin ejercicios, citando a Haugen et al. (2018).
- **Nórdico de isquiosurales (D-12):** se agrega como complemento preventivo de la sobrezancada y de la pierna de atrás. El ensayo aleatorizado de van der Horst et al. (2015) mostró que redujo las lesiones de isquiosurales. No se presenta como corrección técnica. La dosis sigue la progresión del estudio; series y repeticiones las fija el entrenador.

### 3. Asistente técnico (`api-backend/src/services/asistente.js`)
- **Híbrido (ADR-009):** las reglas detectan y arman el plan. Claude explica, prioriza y responde preguntas del entrenador sobre ese análisis.
- **Superficie:** se usa una llamada a la API de Mensajes por consulta, no un agente con herramientas. La tarea es explicar datos ya calculados, y una llamada con salida estructurada es más simple, más barata y más fácil de validar.
- **Modelo:** `claude-opus-5-5` con esfuerzo `medium` y salida JSON con esquema. Tiene activado el respaldo del servidor ante rechazos (`fallbacks: "default"`). El modelo se configura con `ASISTENTE_MODELO`.
- **Contexto mínimo:** solo hallazgos, plan, evidencia, confianza y banda de edad. Nunca nombres, edades exactas, fechas ni identificadores, porque los atletas son en su mayoría menores.
- **Base cerrada:**
  - El modelo solo puede citar los id de referencia y los ejercicios que trae el análisis.
  - El backend verifica cada cita y cada ejercicio de la respuesta y descarta los que no estén en la base.
  - La pantalla informa si hubo descartes y cuántas afirmaciones quedaron sin cita.
- **Acceso:** `POST /api/sessions/:id/asistente`, solo para el entrenador responsable, con un límite de 30 consultas por hora (`RATE_ASISTENTE_PER_USER`).
- **Configuración:** sin `ANTHROPIC_API_KEY`, el asistente responde 503 y el resto de la app funciona igual.
- **El entrenador decide:** la respuesta es una propuesta. Asignar ejercicios sigue siendo una acción suya, en Revisiones.

### 4. Interfaz
- **Revisiones y el informe:** "Respaldo bibliográfico" muestra si la falla importa, si los ejercicios la corrigen y la nota escolar. Cada bloque trae su nivel y sus referencias.
- **Revisiones (solo el entrenador):** el panel "Asistente técnico" tiene dos acciones, "Explicar fallas y plan" y una pregunta libre. Pide no escribir nombres.

### 5. Validación (`analysis/validacion_expertos/`)
- **Juicio de expertos sobre la base:**
  - `generar_instrumento.py` arma una planilla con 46 ítems: 23 reglas, 14 fichas y 9 ejercicios.
  - De 3 a 5 jueces califican pertinencia, claridad y seguridad de 1 a 4.
  - `aiken_v.py` calcula la V de Aiken (1985) con su IC score (Penfield y Giacobbi, 2004). Se acepta con V ≥ 0,70 y límite inferior ≥ 0,50; son valores de diseño que debe aprobar el profesor guía.
- **Evaluación del asistente:**
  - `generar_casos_asistente.py` arma 27 casos sintéticos con las mismas funciones del servicio: 7 objetivos × 3 edades, un caso mixto, asimetría, un análisis no disponible y 3 preguntas fuera de alcance.
  - `apps/api-backend/scripts/evaluar_asistente.js` los corre. **Tiene costo; se corre solo a propósito.**
  - Mide automáticamente la fidelidad de las citas, las afirmaciones sin cita, el acierto en "fuera de alcance" y los ejercicios indebidos.
  - Deja una planilla para que los expertos califiquen exactitud, pertinencia y seguridad, que se analiza con la misma V de Aiken.

### 6. Funcionamiento sin clave de API y sin panel de expertos (agregado el mismo día)
- **Sin `ANTHROPIC_API_KEY`:** «Explicar fallas y plan» responde igual, con una explicación armada por reglas (`explicarPorReglas`) solo desde las fichas del análisis, en el mismo formato y con la misma verificación. La pantalla lo rotula «sin IA». Las preguntas libres sí requieren la clave. Esta explicación por reglas es además la línea base reproducible contra la que se compara al asistente.
- **Sin panel de expertos:** la validez de contenido se sustenta en la trazabilidad. `analysis/validacion_expertos/anexo_trazabilidad.py` audita la coherencia de la base (cada regla con su ficha, cada cita en la bibliografía, cada ejercicio con su respaldo) y genera `docs/ANEXO_TRAZABILIDAD.md`: regla → objetivo → nivel de relevancia y de corrección → ejercicios con su nivel, más la bibliografía completa. Es un anexo que la comisión puede revisar ítem por ítem. El juicio de expertos queda como validación adicional recomendada, no como requisito.

## Límites
- **Búsqueda:** fue dirigida, no sistemática. Es suficiente para declarar el respaldo, pero no es una revisión sistemática.
- **Chatzilazaridis et al. (2024):** solo se verificó el resumen; el texto completo no fue accesible. No se toman cifras de ese estudio.
- **Población de la evidencia:** proviene en su mayoría de adultos o de velocistas. Hunter et al. (2005) midieron en la aceleración (16 m), no en máxima velocidad.
- **Relevancia de la rodilla del recobro:** no tiene estudio que la asocie con el rendimiento. Queda en nivel D (principio mecánico).
- **Asistente:** puede equivocarse en la redacción aunque cite bien. Por eso se evalúa con expertos y el entrenador decide.

## Consecuencias
- Cada recomendación de la app dice qué tan respaldada está y por quién. Lo que no tiene respaldo lo declara.
- La comisión puede preguntar "¿quién dice que ese ejercicio corrige esa falla?" y la respuesta está en la app y en la planilla de expertos.
- **Pruebas:**
  - cv-service: 89 (`test_evidencia.py`, 7);
  - backend: `asistente.test.js` (5), con un cliente falso, sin red;
  - frontend: 70 (`evidencia.test.mjs`) y el build.

## Referencias de método
- Aiken LR. Three coefficients for analyzing the reliability and validity of ratings. Educ Psychol Meas. 1985;45(1):131-142.
- Penfield RD, Giacobbi PR. Applying a score confidence interval to Aiken's item content-relevance index. Meas Phys Educ Exerc Sci. 2004;8(4):213-225.
