"""Exporta las medidas por paso de un análisis de MetaHub para validarlas en Kinovea (ADR-028).

Uso:
    python analysis/exportar_eventos.py analisis.json carpeta_salida [--factor 4]

`analisis.json` es el análisis guardado de una sesión (columna sessions.analysis) o la respuesta completa del
servicio de visión. Se obtiene, por ejemplo, con:
    docker compose exec -T db psql -U postgres -d metahub_db -At -c "SELECT analysis FROM sessions WHERE id=12" > analisis.json

Genera en la carpeta de salida:
  - sistema_eventos.csv     valores de MetaHub por paso. NO se entrega a los observadores hasta que terminen.
  - planilla_observador.csv una fila por paso, con una VENTANA de tiempo del video donde buscarlo y las columnas
                            que el observador llena: el instante de contacto y de despegue que él mismo elige, y los
                            ángulos medidos en esos cuadros. La ventana no revela el cuadro que eligió MetaHub.

Los tiempos están en segundos DEL ARCHIVO DE VIDEO (lo que muestra Kinovea): tiempo real × factor de cámara lenta.
"""
import csv
import json
import os
import sys

COLUMNAS_OBSERVADOR = ["t_contacto_s", "t_despegue_s", "rodilla_contacto", "rodilla_despegue", "muslo_contacto",
                       "muslo_despegue", "muslo_contralateral_contacto", "rodilla_min_balanceo"]
VARIABLES = COLUMNAS_OBSERVADOR[2:]


def cinematica(analisis):
    """Admite el análisis guardado o la respuesta completa del servicio."""
    ce = analisis.get("cinematica_eventos") or {}
    if not ce.get("pasos"):
        sys.exit("El análisis no trae medición por paso (cinematica_eventos.pasos): es anterior a ADR-023 o el video "
                 "no tuvo pasos detectables.")
    return ce


def factor_de(analisis, forzado=None):
    if forzado:
        return float(forzado)
    f = (analisis.get("video_info") or {}).get("factor_camara_lenta")
    if f is None:
        sys.exit("El análisis no informa el factor de cámara lenta. Indícalo con --factor (1 si el video es normal).")
    return float(f)


def filas_por_paso(analisis, factor):
    """Una fila por paso con los tiempos en el archivo de video y una ventana que contiene el paso."""
    pasos = cinematica(analisis)["pasos"]
    filas = []
    for i, p in enumerate(pasos, start=1):
        td, to = p["t_contacto"] * factor, p["t_despegue"] * factor
        ant = pasos[i - 2]["t_despegue"] * factor if i > 1 else None
        sig = pasos[i]["t_contacto"] * factor if i < len(pasos) else None
        # Ventana: desde la mitad del vuelo anterior hasta la mitad del vuelo siguiente.
        desde = (ant + td) / 2 if ant is not None and ant < td else max(0.0, td - 0.15 * factor)
        hasta = (to + sig) / 2 if sig is not None and sig > to else to + 0.15 * factor
        fila = {"paso": i, "pierna": p.get("pierna") or "", "ventana_desde_s": round(desde, 3),
                "ventana_hasta_s": round(hasta, 3), "t_contacto_s": round(td, 3), "t_despegue_s": round(to, 3)}
        for v in VARIABLES:
            fila[v] = p.get(v, "")
        filas.append(fila)
    return filas


def escribir(filas, carpeta):
    os.makedirs(carpeta, exist_ok=True)
    base = ["paso", "pierna", "ventana_desde_s", "ventana_hasta_s"]
    with open(os.path.join(carpeta, "sistema_eventos.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=base + COLUMNAS_OBSERVADOR)
        w.writeheader()
        w.writerows(filas)
    with open(os.path.join(carpeta, "planilla_observador.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=base + COLUMNAS_OBSERVADOR)
        w.writeheader()
        for fila in filas:
            w.writerow({**{k: fila[k] for k in base}, **{k: "" for k in COLUMNAS_OBSERVADOR}})


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    forzado = argv[argv.index("--factor") + 1] if "--factor" in argv else None
    with open(argv[0], encoding="utf-8-sig") as f:
        analisis = json.load(f)
    filas = filas_por_paso(analisis, factor_de(analisis, forzado))
    escribir(filas, argv[1])
    print(f"{len(filas)} pasos exportados a {argv[1]} (sistema_eventos.csv y planilla_observador.csv).")


if __name__ == "__main__":
    main(sys.argv[1:])
