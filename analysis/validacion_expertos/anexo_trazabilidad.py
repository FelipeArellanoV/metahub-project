"""
Anexo de trazabilidad de las correcciones (ADR-033), generado desde el código.

Para cada regla "variable + sentido del error" muestra el objetivo de corrección, el nivel de evidencia de su
relevancia y de su corrección, y los ejercicios con su propio nivel. Agrega la bibliografía completa. Antes de
escribir, audita la coherencia de la base y se detiene si algo no cuadra: así el anexo nunca describe una base
incoherente.

Uso (desde la raíz del repositorio):
    python analysis/validacion_expertos/anexo_trazabilidad.py docs/ANEXO_TRAZABILIDAD.md
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "apps", "cv-service"))

from correcciones import CORRECCION_POR_SENTIDO, OBJETIVOS  # noqa: E402
from evidencia import (ASIMETRIA, BIBLIOGRAFIA, EVIDENCIA_EJERCICIO, FICHAS, NIVELES,  # noqa: E402
                       VERSION)
from referencias import REFERENCIA_MAXIMA_VELOCIDAD  # noqa: E402

NOMBRE_NIVEL = {"A": "A", "B": "B", "C": "C", "D": "D", "en_contra": "En contra"}


def _autor(ref_id):
    cita = BIBLIOGRAFIA[ref_id]["cita"]
    primero = cita.split(",")[0].split(" ")
    apellido = " ".join(primero[:-1]) or primero[0]
    anio = next((t[:4] for t in cita.replace(";", " ").split() if t[:4].isdigit() and t[:2] in ("19", "20")), "s. f.")
    sufijo = {"haugen_2018_frontside": "a", "haugen_2018_asimetria": "b"}.get(ref_id, "")
    return f"{apellido} ({anio}{sufijo})"


def auditoria():
    """Comprobaciones de coherencia. Devuelve la lista de problemas (vacía si todo cuadra)."""
    problemas = []
    for (var, sentido), obj in CORRECCION_POR_SENTIDO.items():
        if obj and obj not in FICHAS:
            problemas.append(f"La regla {var}/{sentido} lleva a «{obj}», que no tiene ficha de evidencia.")
    for obj, f in FICHAS.items():
        for parte in ("relevancia", "correccion"):
            for r in f[parte]["referencias"]:
                if r not in BIBLIOGRAFIA:
                    problemas.append(f"{obj}.{parte} cita «{r}», que no está en la bibliografía.")
        for e in OBJETIVOS[obj]["ejercicios"]:
            if e["catalogo_id"] not in EVIDENCIA_EJERCICIO:
                problemas.append(f"El ejercicio {e['catalogo_id']} de «{obj}» no tiene respaldo.")
    for k, b in list(EVIDENCIA_EJERCICIO.items()) + [("asimetria", ASIMETRIA)]:
        if b["nivel"] not in NIVELES:
            problemas.append(f"{k}: nivel «{b['nivel']}» desconocido.")
    usadas = {r for f in FICHAS.values() for p in ("relevancia", "correccion") for r in f[p]["referencias"]}
    usadas |= {r for b in EVIDENCIA_EJERCICIO.values() for r in b["referencias"]} | set(ASIMETRIA["referencias"])
    sobrantes = set(BIBLIOGRAFIA) - usadas - {"miyashiro_2019", "chatzilazaridis_2024", "lloyd_2014_consenso",
                                              "meyers_2017", "benz_2016", "li_2022", "rumpf_2012"}
    for r in sorted(sobrantes):
        problemas.append(f"La referencia «{r}» no respalda ninguna ficha ni ejercicio.")
    return problemas


def markdown():
    etiquetas = REFERENCIA_MAXIMA_VELOCIDAD["variables"]
    lineas = [f"# Anexo A. Trazabilidad de las correcciones (base de evidencia {VERSION})", "",
              "Generado desde el código de MetaHub (`analysis/validacion_expertos/anexo_trazabilidad.py`). Cada fila es "
              "una regla de la aplicación; los niveles se definen al final.", "",
              "| Variable | Sentido | Objetivo de corrección | Relevancia | Corrección | Ejercicios (nivel) |",
              "| --- | --- | --- | --- | --- | --- |"]
    for (var, sentido), obj in sorted(CORRECCION_POR_SENTIDO.items()):
        etq = etiquetas.get(var, {}).get("etiqueta", var)
        if not obj:
            lineas.append(f"| {etq} | {sentido} | Sin corrección técnica | — | — | — |")
            continue
        f = FICHAS[obj]
        rel = f"{NOMBRE_NIVEL[f['relevancia']['nivel']]}: " + "; ".join(_autor(r) for r in f["relevancia"]["referencias"])
        cor = f"{NOMBRE_NIVEL[f['correccion']['nivel']]}: " + "; ".join(_autor(r) for r in f["correccion"]["referencias"])
        ej = "; ".join(f"{e['catalogo_id']} {e['nombre']} ({NOMBRE_NIVEL[EVIDENCIA_EJERCICIO[e['catalogo_id']]['nivel']]})"
                       for e in OBJETIVOS[obj]["ejercicios"])
        lineas.append(f"| {etq} | {sentido} | {OBJETIVOS[obj]['nombre']} | {rel} | {cor} | {ej} |")
    lineas.append("| Diferencia entre piernas | cualquiera | Se informa, sin ejercicios | "
                  f"{NOMBRE_NIVEL[ASIMETRIA['nivel']]}: " + "; ".join(_autor(r) for r in ASIMETRIA["referencias"]) +
                  " | — | — |")
    lineas += ["", "**Niveles de evidencia.** " + " ".join(f"{NOMBRE_NIVEL[k]}: {v}" for k, v in NIVELES.items()), "",
               "## Bibliografía de la base", "", "| Id | Referencia | Tipo de estudio | Población |", "| --- | --- | --- | --- |"]
    for k, b in sorted(BIBLIOGRAFIA.items()):
        doi = f" doi:{b['doi']}" if b.get("doi") else ""
        lineas.append(f"| {k} | {b['cita']}{doi} | {b['tipo'].replace('_', ' ')} | {b['poblacion'] or '—'} |")
    return "\n".join(lineas) + "\n"


def json_frontend():
    """Nivel de evidencia de cada ejercicio para el catálogo del frontend (misma fuente que el anexo)."""
    return {"version": VERSION,
            "ejercicios": {k: {"nivel": b["nivel"], "texto": b["texto"],
                               "citas": [BIBLIOGRAFIA[r]["cita"] for r in b["referencias"]]}
                           for k, b in sorted(EVIDENCIA_EJERCICIO.items())}}


if __name__ == "__main__":
    p = auditoria()
    if p:
        print("La base de evidencia no es coherente:\n- " + "\n- ".join(p))
        sys.exit(1)
    destino = sys.argv[1] if len(sys.argv) > 1 else "ANEXO_TRAZABILIDAD.md"
    with open(destino, "w", encoding="utf-8") as fh:
        fh.write(markdown())
    import json
    raiz = os.path.join(os.path.dirname(__file__), "..", "..")
    js = os.path.join(raiz, "apps", "frontend", "src", "services", "evidenciaEjercicios.json")
    with open(js, "w", encoding="utf-8") as fh:
        json.dump(json_frontend(), fh, ensure_ascii=False, indent=1)
        fh.write(chr(10))
    print(f"Auditoría sin problemas. Anexo escrito en {destino} y niveles de ejercicios en {js}")
