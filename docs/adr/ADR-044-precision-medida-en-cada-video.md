# ADR-044: precisión medida en cada video, en vez de un umbral fijo de tamaño

- **Estado:** aceptado (2026-12-02)
- **Relacionado:** ADR-019 (calidad del video), ADR-023 (medición por paso), ADR-029 (IC de los pasos), ADR-036 (tramo y zoom), ADR-037 (nivel del análisis).

## Contexto
Con un video escolar real (`teso.mp4`: 720p, 24 c/s, cámara fija y lateral, atleta lejano) la app respondía «calidad insuficiente». La única falla era `tamano_atleta`: el cuerpo ocupaba el 16 % del alto de la imagen y el mínimo era 20 %.

Ese 20 % era un **umbral de diseño sin calibrar** (ADR-019). Nadie podía justificar por qué 20 % y no 15 %. Además rechazaba el video entero por una causa que se supone (el atleta pequeño da ángulos imprecisos), pero que no se medía.

Cámara lejana, 24–30 c/s y pocos pasos son las condiciones normales de un colegio. La app debe sacar de esos videos todo lo que su precisión permita, sin afirmar más de lo que puede medir.

## Decisión

### 1. La precisión se mide en cada video (`cv-service/precision_medida.py`)
El método se apoya en una restricción física: el muslo y la pierna son segmentos rígidos, y en una toma lateral su largo en la imagen casi no cambia entre dos cuadros consecutivos. Lo que sí cambia es el error de los puntos.

- Se supone un error aleatorio isotrópico por punto, de desviación σ. Entonces la diferencia de largo entre cuadros consecutivos tiene DE 2σ, y σ = DE(ΔL)/2.
- La DE se estima de forma robusta (1,4826·MAD) sobre los 4 segmentos, para que un cambio de rótulo izquierda/derecha no la infle.
- El error se propaga a cada tipo de variable:
  - rodilla: √(2σ²/L_muslo² + 2σ²/L_pierna²);
  - muslo: √2·σ/L_muslo;
  - distancia pie-cadera: σ·√1,5 / largo de pierna.
- Se exigen 40 diferencias o más (unos 10 cuadros con ambas piernas).

**Validación con el corredor sintético** (muestreado a 240 Hz, bajado a 24, 30 y 60 c/s, con ruido conocido de 0,5 a 4 px):
- el ruido estimado queda dentro de ±10 % del real;
- el error de rodilla predicho coincide con el real (por ejemplo, 4,6° predicho frente a 4,5° real, con la pierna de 100 px y σ = 2 px).

**Videos reales:**

| Video | Pierna en la imagen | Error aleatorio de la rodilla por cuadro |
|---|---|---|
| `teso.mp4` (lejos, 720p, 24 c/s) | ~64 px | ±5,7° |
| 20261127_145214 (cerca, 4K, 58 c/s) | ~430 px | ±4,4° |

El atleta pequeño casi no empeoró la precisión aleatoria. El umbral fijo rechazaba videos sin base medida.

### 2. Control de calidad anclado al error validado
El único error validado es el del piloto frente a Kinovea: MAE de 14,6° por cuadro.

- **Nuevo chequeo `precision`:**
  - ok si 2·DE ≤ 14,6°;
  - aviso si 2·DE > 14,6°: la tolerancia se amplía (punto 3);
  - falla si DE > 14,6°: el error aleatorio por sí solo ya iguala todo el error del piloto, así que el video es peor que la condición validada y no se compara.
- **`tamano_atleta`:**
  - Con la precisión medida, bajo 20 % pasa a ser **aviso**. Falla solo bajo un piso de seguridad de 10 %: valor de diseño, porque con un atleta tan pequeño el detector puede fallar de forma sistemática aunque el ruido parezca bajo.
  - Sin precisión medida, se mantiene el mínimo de 20 %.

### 3. La tolerancia de la comparación depende del video
Una diferencia con la referencia solo se atribuye al atleta si supera el error del método.

- Ese error es ahora **el mayor entre el error del piloto (14,6°) y el error aleatorio del video al 95 % (2·DE por cuadro)**. Las distancias, que no tienen error de piloto, usan el del video.
- Cada variable informa `error_metodo` (la tolerancia usada), `error_piloto`, `error_video` y `origen_tolerancia`.
- Resultado: un video menos preciso exige diferencias mayores para declarar una falla. La app acepta más videos, pero no inventa más fallas.
- Los hallazgos siguen diciendo que el error frente a Kinovea no está medido cuando no hay error de piloto. El error del video no reemplaza esa validación.

### 4. Interpolación del extremo del recobro bajo 60 c/s
La rodilla mínima y el muslo máximo del recobro se refinan con el vértice de la parábola que pasa por el cuadro extremo y sus dos vecinos. Solo se aplica si los tres cuadros son consecutivos y el vértice cae entre ellos.

Experimento con el corredor sintético (sesgo medio ± DE entre ciclos, pierna de 100 px):

| c/s | ruido | rodilla mín. (cuadro más cercano) | rodilla mín. (parábola) | muslo máx. (cuadro más cercano) | muslo máx. (parábola) |
|---|---|---|---|---|---|
| 24 | 0 px | +1,55 ± 1,37° | +0,15 ± 0,57° | −0,79 ± 0,71° | −0,10 ± 0,20° |
| 30 | 0 px | +0,99 ± 0,89° | +0,05 ± 0,38° | −0,51 ± 0,45° | −0,04 ± 0,11° |
| 60 | 2 px | −1,49 ± 2,62° | −1,91 ± 2,61° | +1,89 ± 2,47° | +2,21 ± 2,45° |

