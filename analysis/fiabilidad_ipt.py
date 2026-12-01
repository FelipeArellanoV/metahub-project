"""Fiabilidad test-retest del IPT v3 y de cada variable (ADR-028).

Uso:
    python analysis/fiabilidad_ipt.py pasadas.csv [salida.json]

`pasadas.csv`: una fila por pasada, con las columnas `atleta`, `pasada` y una columna por medida (`ipt` y, si se
quiere, variables como `rodilla_min_balanceo`). Se exporta desde la base con exportar_pasadas.sql (ver el protocolo).
Las pasadas de un mismo atleta deben grabarse el mismo día, en las mismas condiciones y sin intervención técnica entre
ellas: así la diferencia entre pasadas es error de medición más variabilidad propia del atleta.

Para cada medida informa ICC(A,1) con IC 95 % y su nivel (Koo y Li, 2016), SEM y MDC95 (Weir, 2005).
El MDC95 es el menor cambio entre dos sesiones que supera el error con un 95 % de confianza: el criterio que debería
usar la app para decir "cambio real" una vez medido.
Solo entran los atletas con el mismo número de pasadas válidas (se usa el mínimo común, desde la primera).
"""
import csv
import json
import sys
from collections import defaultdict

from estadistica_fiabilidad import icc_a1, interpretar_icc, redondear, sem_mdc


def leer(ruta):
    datos = defaultdict(lambda: defaultdict(dict))     # medida -> atleta -> pasada -> valor
    with open(ruta, newline="", encoding="utf-8-sig") as f:
        lector = csv.DictReader(f)
        medidas = [c for c in lector.fieldnames if c not in ("atleta", "pasada")]
        for r in lector:
            for m in medidas:
                v = (r.get(m) or "").strip().replace(",", ".")
                if v != "":
                    datos[m][r["atleta"].strip()][int(r["pasada"])] = float(v)
    return datos


def matriz(por_atleta):
    """Atletas × pasadas con el mínimo número común de pasadas (al menos 2)."""
    listas = {a: [p[k] for k in sorted(p)] for a, p in por_atleta.items() if len(p) >= 2}
    if not listas:
        return [], 0
    k = min(len(v) for v in listas.values())
    return [v[:k] for v in listas.values()], k


def analizar(datos):
    res = {}
    for medida, por_atleta in datos.items():
        m, k = matriz(por_atleta)
        icc = icc_a1(m) if len(m) >= 3 else None
        if not icc:
            res[medida] = {"n_atletas": len(m), "motivo": "Se necesitan al menos 3 atletas con 2 o más pasadas válidas."}
            continue
        res[medida] = {"n_atletas": icc["n"], "pasadas": k, "ICC_A1": icc["icc"], "ic95": icc["ic95"],
                       "nivel": interpretar_icc(icc), **sem_mdc(icc),
                       "media": sum(sum(f) for f in m) / (len(m) * k),
                       "preliminar": icc["n"] < 10}
    return res


def main(argv):
    if not argv:
        sys.exit(__doc__)
    res = redondear(analizar(leer(argv[0])), 3)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    if len(argv) > 1:
        with open(argv[1], "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main(sys.argv[1:])
