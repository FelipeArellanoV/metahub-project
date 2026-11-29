# ADR-029: una falla debe quedar confirmada por los pasos del atleta

- Estado: aceptado
- Fecha: 2026-11-25
- Relacionado: ADR-023 (medición por evento), ADR-027 (corrección según el error)

## Contexto
Hasta ahora, una variable era falla si cumplía dos condiciones:
- la **media** de los pasos se alejaba más de 2 DE de la referencia;
- la diferencia superaba el error del método.

Con pocos pasos (el mínimo es 3) y mucha variación entre ellos, esa media puede quedar fuera de 2 DE por azar. Por ejemplo, una media de 60° en el recobro, con pasos de entre 38° y 82°, no permite afirmar que el atleta lleva el talón bajo.

## Decisión
Se agrega una tercera condición: el **IC 95 % de la media de los pasos** (t de Student) debe quedar entero más allá del límite de 2 DE, en el sentido del alejamiento.

| Estado | Condición | ¿Falla? |
|---|---|---|
| Dentro de la referencia | \|z\| ≤ 2 | No |
| Dentro del error del método | \|z\| > 2, pero \|diferencia\| ≤ error del método | No |
| No confirmada por los pasos (nuevo) | \|z\| > 2 y supera el error, pero el IC de los pasos cruza el límite de 2 DE | No |
| Alteración | Las tres condiciones | Sí: hallazgo y corrección (ADR-027) |

- Una variable "no confirmada" sigue siendo comparable y su z entra al IPT. Lo que no se hace es afirmar la falla ni prescribir.
- En el seguimiento, una falla anterior que ahora está "no confirmada" **no** se da por corregida, porque la media sigue fuera de 2 DE.
- La frecuencia de paso no usa este criterio, porque su media global no es la media de los valores por paso.
- Las variables sin error del método medido (porcentajes y tiempos) lo declaran en el hallazgo.

## Por qué importa
Cada variable con el criterio de 2 DE marca a cerca del 4,6 % de los velocistas de la propia referencia. Con hasta 11 variables, un atleta parecido a la referencia puede mostrar alguna diferencia por azar. El error del método y la confirmación por los pasos reducen esos falsos positivos. Además, cada hallazgo se presenta como una hipótesis para el entrenador.

## Consecuencias
- Hay menos fallas declaradas con videos de pocos pasos o con pasos irregulares, y cada una está mejor fundamentada.
- La tasa real de falsos positivos se podrá estimar con los datos de la jornada de validación (ADR-028).
- Pruebas: cv-service +1, con una falla confirmada y otra no confirmada sobre la misma media.