- Bajo 60 c/s la parábola quita el sesgo de muestreo.
- A 60 c/s o más, con ruido, empeora levemente, porque domina el sesgo del ruido en los extremos. Por eso no se aplica ahí (`FS_MAX_INTERPOLACION = 60`).
- El sesgo de los extremos por ruido (hasta ~0,6 DE por cuadro) queda cubierto por la tolerancia de 2·DE del punto 3.

### 5. Aspectos a revisar (`nivel_analisis.aspectos_a_revisar`)
Son variables medidas que caen fuera del rango de la referencia (|z| > 2) pero que no se pudieron confirmar como falla: dentro del error, dentro de la variación entre pasos, pocos pasos o calidad.

- **Qué muestran:** el valor ± error del video, la referencia, la lectura técnica (la misma redacción que los hallazgos), por qué no se confirma y los instantes del video donde revisarlo (en tiempo del archivo, también con cámara lenta).
- **Nunca** prescriben ejercicios ni entran en el IPT. Recetar un ejercicio para una falla sin confirmar no sería profesional.
- **Se excluyen las variables cuyo valor no tiene sentido en ese video:**
  - instantes de contacto o despegue con pocos c/s o con el apoyo inestable;
  - carreras que no son sprint (la referencia no aplica);
  - sentido de carrera desconocido;
  - menos de 3 pasos.
- **Exigen que la detección de pasos sea regular.**
  - Con `teso.mp4`, la primera versión mostró «muslo máximo 52,5°» como aspecto. Salía de dos recobros entre contactos de 0 cuadros, con valores de 72° y 33°: era un artefacto de contactos falsos, no una medición del atleta.
  - Con pasos irregulares, los valores por paso no se presentan.

### 6. Media demasiado incierta: no se compara (cambia en parte ADR-029)
Si el IC 95 % de la media del atleta, calculado con sus propios pasos, abarca más de ±2 DE de la referencia, la variable queda `no_comparable`, con `incertidumbre_excesiva` y sin `z`. Se informa el valor observado, pero no se califica ni entra al IPT.

- **Por qué:** con un intervalo tan ancho no se puede decir si el atleta está dentro o fuera de la referencia. Este criterio sale de los datos: recoge el ruido del detector, la variación entre pasos y los contactos mal detectados.
- **Caso real (video escolar 409, 30 c/s, atleta al 14 % del alto):**
  - Antes de este criterio salía un **IPT de 61,2 con un IC de 28,9 a 75,7**, calculado con 3 pasos.
  - El recobro se midió en 87°, 47° y 51°, con un IC de ±54°.
  - El muslo se midió en 61°, 97° (no fisiológico) y 69°, y se rotulaba «dentro de referencia» con un IC de 29 a 122°.
  - Ahora: nivel básico, solo la frecuencia de paso comparada, sin IPT. El recobro aparece como aspecto a revisar con su motivo.
- **Relación con ADR-029:** un IC que cruza el límite de 2 DE pero mide ±2 DE o menos sigue siendo `dentro_de_la_variabilidad_entre_pasos` y entra al IPT. Solo los IC más anchos dejan de compararse. La prueba de ADR-029 se actualizó con ambos casos.

### 7. Condición fuera de la validada
Si se compara con el atleta bajo el 20 % del alto, o con la precisión en aviso, el nivel lo advierte en `fuera_de_condicion_validada`. El error frente a Kinovea no se midió en esas condiciones.

## Resultado con los videos reales
- **`teso.mp4`:** la calidad pasa de «insuficiente» a «limitada» (avisos: fps y tamaño). El nivel sigue siendo **descriptivo**: el detector encontró menos de 3 pasos completos y estables (contactos de 0 cuadros, pasos de 0,17 a 0,25 s). No hay aspectos a revisar, porque los valores por paso no son fiables. Ahora el bloqueo es la detección de pasos, no un umbral de tamaño. Se informa la precisión: ±5,7° por cuadro (±11,4° al 95 %).
- **20261127_145214:** calidad adecuada, ±4,4° por cuadro. Sigue sin comparación porque es un trote (2,65 pasos/s) con 3 contactos.
- **Los 17 videos de prueba** (`tst2`, `test 3`, `test 4`, `video test.mp4`, `teso.mp4`), con la precisión medida entre ±2,4° y ±13,7° por cuadro:
  - Ninguno se rechaza ya por el tamaño del atleta.
  - El bloqueo dominante pasa a ser real y no un umbral: clips de 3 a 6 s con el atleta en cuadro 1,5 a 2,5 s (menos de 3 pasos completos), trotes (1,8 a 3,4 pasos/s) y, en `tst2`, la cámara que sigue al corredor.
  - Solo el 409 llega a «básico».

## Límites declarados
- La precisión medida cubre solo el **error aleatorio**. Los errores sistemáticos no los detecta (punto desplazado siempre igual, perspectiva, piernas intercambiadas de forma sostenida). Por eso el error del piloto se mantiene como mínimo.
- La variación real del largo de los segmentos (perspectiva, rotación fuera del plano) infla la estimación: la hace conservadora, no optimista.
- El piso de 10 % y el criterio «2·DE frente al MAE del piloto» son de diseño. Se calibran con la validación en condiciones escolares (10 a 15 clips a 24–30 c/s, cámara lejana, digitalizados en Kinovea; `docs/PROTOCOLO_VALIDACION.md`).
- Los 24 c/s siguen sin permitir ángulos en el contacto o el despegue ni tiempos de apoyo. No es un límite del software: entre cuadros pasan 42 ms y la rodilla se mueve 15–25°.

## Pruebas
- `test_precision_medida.py` (20 pruebas): estimador frente a ruido conocido, chequeos de calidad, tolerancia por video, interpolación, aspectos a revisar (incluidas las exclusiones) y un caso de punta a punta.
- `tests/nivel-analisis.test.mjs`: lectura de aspectos y condición no validada en el frontend.
