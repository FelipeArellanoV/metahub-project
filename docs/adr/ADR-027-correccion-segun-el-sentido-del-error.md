# ADR-027: corrección según el sentido del error

- Estado: aceptado, con la tabla de corrección pendiente de revisión profesional
- Fecha: 2026-11-25
- Relacionado: ADR-018 (recomendaciones reales), ADR-023 (medición por evento y referencia), ADR-024 (IPT v3)

## Contexto
Las reglas del servicio de visión reconocen una falla cuando una variable cumple dos condiciones:
- se aleja más de 2 DE de la referencia publicada (Miyashiro et al., 2019);
- la diferencia supera el error del método.

Hasta ahora, el ejercicio correctivo se elegía solo por el **tipo** de hallazgo (contacto, recobro, propulsión, cadencia). El **sentido** del error no contaba, y eso producía prescripciones contrarias a lo medido:
- Un pie que toca el suelo **más cerca** de la cadera que en la referencia recibía el zarpazo contra la sobrezancada.
- Una frecuencia de paso **mayor** que la referencia recibía el skipping "para aumentar la frecuencia".
- Una rodilla que en el recobro se cierra **más** que en la referencia recibía trabajo para cerrarla más.

Además, la prescripción del análisis (`prescripcion_completa`) salía del sector con menor puntaje, aunque su alejamiento no correspondiera a una falla corregible.

## Decisión
1. **Una sola regla**, en `apps/cv-service/correcciones.py`, que asigna un objetivo de corrección a cada combinación de variable y sentido del error. Si la combinación no tiene una corrección técnica clara, el objetivo es `None` y se dice por qué.
2. **Cada hallazgo** trae `sentido` y `correccion` (objetivo, qué corregir y criterio). Si no hay corrección, trae `sin_correccion` con el motivo.
3. **Plan de corrección** (`recomendaciones.plan_correccion`): los objetivos se ordenan por el mayor |z| de sus hallazgos, así que primero se corrige lo que más se aleja de la referencia. Si algún hallazgo tiene severidad alta, el objetivo se marca como prioritario.
4. **La prescripción del análisis** es el objetivo de prioridad 1 del plan. Si el análisis es de baja confianza o no hay hallazgos corregibles, no hay prescripción.
5. **En el frontend**, cada ejercicio del catálogo declara `objetivos`, con los mismos identificadores. Ejercicios, el Portal y el Informe muestran:
   - los ejercicios en orden de urgencia;
   - a qué hallazgo responde cada uno;
   - qué corregir, o por qué no se corrige.
6. **Análisis anteriores** a este ADR: no reciben ejercicios por tipo. La app pide volver a analizar el video, porque la regla antigua podía prescribir lo contrario de lo necesario.

## Seguimiento: ¿la corrección funcionó?
- Cada falla actual se compara con la misma variable del **análisis anterior de la misma versión del IPT** (`services/analisisSesion.js`, `seguimientoDeFallas`).
- Las lecturas posibles son cuatro:
  - "se acercó a la referencia" o "se alejó de la referencia", con el agregado "(cambio real)" solo si los IC 95 % de los pasos no se superponen;
  - "dentro de la variación entre pasos", si los IC se superponen;
  - "sin intervalo para confirmarlo", si falta el IC;
  - "sin cambio".
- **Corregida:** una falla del análisis anterior que ya no aparece y cuya variable ahora está dentro de la referencia o del error del método. Si la variable no fue comparable (por ejemplo, un video malo), no se da por corregida.
- Lo ven el entrenador, en Ejercicios, y el atleta, en el Portal. `GET /api/portal/me` agrega `previousAnalysis` con la misma regla de versión.
- Sin un análisis anterior comparable, no se muestra ninguna tendencia.

## Tabla de corrección (para revisión profesional)
"Mayor" y "menor" comparan el valor del atleta con la media de la referencia. Las convenciones son las de `referencias.py`:
- ángulo interior de rodilla: 180° es la pierna extendida;
- muslo respecto de la vertical: positivo con la rodilla por delante de la cadera.

