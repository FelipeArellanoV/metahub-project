"""
V de Aiken por ítem y criterio, con intervalo de confianza score (ADR-033).

V = S / (n (c - 1)), con S = suma de (calificación - mínimo de la escala), n jueces y c categorías
(Aiken, 1985, Educ Psychol Meas 45(1):131-142). El intervalo es el método score de Wilson aplicado a V
(Penfield y Giacobbi, 2004), tratando V como una proporción de n (c - 1) ensayos.

El umbral de aceptación lo aprueba el profesor guía antes de la jornada. Por defecto se marca como "aceptado" el ítem
con V >= 0,70 y límite inferior del IC >= 0,50: son VALORES DE DISEÑO, no tomados de una norma.

Uso:
    python analysis/validacion_expertos/aiken_v.py instrumento_respondido.csv [--v-min 0.70] [--li-min 0.50]
Escribe <entrada>_aiken.csv con una fila por ítem y criterio.
"""
import argparse
import csv
import math
import re

Z95 = 1.959964


def aiken_v(calificaciones, minimo=1, maximo=4):
    """V de Aiken para una lista de calificaciones enteras en [minimo, maximo]."""
    n = len(calificaciones)
    if n == 0:
        return None
    k = maximo - minimo
    for x in calificaciones:
        if not (minimo <= x <= maximo):
            raise ValueError(f"Calificación fuera de la escala: {x}")
    return sum(x - minimo for x in calificaciones) / (n * k)


def ic_score(v, n, k, z=Z95):
    """IC score (Wilson) de V con n jueces y k = c - 1 (Penfield y Giacobbi, 2004)."""
    m = n * k
    centro = 2 * m * v + z * z
    radio = z * math.sqrt(4 * m * v * (1 - v) + z * z)
    den = 2 * (m + z * z)
    return max(0.0, (centro - radio) / den), min(1.0, (centro + radio) / den)


def leer(ruta):
    with open(ruta, encoding="utf-8-sig", newline="") as fh:
        filas = list(csv.reader(fh, delimiter=";"))
    i = next(i for i, f in enumerate(filas) if f and f[0] == "id")
    cab = filas[i]
    return cab, [dict(zip(cab, f)) for f in filas[i + 1:] if f and f[0]]


def analizar(ruta, v_min=0.70, li_min=0.50, minimo=1, maximo=4):
    cab, items = leer(ruta)
    criterios = sorted({m.group(2) for c in cab if (m := re.match(r"E(\d+)_(\w+)$", c)) and m.group(2) != "comentario"})
    salida = []
    for it in items:
        for crit in criterios:
            notas = [int(it[c]) for c in cab if re.fullmatch(rf"E\d+_{crit}", c) and it.get(c, "").strip()]
            if not notas:
                continue
            v = aiken_v(notas, minimo, maximo)
            li, ls = ic_score(v, len(notas), maximo - minimo)
            salida.append({"id": it["id"], "criterio": crit, "jueces": len(notas), "V": round(v, 3),
                           "IC95_inf": round(li, 3), "IC95_sup": round(ls, 3),
                           "aceptado": "sí" if v >= v_min and li >= li_min else "revisar"})
    return salida


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada")
    ap.add_argument("--v-min", type=float, default=0.70)
    ap.add_argument("--li-min", type=float, default=0.50)
    a = ap.parse_args()
    res = analizar(a.entrada, a.v_min, a.li_min)
    destino = re.sub(r"\.csv$", "", a.entrada) + "_aiken.csv"
    with open(destino, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["id", "criterio", "jueces", "V", "IC95_inf", "IC95_sup", "aceptado"],
                           delimiter=";")
        w.writeheader()
        w.writerows(res)
    revisar = [r for r in res if r["aceptado"] != "sí"]
    print(f"{len(res)} evaluaciones; {len(revisar)} a revisar. Resultado en {destino}")


if __name__ == "__main__":
    main()
