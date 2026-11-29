# ADR-031: fotogramas clave e historia técnica

- Estado: aceptado
- Fecha: 2026-11-25
- Relacionado: ADR-023 (medición por evento), ADR-027 (corrección según el error), ADR-029 y ADR-030

## Contexto
Las fallas se mostraban como números y cada paso de la cadena (detección, corrección y seguimiento) estaba en una pantalla distinta. Para un entrenador o un escolar, lo más claro es ver la falla en su propio cuerpo y su recorrido en el tiempo.

## Decisión

### 1. Fotogramas clave
- Para cada sesión con video y trayectoria de pose, el cuadro real del video en tres instantes:
  - el **contacto**;
  - el **despegue**;
  - el **recobro**.
- **Paso típico:** el de valor más cercano a la media del atleta, no el más extremo. Así la imagen representa lo que el análisis promedia.
- **Instantes:**
  - el contacto y el despegue son los del análisis, en tiempo real × factor de cámara lenta. `GET /api/videos/:id/pose` agrega `factor_camara_lenta`, tomado del registro de la subida;
  - el recobro se busca en la trayectoria: es el cuadro con la rodilla más cerrada dentro del vuelo previo al contacto de ese paso.
- **Dibujo:** la pierna medida se resalta (la de apoyo es la del pie más bajo), con el arco del ángulo de la rodilla.
- **Cifras:** la que aparece es la **del análisis**, no se recalcula en el navegador. Junto a ella van la media del atleta, la referencia y el estado de la variable (falla, no confirmada, dentro de la referencia o no comparable).
- Se cargan a pedido, con el botón "Ver fotogramas clave", porque requieren descargar el video. Están en Sesiones (entrenador) y en Revisiones (entrenador y atleta).

### 2. Historia técnica
- Por cada variable que alguna vez fue falla en un análisis v3, se muestra:
  - una línea de tiempo con su estado en cada sesión: falla, no confirmada, dentro de la referencia o no comparable;
  - la fecha de detección y el objetivo de corrección;
  - los ejercicios asignados para ese objetivo y cuántos se completaron.
- **Situación actual:**
  - **Corregida:** la variable está dentro de la referencia en la última sesión.
  - **Mejorando:** ya no se confirma, porque quedó dentro del error del método o de la variación entre pasos.
  - **Persiste:** sigue confirmada, aunque su |z| haya bajado algo, porque esa baja puede ser variación.
  - **Sin evaluar:** la última sesión no permitió compararla.
- Las tareas no guardan su fecha de creación. Por eso se informan la cantidad y los completados, sin una fecha de asignación inventada.
- Se ve en la ficha del entrenador (Inicio, Sesiones y Ficha de progreso) y en el Portal. El Portal recibe por sesión un resumen mínimo (`historia`): el estado de cada variable y las fallas con su corrección, sin el análisis completo.
- Las diferencias entre piernas tienen su propio criterio y no se siguen en esta vista.

## Límites
- La imagen es 2D: la perspectiva puede hacer que el ángulo a la vista no coincida exactamente con la cifra. Se declara bajo los fotogramas.
- Si el video o la trayectoria no existen, se dice. Lo mismo si el análisis es anterior a la medición por paso.

## Consecuencias
- La cadena completa de la tesis (medir → reconocer la falla → corregir → comprobar) es visible en el cuerpo real del atleta y en el tiempo.
- Pruebas del frontend: ángulo interior, pierna de apoyo, paso típico, búsqueda del recobro, conversión al tiempo del archivo y situaciones de la historia.