| Variable | Mayor que la referencia | Menor que la referencia |
|---|---|---|
| Rodilla al contacto | Apoyo bajo la cadera: llega con la rodilla estirada | Apoyo firme y breve: la rodilla cede |
| Muslo al contacto | Apoyo bajo la cadera: alcanza con la pierna | Elevación del muslo y recobro adelante |
| Pie por delante de la cadera al contacto | Apoyo bajo la cadera (sobrezancada) | Sin corrección |
| Tiempo de apoyo | Apoyo firme y breve | Sin corrección |
| Rodilla al despegue | Recobrar antes la pierna de atrás: empuje prolongado | Empuje completo al despegar |
| Muslo al despegue | Empuje completo: el empuje termina antes | Recobrar antes: la pierna queda atrás |
| Pie por detrás de la cadera al despegue | Recobrar antes la pierna de atrás | Empuje completo al despegar |
| Rodilla mínima en el recobro | Recobro con talón alto | Sin corrección |
| Elevación máxima del muslo | Sin corrección | Elevación del muslo y recobro adelante |
| Muslo libre al contacto del otro pie | Sin corrección | Elevación del muslo y recobro adelante |
| Frecuencia de paso | Sin corrección | Frecuencia de paso (confirmar antes la máxima velocidad) |
| Diferencia entre pierna A y B | Igualar ambas piernas (confirmar la pierna en el video) | Igual |

| Objetivo | Ejercicios del catálogo, en orden de progresión |
|---|---|
| Apoyo bajo la cadera | D-11 Marcha A con apoyo bajo la cadera → D-05 Zarpazo activo |
| Elevación del muslo y recobro adelante | D-11 Marcha A → D-01 Skipping A sobre vallas bajas |
| Recobro con talón alto | D-08 Talón al glúteo dinámico → D-01 Skipping A |
| Recobrar antes la pierna de atrás | D-08 Talón al glúteo → D-06 Skipping rápido en frecuencia |
| Empuje completo al despegar | D-10 Empuje en pared a 45° → D-04 Zancadas reactivas en gradas |
| Apoyo firme y breve | D-07 Bote de tobillo (pogo) → D-06 Skipping rápido |
| Frecuencia de paso | D-06 Skipping rápido en frecuencia |
| Igualar ambas piernas | D-02 Propiocepción unipodal → D-09 Saltos a una pierna comparando ambas |

"Sin corrección" no significa que la técnica sea buena. Significa que la diferencia puede deberse a la velocidad, la estatura, la edad o el estilo, y que no corresponde a un ejercicio concreto. La valora el entrenador.

## Límites
- Las asociaciones son **criterio de entrenamiento**: hipótesis, no causas demostradas. Cada hallazgo lo declara en `correccion.criterio`.
- La referencia es de velocistas adultos varones. En un escolar, la diferencia puede deberse a la edad y la maduración.
- Las dosis se definen por banda de edad cronológica y son orientativas. El entrenador fija la dosis final.
- La tabla debe revisarla un entrenador o un biomecánico antes de usarse fuera del estudio. Si cambia, cambian `correcciones.py` y los `objetivos` del catálogo, y las pruebas de ambos lados verifican que coincidan.

## Consecuencias
- Una falla se reconoce con los datos medidos y se corrige según hacia dónde se aleja de la referencia.
- Se eliminaron las etiquetas "IA" del Laboratorio. La prescripción y los avisos salen de reglas, no de un modelo de lenguaje.
- El IPT v3 ya no arma la prescripción por sector (`metrics_engine.py`). Las prescripciones del IPT v1 se conservan solo para sesiones antiguas.
- A igual urgencia, los ejercicios se ordenan de iniciación a avanzado.
- Pruebas:
  - cv-service: +5 (sentido del error, frecuencia, recobro, orden del plan y tabla completa);
  - frontend: +2 (sentido, análisis antiguos, cobertura de objetivos y seguimiento de fallas);
  - backend: el portal entrega `previousAnalysis`.
