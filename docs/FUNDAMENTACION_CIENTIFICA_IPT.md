# Fundamentación científica del IPT y de la detección de fallas

**Proyecto de título:** Plataforma Web Progresiva para el Seguimiento Longitudinal de la Técnica de Carrera en Atletismo Escolar
**Autores:** Felipe Arellano Vargas y Sofía Henríquez Soto · **Profesor guía:** Dr. Marcos Lévano (UCT)
**Versión:** IPT v3, actualizada el 25-11-2026. El detalle técnico está en ADR-023, ADR-024, ADR-027, ADR-028 y ADR-029.

## 1. Qué mide y frente a qué
MetaHub mide cada paso del sprint en el contacto, el despegue y el recobro. Compara la media de cada variable con la de velocistas publicada por Miyashiro et al. (2019): 79 velocistas varones, video 2D sagital a 300 Hz, tramo de máxima velocidad. Es la referencia disponible con la misma vista, fase y convención de ángulos. Para cada variable se calcula:

$$z = \frac{\bar{x}_{\text{atleta}} - \mu_{\text{ref}}}{\sigma_{\text{ref}}}$$

## 2. Cuándo hay una falla
Una variable es falla solo si cumple tres condiciones a la vez:
1. Se aleja más de 2 DE de la referencia (|z| > 2).
2. La diferencia supera el error del método: 14,6° en el piloto frente a Kinovea.
3. El IC 95 % de la media de los pasos queda entero más allá del límite de 2 DE (ADR-029).

Cada condición elimina una fuente distinta de falsos positivos:
- la primera, la variación normal entre velocistas;
- la segunda, el error de la medición 2D;
- la tercera, la variación entre los pasos del mismo video.

## 3. El IPT v3
$$\text{IPT} = 100 - 10 \cdot \sqrt{\tfrac{1}{m}\textstyle\sum_{i=1}^{m} z_i^2}$$

- **Escala:** la del Gait Deviation Index (Schwartz y Rozumalski, 2008). 100 es igual a la media de referencia y cada 10 puntos equivalen a 1 DE de alejamiento promedio.
- **Agregación:** la del Gait Profile Score (Baker et al., 2009). Raíz cuadrática media **sin ponderaciones**, acompañada del perfil por variable para ver qué explica el puntaje.
- **Incertidumbre:** IC 95 % por remuestreo de los pasos (bootstrap; Efron y Tibshirani, 1993). Un cambio entre sesiones es real solo si los intervalos no se superponen. Cuando se mida el MDC95 en la validación, ese será el umbral.
- **Aporte propio, por validar:** la selección de las 9 variables y la adaptación al sprint 2D.

## 4. La corrección
La corrección depende del sentido del error, no solo de la variable (ADR-027). Por ejemplo, un pie que apoya muy por delante de la cadera pide trabajo de apoyo bajo la cadera, y un pie más cerca que la referencia no pide nada. La tabla variable × sentido → objetivo es criterio de entrenamiento y debe revisarla un profesional. Los objetivos se priorizan por |z|.

## 5. Preguntas esperables de la comisión

**¿El IPT está validado?**
Todavía no. Usa métodos publicados (GDI, GPS y bootstrap) y una referencia publicada, pero su adaptación al sprint 2D se validará con el protocolo de `docs/PROTOCOLO_VALIDACION.md`:
- validez por paso frente a Kinovea (Bland-Altman e ICC);
- fiabilidad test-retest (ICC, SEM y MDC95);
- concordancia de las fallas con un profesional (kappa).

Los criterios de aceptación se fijaron antes de los datos.

**¿Por qué no usar pesos, como el IPT v1?**
Porque los pesos 40/35/25 del v1 no tenían respaldo empírico. La agregación sin pesos del GPS es la práctica publicada en análisis de la marcha, y el perfil por variable muestra qué explica el puntaje sin decidir de antemano qué importa más.

**¿Es válido comparar escolares con velocistas adultos?**
Es la limitación principal y se declara en cada resultado. No existe una referencia escolar equivalente con la misma vista y fase. Por eso las fallas se presentan como hipótesis y el uso principal es seguir al mismo atleta en el tiempo, donde la referencia funciona como escala común.

**¿Cómo evitan marcar fallas por error de medición?**
Con las tres condiciones de la sección 2 y con los controles de calidad del video: si el video no sirve, no se juzga. Con 2 DE, cerca del 4,6 % de los velocistas de referencia queda fuera en cada variable. La tasa real de falsos positivos se estimará con los datos de la validación.

**¿Por qué no usan los rótulos izquierda y derecha de MediaPipe?**
Porque en vista lateral el modelo los intercambia. Las piernas se identifican como A y B por alternancia de pasos, y la simetría se calcula entre ellas.

## Antecedente: el IPT v1 (reemplazado)
La primera versión combinaba tres sectores con pesos fijos (0,40 propulsión, 0,35 recobro y 0,25 simetría) y rangos "óptimos" de diseño, como 165° a 175° al despegue o 65° a 70° en el recobro. Los pesos y la mayoría de los rangos no tenían una fuente que los validara (ADR-016), y la simetría usaba rótulos izquierda/derecha poco fiables. El v1 se conserva solo para leer sesiones antiguas: no es comparable con el v3.

## Referencias
- Baker R, McGinley JL, Schwartz MH, et al. The Gait Profile Score and Movement Analysis Profile. Gait Posture. 2009;30(3):265-269.
- Efron B, Tibshirani RJ. An Introduction to the Bootstrap. Chapman & Hall; 1993.
- Miyashiro K, Nagahara R, Yamamoto K, Nishijima T. Kinematics of maximal speed sprinting with different running speed, leg length, and step characteristics. Front Sports Act Living. 2019;1:37.
- Schwartz MH, Rozumalski A. The Gait Deviation Index: a new comprehensive index of gait pathology. Gait Posture. 2008;28(3):351-357.
