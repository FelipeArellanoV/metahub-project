# ADR-032: detección robusta en video real (4K, carrera rápida, huecos breves)

- Estado: aceptado
- Fecha: 2026-11-28
- Relacionado: ADR-019 (calidad de video), ADR-023 (medición por evento), ADR-028 (validación)

## Contexto
Seis clips reales grabados el 2026-11-27 con celular (3840×2160, ~59 cuadros/s, 4–5 s) fueron todos rechazados. Al revisarlos cuadro a cuadro se encontraron tres causas del sistema, aparte de las del propio video:

1. **Detección.** El atleta se perdía en buena parte de los cuadros en que estaba claramente visible: entre 11 % y 45 % de detección en 5 de los 6 clips. Con el mismo modelo, reducir el cuadro 4K a 1920 px de lado mayor ya mejoraba la detección. La pérdida restante se concentraba en cuadros sueltos de carrera rápida.
2. **Huecos de un cuadro.** El detector de apoyos exige las dos piernas en cada cuadro, y un hueco sin pierna cortaba el apoyo. Como además el apoyo debía estar rodeado de cuadros detectados, bastaba un cuadro sin una pierna para descartar el apoyo entero.
3. **Saltos del estimador.** El punto del pie apoyado saltaba 30–40 px durante 1–2 cuadros, con una pierna de ~430 px y una tolerancia de suelo de 13 px. Cada apoyo real (0,12–0,17 s) quedaba partido en fragmentos de 1–3 cuadros. Por eso los tiempos de apoyo salían de 0,02 s, físicamente imposibles.

## Decisión

### 1. Detección por cuadro con búsqueda en recorte
- **Se descartó el modo VIDEO de MediaPipe.** Sigue al atleta, pero aplica un filtro temporal interno que suaviza posiciones y visibilidad. En el video de muestra, la visibilidad del tobillo bajó de ~0,6 a ~0,3 y los cuadros válidos de 100 % a 73 %. Un suavizado opaco desplaza los extremos articulares y los instantes de contacto, y eso no es defendible.
- **Se mantiene el modo IMAGEN:** cada cuadro se estima por separado.
- **Reducción solo para el detector.** El cuadro se reduce a `MAX_LADO_DETECCION` (1920 px) únicamente en la copia que recibe el detector. Los puntos vuelven a los píxeles del video original, y la calidad del video se mide sobre el cuadro original.
- **Búsqueda en recorte.** Si el cuadro completo no da pose, se vuelve a buscar en un recorte del cuadro original centrado en la última pose encontrada:
  - el recorte es la caja de los puntos × 1,6;
  - solo se usa si esa pose tiene menos de 0,25 s.

  El recorte solo indica dónde buscar: no mezcla ni promedia puntos entre cuadros.
- **Registro.** `video_info.frames_pose_por_recorte` informa cuántos cuadros se obtuvieron así.

### 2. Huecos breves en la detección de apoyos (`cinematica_eventos.detectar_apoyos`)
- **Umbral.** `HUECO_MAX_S = 0,035 s` (2 cuadros a 60 Hz). Un vuelo real dura 0,08 s o más incluso en élite, así que un hueco de esa duración no puede ser un vuelo.
- **Relleno.** Los huecos de detección de hasta ese largo se rellenan por interpolación lineal, solo para detectar el evento.
- **Unión.** Dos tramos en el suelo separados por hasta ese largo se unen. La regla de ADR-023 sigue separándolos si el pie avanza (pie nuevo).
- **Instantes medidos.** El contacto y el despegue siempre quedan en cuadros medidos. Ángulos y distancias se miden solo en cuadros medidos.
- **Nivel del suelo.** Se estima solo con cuadros medidos.
- **Prominencia.** La ventana pasa de 6 muestras a `PROMINENCIA_VENTANA_S = 0,10 s`. Es lo mismo a 60 Hz, pero a 240 Hz las 6 muestras cubrían solo 25 ms.

### 3. Modelo de pose
Sigue `pose_landmarker_lite`, porque el error del método frente a Kinovea (`ERROR_METODO_PILOTO_GRADOS`) se midió con él. En los clips de prueba, el modelo `heavy` dio tiempos de apoyo más plausibles (0,12–0,17 s, contra 0,07–0,15 s del lite) con ~30 % más de tiempo de proceso. Cambiarlo exige repetir la medición del error del método (PROTOCOLO_VALIDACION).

## Resultado en los clips del 2026-11-27

| Clip | Encuadre | Detección antes → después | Eventos (lite) |
|---|---|---|---|
| 145029 | cámara que gira | 21 % → 85 % | < 4 contactos seguidos |
| 145044 | cámara que gira | 11 % → 61 % | < 4 contactos seguidos |
| 145128 | cámara que gira | 45 % → 72 % | sin secuencia regular |
| 145136 | cámara que gira | 60 % → 71 % | < 4 contactos seguidos |
| 145214 | fija, lateral | 32 % → 38 % (100 % mientras está en cuadro) | **válido: 4 apoyos regulares** |
| 145226 | fija, en diagonal | 16 % → 38 % (~100 % en cuadro) | < 4 contactos seguidos |

Notas sobre la tabla:
- En los clips de cámara fija, la detección es baja porque el atleta está en cuadro solo ~1,5 s de los ~4 s.
- En 145214 el ritmo medido es de 2,9 pasos/s. El sistema lo clasifica correctamente como trote y no lo compara con la referencia de sprint.

## Consecuencias
- Los videos 4K y la carrera rápida ya no pierden al atleta por limitaciones del detector.
- Un cuadro sin una pierna ya no anula un apoyo.
- No se suaviza ninguna medición.
- Sigue siendo condición del protocolo grabar con:
  - cámara fija y perpendicular a la carrera;
  - el atleta en cuadro varios pasos (≥ 3 s);
  - carrera a velocidad de sprint.
