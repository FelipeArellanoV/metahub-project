# Protocolo de la jornada de validación de MetaHub

Versión 1, 25-11-2026 (ADR-028). Antes de la jornada, debe aprobarlo el profesor guía. Los criterios de aceptación se fijan **antes** de ver los datos.

## 1. Preguntas que responde
1. **Validez:** ¿las variables que MetaHub mide por paso coinciden con la medición manual en Kinovea?
2. **Fiabilidad:** ¿el IPT v3 y cada variable dan el mismo resultado al repetir la pasada el mismo día? ¿Cuál es el menor cambio real que la app puede detectar (MDC95)?
3. **Concordancia de fallas:** ¿un profesional, viendo el video sin la salida de MetaHub, reconoce las mismas fallas y pide la misma corrección (ADR-027)?

## 2. Participantes
- **Atletas:** 5 a 10 velocistas escolares sin lesión en los últimos 3 meses.
  - Si es posible, de distinto nivel. El ICC necesita sujetos heterogéneos.
  - Se identifican por su número interno, nunca por el nombre.
- **Consentimiento y asentimiento:**
  - Consentimiento informado del apoderado, registrado en la app (Ley 19.628 y Ley 21.719).
  - Asentimiento del menor.
  - La app bloquea la grabación sin consentimiento.
- **Observadores:** 2 personas que anotan en Kinovea de forma independiente y entrenadas antes con un video de práctica.
- **Profesional:** 1 entrenador o biomecánico para la concordancia de fallas, distinto de los observadores si es posible.

## 3. Equipamiento y montaje
- **Celular en cámara lenta:** 120 fps como mínimo; 240 fps si se quiere validar el tiempo de apoyo.
- **Montaje:**
  - celular en trípode, fijo, en orientación horizontal y a la altura de la cadera;
  - perpendicular a la pista, a unos 10 m de la calle;
  - el tramo filmado debe mostrar 6 a 8 pasos completos con el cuerpo entero.
- **Tramo:** carrera lanzada de 30 m de aceleración seguida del tramo filmado, para que el atleta llegue a máxima velocidad. Marcar con conos el inicio y el fin del tramo.
- **Condiciones:** buena luz, sin contraluz y ropa ajustada que contraste con el fondo.
- **Calibración:** una vara de 1 m en el plano de carrera, filmada al inicio. No la usa la app; sirve para que los observadores comprueben la escala.

## 4. Procedimiento
1. Calentamiento estándar de 15 minutos, igual para todos.
2. Por atleta: **3 pasadas máximas** con 4 a 6 minutos de pausa. Sin indicaciones técnicas entre pasadas.
3. **Registro de cada pasada:**
   - se sube como una sesión distinta, desde Subir video;
   - se indica el factor de cámara lenta del archivo, por ejemplo ×4 para 120 fps grabados a 30;
   - se anota en una planilla de papel el número del atleta, la pasada y la hora.
4. **Video rechazado por baja confianza:** se anota el motivo que da la app y **no** se repite. La tasa de rechazo también es un resultado.

## 5. Análisis
Todos los scripts están en `analysis/`. Se prueban con `python -m pytest analysis -q`.

### 5.1 Validez por paso (MetaHub frente a Kinovea)
Elegir al azar una pasada válida por atleta, desde la segunda; en total, 5 o más videos y 30 o más pasos. Con cada una:
1. Exportar el análisis:
   ```
   docker compose exec -T db psql -U postgres -d metahub_db -At -c "SELECT analysis FROM sessions WHERE id=<id>" > analisis.json
   python analysis/exportar_eventos.py analisis.json validacion/video<N>
   ```
2. Entregar `planilla_observador.csv` a cada observador. **No** se les entrega `sistema_eventos.csv`.
3. Cada observador, dentro de la ventana de tiempo de cada paso:
   - Marca el cuadro de **contacto** (primer cuadro con el pie en el suelo) y el de **despegue** (último cuadro con el pie en el suelo), en segundos del video.
   - Mide en esos cuadros, con la herramienta Ángulo y zoom de 200 % o más:
     - **rodilla:** ángulo interior cadera-rodilla-tobillo (180° = extendida);
     - **muslo:** ángulo cadera-rodilla respecto de la vertical, positivo si la rodilla está por delante de la cadera, en la pierna de apoyo y en la libre (`muslo_contralateral_contacto`, en el cuadro de contacto).
   - Mide la **rodilla mínima en el recobro**: el menor ángulo de rodilla de la pierna que avanza, entre el contacto anterior y el contacto de este paso.
   - Deja vacía la celda de todo lo que no se ve.
4. Concatenar los CSV de todos los videos, agregando una columna `video`, y calcular:
   ```
   python analysis/validar_eventos.py sistema.csv observador_A.csv observador_B.csv resultados_validez.json
   ```

### 5.2 Fiabilidad test-retest
```
docker compose exec -T db psql -U postgres -d metahub_db -v fecha="'AAAA-MM-DD'" < analysis/exportar_pasadas.sql > pasadas.csv
python analysis/fiabilidad_ipt.py pasadas.csv resultados_fiabilidad.json
```
El script informa, para el IPT y cada variable, el ICC(A,1) con su IC 95 %, el SEM y el MDC95.

