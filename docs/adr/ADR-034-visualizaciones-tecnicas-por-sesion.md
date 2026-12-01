# ADR-034: visualizaciones técnicas por sesión (mapa del cuerpo, secuencia del paso y estela)

- Estado: aceptado
- Fecha: 2026-11-30
- Relacionado: ADR-023 (medición por evento), ADR-031 (fotogramas clave), ADR-033 (base de evidencia)

## Contexto
El análisis se mostraba con números (z, DE, tablas), difíciles de leer para un escolar y lentos de interpretar para un profesor en la pista. El autor eligió tres propuestas visuales de un conjunto de seis: el mapa del cuerpo, la secuencia del paso y la estela del pie y la cadera. Descartó una versión por curso.

## Decisión
Cada sesión de cada alumno tiene tres vistas, en Revisiones (las ven el entrenador y el alumno). Se cargan a pedido.

1. **Mapa del cuerpo** (`zonasCuerpo`):
   - una silueta esquemática de perfil con tres zonas (pie, rodilla, muslo y cadera) más el ritmo;
   - cada zona toma el estado de su peor variable: falla confirmada, fuera de 2 DE sin confirmar, dentro de la referencia o no comparable;
   - al tocar una zona se ven sus variables (valor, referencia, z y estado) y la corrección del hallazgo;
   - tronco y brazos van en gris, porque la referencia no los incluye;
   - no necesita video.
2. **Secuencia del paso** (`cuadrosDelPaso`):
   - de 7 a 8 cuadros del paso típico, del contacto al contacto siguiente del mismo tramo, superpuestos en una sola imagen;
   - el paso típico es el de pie al contacto más cercano a la media del alumno;
   - el contacto y el despegue se marcan en el cuadro más cercano a su instante medido;
   - las figuras salen de la trayectoria de pose del video, con cámara lenta incluida; con cámara fija, su separación es el avance real.
3. **Estela** (`estela`, en `PoseVideo`):
   - sobre el video, el recorrido de cada pie (punta, o tobillo si no se ve) y de la cadera en los últimos 0,6 s, desvaneciéndose;
   - cada estela se activa o desactiva por separado.

Revisiones recibe ahora `tieneVideo` (un booleano, no la dirección del video), para no ofrecer la secuencia ni la estela en sesiones sin video.

## Límites
- La silueta del mapa es un esquema, no la postura del alumno; solo los colores son suyos.
- La secuencia y la estela heredan los límites de la detección 2D: perspectiva, oclusión de la pierna lejana y saltos del estimador.
- Con cámara en mano, la separación entre figuras y la estela no representan el avance real.

## Consecuencias
- El profesor y el alumno ven la falla en el cuerpo y en el tiempo, no solo como cifra.
- Pruebas: frontend 79 (`visualizaciones.test.mjs`). Se revisó en el teléfono (390×844) con la sesión de demostración #13 y el video real de la sesión #7.
