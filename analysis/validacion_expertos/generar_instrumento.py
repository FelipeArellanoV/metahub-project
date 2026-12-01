"""
Instrumento de juicio de expertos para la base de evidencia (ADR-033).

Genera una planilla CSV (UTF-8 con BOM, separador ';' para Excel en español) con un ítem por regla:
- R-xx: variable + sentido del error -> objetivo de corrección (o "sin corrección").
- F-xx: ficha de evidencia de cada objetivo (relevancia y corrección).
- E-xx: cada ejercicio del plan con su respaldo.
Cada experto califica pertinencia, claridad y seguridad de 1 a 4 (Aiken, 1985) y puede comentar.

Uso (desde la raíz del repositorio):
    python analysis/validacion_expertos/generar_instrumento.py instrumento.csv
"""
import csv
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "apps", "cv-service"))

from correcciones import CORRECCION_POR_SENTIDO, OBJETIVOS  # noqa: E402
from evidencia import ASIMETRIA, BIBLIOGRAFIA, EVIDENCIA_EJERCICIO, FICHAS, NIVELES, VERSION  # noqa: E402
from referencias import REFERENCIA_MAXIMA_VELOCIDAD  # noqa: E402

CRITERIOS = ("pertinencia", "claridad", "seguridad")
ESCALA = "1 = nada; 2 = poco; 3 = bastante; 4 = totalmente"


def _refs(ids):
    return " | ".join(BIBLIOGRAFIA[r]["cita"] for r in ids)


def items():
    out = []
    etiquetas = REFERENCIA_MAXIMA_VELOCIDAD["variables"]
    for i, ((var, sentido), obj) in enumerate(sorted(CORRECCION_POR_SENTIDO.items()), start=1):
        etq = etiquetas.get(var, {}).get("etiqueta", var)
        enunciado = (f"Si «{etq}» es {sentido} que la referencia, el objetivo de corrección es "
                     f"«{OBJETIVOS[obj]['nombre']}»: {OBJETIVOS[obj]['que_corregir']}" if obj else
                     f"Si «{etq}» es {sentido} que la referencia, NO se prescribe corrección técnica "
                     "(puede deberse a la velocidad, la estatura, la edad o el estilo).")
        out.append({"id": f"R-{i:02d}", "tipo": "regla", "enunciado": enunciado, "nivel": "", "referencias": ""})
    out.append({"id": "R-asim", "tipo": "regla",
                "enunciado": "Las diferencias entre piernas se informan sin prescribir ejercicios. " + ASIMETRIA["texto"],
                "nivel": ASIMETRIA["nivel"], "referencias": _refs(ASIMETRIA["referencias"])})
    for i, (obj, f) in enumerate(FICHAS.items(), start=1):
        for parte in ("relevancia", "correccion"):
            b = f[parte]
            out.append({"id": f"F-{i:02d}{parte[0]}", "tipo": f"ficha_{parte}",
                        "enunciado": f"{OBJETIVOS[obj]['nombre']} — {parte}: {b['texto']}",
                        "nivel": b["nivel"], "referencias": _refs(b["referencias"])})
    vistos = set()
    for obj in FICHAS:
        for e in OBJETIVOS[obj]["ejercicios"]:
            if e["catalogo_id"] in vistos:
                continue
            vistos.add(e["catalogo_id"])
            b = EVIDENCIA_EJERCICIO[e["catalogo_id"]]
            out.append({"id": f"E-{e['catalogo_id']}", "tipo": "ejercicio",
                        "enunciado": f"{e['nombre']} ({e['fase']}): {b['texto']}",
                        "nivel": b["nivel"], "referencias": _refs(b["referencias"])})
    return out


def main(destino, expertos=5):
    filas = items()
    with open(destino, "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow([f"Instrumento de juicio de expertos — base de evidencia MetaHub, versión {VERSION}"])
        w.writerow([f"Escala para cada criterio: {ESCALA}. Niveles de evidencia: " +
                    "; ".join(f"{k}: {v}" for k, v in NIVELES.items())])
        cab = ["id", "tipo", "enunciado", "nivel_evidencia", "referencias"]
        for j in range(1, expertos + 1):
            cab += [f"E{j}_{c}" for c in CRITERIOS] + [f"E{j}_comentario"]
        w.writerow(cab)
        for f in filas:
            w.writerow([f["id"], f["tipo"], f["enunciado"], f["nivel"], f["referencias"]] + [""] * (4 * expertos))
    print(f"{len(filas)} ítems escritos en {destino}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "instrumento_expertos.csv")