### 5.3 Concordancia de fallas
1. El profesional ve los videos sin la salida de MetaHub.
2. Para cada video y cada objetivo de ADR-027 (`overstriding`, `front_side`, `knee_flexion`, `backside`, `stiffness`, `cadence`, `asymmetry`), marca si pediría esa corrección (1) o no (0).
3. Se cruza con lo que propuso MetaHub y se calcula:
   ```
   python apps/cv-service/concordancia.py revisiones.csv
   ```
   El resultado incluye acuerdo, kappa de Cohen, sensibilidad y especificidad.

## 6. Criterios de aceptación (por aprobar antes de la jornada)
| Medida | Criterio propuesto | Fuente o motivo |
|---|---|---|
| Acuerdo entre observadores | Límite inferior del IC del ICC ≥ 0,75 | Koo y Li (2016): fiabilidad "buena". Sin esto, la referencia manual no sirve |
| Validez de ángulos por paso | MAE ≤ 5° y sesgo con IC que incluya 0 | Criterio del protocolo T-07 (Etapa 3) |
| Validez frente al error asumido | MAE ≤ 14,6° como mínimo | Si no se cumple, el umbral de "error del método" de la app queda corto y debe subir |
| Detección de eventos | Error medio ≤ 1 cuadro del video | Resolución temporal del registro |
| Fiabilidad del IPT | Límite inferior del IC del ICC ≥ 0,75 | Koo y Li (2016) |
| Concordancia de fallas | Kappa ≥ 0,6 por objetivo con 10 o más casos | Acuerdo "sustancial" según Landis y Koch (1977) |
| Validez de contenido de la base de evidencia | V de Aiken ≥ 0,70 y límite inferior del IC ≥ 0,50 por ítem y criterio, con 3 a 5 jueces | Valor de diseño (ADR-033); Aiken (1985), IC de Penfield y Giacobbi (2004) |
| Asistente técnico | 100 % de citas y ejercicios en la base; V de Aiken ≥ 0,70 en exactitud y seguridad | Valor de diseño (ADR-033) |

### 6.1 Juicio de expertos (ADR-033, opcional; a distancia, no requiere la jornada)
Si no se consigue el panel, la validez de contenido se sustenta en el anexo de trazabilidad (`docs/ANEXO_TRAZABILIDAD.md`, generado y auditado con `analysis/validacion_expertos/anexo_trazabilidad.py`), y el panel se declara como trabajo futuro.

1. `python analysis/validacion_expertos/generar_instrumento.py instrumento.csv` genera la planilla de 46 ítems: reglas, fichas de evidencia y ejercicios.
2. De 3 a 5 jueces (entrenadores de atletismo, biomecánicos o profesores de educación física con experiencia en velocidad) califican de 1 a 4 la pertinencia, la claridad y la seguridad de cada ítem, sin conocer las respuestas de los otros jueces.
3. `python analysis/validacion_expertos/aiken_v.py instrumento_respondido.csv` calcula la V y su IC. Los ítems "a revisar" se corrigen en `evidencia.py` o `correcciones.py`, o se eliminan, y se documenta el cambio.
4. **Asistente:**
   - generar los casos con `generar_casos_asistente.py`;
   - correrlos con `node apps/api-backend/scripts/evaluar_asistente.js casos.json resultados` (tiene costo);
   - los mismos jueces califican la planilla resultante.

## 7. Qué cambia en la app según los resultados
- **Error del método:** el MAE medido reemplaza los 14,6° del piloto (`ERROR_METODO_PILOTO_GRADOS` en `referencias.py`). Hay que anotar la fuente en ADR-019.
- **Cambio real:** el MDC95 del IPT se usa para decir si un cambio entre sesiones es real, como alternativa o complemento de la no superposición de los IC (ADR-025).
- **Tabla de corrección:** los objetivos con kappa bajo se revisan en `correcciones.py` (ADR-027).
- **Variables que fallen la validez:** se marcan como no comparables y dejan de generar fallas.

## 8. Limitaciones que deben declararse en la tesis
- Con 5 a 10 atletas, la fiabilidad es **preliminar**. Koo y Li (2016) recomiendan al menos 30 sujetos heterogéneos para estudios de fiabilidad. La validez por paso sí puede llegar a 30 pasos o más.
- La referencia es una medición manual en 2D, también con error. Por eso se informa el acuerdo entre observadores.
- La referencia de normalidad (Miyashiro et al., 2019) es de velocistas adultos varones. No existe una referencia escolar equivalente.

## Referencias
- Bland JM, Altman DG. Statistical methods for assessing agreement between two methods of clinical measurement. Lancet 1986;1(8476):307-310.
- Koo TK, Li MY. A guideline of selecting and reporting intraclass correlation coefficients for reliability research. J Chiropr Med 2016;15(2):155-163.
- Landis JR, Koch GG. The measurement of observer agreement for categorical data. Biometrics 1977;33(1):159-174.
- McGraw KO, Wong SP. Forming inferences about some intraclass correlation coefficients. Psychol Methods 1996;1(1):30-46.
- Shrout PE, Fleiss JL. Intraclass correlations: uses in assessing rater reliability. Psychol Bull 1979;86(2):420-428.
- Weir JP. Quantifying test-retest reliability using the intraclass correlation coefficient and the SEM. J Strength Cond Res 2005;19(1):231-240.
- Miyashiro K, et al. Kinematics of maximal speed sprinting with different running speed, leg length, and step characteristics. Front Sports Act Living 2019;1:37.
