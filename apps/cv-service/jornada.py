"""
IPT de la jornada (ADR-050): combina las pasadas válidas de un mismo atleta en un mismo día.

Un solo video aporta 3 a 6 pasos, y con tan pocos el IC 95 % de cada variable suele ser más ancho que ±2 DE de la
referencia: la variable queda «no comparable». La práctica habitual en biomecánica es registrar varias pasadas por
atleta y jornada. Aquí se combinan con un modelo de dos niveles (pasos dentro de pasadas):

- media de la jornada = media de todos los pasos;
- su error se estima con un ANOVA anidado de un factor:
  - si las pasadas difieren entre sí más de lo que varían los pasos dentro de cada una (cuadrado medio entre >
    cuadrado medio dentro), el error sale del cuadrado medio ENTRE pasadas, con k-1 grados de libertad;
  - si no, sale del cuadrado medio DENTRO, con N-k.
  Así, pasadas que no concuerdan agrandan el margen en vez de esconderse: el método no inventa precisión.

No se baja ninguna exigencia: cada variable pasa por la misma comparación (comparar_con_referencia), el mismo IPT y
el mismo motor de fallas y ejercicios que una pasada sola.

Reglas fijas (no se eligen pasadas según su resultado):
- mismo atleta, mismo día y mismo modelo de pose; las agrupa la API;
- entran TODAS las pasadas válidas: sprint, apoyos regulares, sin fallas de calidad del video y sin sospecha de
  cámara lenta no indicada. Las demás se informan con su motivo;
- un mismo archivo (misma huella SHA-256) entra una sola vez: subirlo dos veces no son dos pasadas.
"""
import math
from typing import Any, Dict, List, Optional

from cinematica_eventos import comparar_con_referencia, _t95
from metrics_engine import calculate_ipt_referenciado
from recomendaciones import generar_recomendaciones
from correcciones import prescripcion_desde_plan

MIN_PASADAS = 2

_T975 = {1: 12.71, 2: 4.30, 3: 3.18, 4: 2.78, 5: 2.57, 6: 2.45, 7: 2.36, 8: 2.31, 9: 2.26, 10: 2.23,
         12: 2.18, 15: 2.13, 20: 2.09, 25: 2.06, 30: 2.04}


def t975(df: int) -> float:
    """t de Student bilateral al 95 % para df grados de libertad (cota conservadora entre los valores tabulados)."""
    if df >= 31:
        return 1.96
    claves = [k for k in sorted(_T975) if k <= df]
    return _T975[claves[-1]] if claves else float("nan")


def motivo_exclusion(pasada: Dict[str, Any]) -> Optional[str]:
    """None si la pasada entra a la jornada; si no, por qué queda fuera."""
    ce = pasada.get("cinematica_eventos") or {}
    if not ce.get("variables"):
        return "Sin análisis por pasos."
    if ce.get("sospecha_camara_lenta"):
        return "Parece cámara lenta sin el factor indicado: reanalízala con el factor."
    if not (ce.get("es_sprint") or {}).get("es_sprint"):
        return "No se reconoció como sprint."
    if not (ce.get("regularidad") or {}).get("regular"):
        return "Apoyos detectados de forma irregular."
    fallas = [c.get("mensaje") for c in ((pasada.get("calidad_video") or {}).get("chequeos") or [])
              if c.get("estado") == "falla"]
    if fallas:
        return "Calidad del video insuficiente: " + " ".join(m for m in fallas if m)
    return None


def combinar_variable(partes: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Resumen de una variable con dos niveles. `partes`: el resumen de la variable en cada pasada (n, media, de)."""
    partes = [p for p in partes if p.get("n", 0) >= 1 and p.get("media") is not None]
    if not partes:
        return None
    k = len(partes)
    n_total = sum(p["n"] for p in partes)
    media = sum(p["n"] * p["media"] for p in partes) / n_total
    out = {"n": n_total, "media": round(media, 2), "pasadas": k}
    if k == 1:
        # Variable medida en una sola pasada: se conserva su propio IC (t con n-1), como en esa pasada.
        p = partes[0]
        if p.get("de") is not None and p["n"] >= 2:
            semi = _t95(p["n"]) * p["de"] / math.sqrt(p["n"])
            out.update(de=p["de"], ic95=[round(media - semi, 2), round(media + semi, 2)], gl=p["n"] - 1,
                       fuente_error="una_pasada")
        return out
    if n_total - k < 1:
        return out
    msw = sum((p["n"] - 1) * (p.get("de") or 0.0) ** 2 for p in partes) / (n_total - k)
    msb = sum(p["n"] * (p["media"] - media) ** 2 for p in partes) / (k - 1)
    if msb > msw:
        se, gl, fuente = math.sqrt(msb / n_total), k - 1, "entre_pasadas"
    else:
        se, gl, fuente = math.sqrt(msw / n_total), n_total - k, "dentro_de_pasadas"
    semi = t975(gl) * se
    out.update(de=round(math.sqrt(msw), 2), ic95=[round(media - semi, 2), round(media + semi, 2)], gl=gl,
               fuente_error=fuente)
    return out


def _precision_conservadora(precisiones: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """La mayor DE por cuadro de cada tipo entre las pasadas (la tolerancia de la jornada no es mejor que la peor)."""
    disponibles = [p for p in precisiones if p and p.get("disponible")]
    if not disponibles:
        return None
    tipos = set().union(*[(p.get("de_cuadro") or {}).keys() for p in disponibles])
    de = {t: max((p.get("de_cuadro") or {}).get(t) or 0.0 for p in disponibles) for t in tipos}
    return {"disponible": True, "de_cuadro": de, "origen": "mayor_entre_pasadas"}


def analizar_jornada(pasadas: List[Dict[str, Any]], edad: Optional[int]) -> Dict[str, Any]:
    """`pasadas`: [{session_id, cinematica_eventos, calidad_video, video_info, analisis_articular}].
    Devuelve la comparación, el IPT, las fallas con su consistencia entre pasadas y las recomendaciones."""
    incluidas, excluidas, huellas = [], [], {}
    # Se recorre de la más reciente a la más antigua: de un video repetido se conserva el último análisis.
    for p in reversed(pasadas):
        m = motivo_exclusion(p)
        huella = (p.get("video_info") or {}).get("sha256")
        if not m and huella and huella in huellas:
            m = f"Es el mismo video que la sesión {huellas[huella]}: se cuenta una sola vez."
        if not m and huella:
            huellas[huella] = p.get("session_id")
        (excluidas if m else incluidas).append({**p, "_motivo": m})
    incluidas.reverse()
    excluidas.reverse()
    base = {"metodo": "jornada_dos_niveles", "pasadas_incluidas": [p.get("session_id") for p in incluidas],
            "pasadas_excluidas": [{"session_id": p.get("session_id"), "motivo": p["_motivo"]} for p in excluidas]}
    if len(incluidas) < MIN_PASADAS:
        return {**base, "disponible": False,
                "motivo": f"Se necesitan al menos {MIN_PASADAS} pasadas válidas del mismo día; hay {len(incluidas)}."}

    ces = [p["cinematica_eventos"] for p in incluidas]
    claves = set().union(*[c["variables"].keys() for c in ces])
    variables = {}
    for clave in claves:
        r = combinar_variable([c["variables"].get(clave) or {} for c in ces])
        variables[clave] = r if r else {"n": 0}
    # Frecuencia: la comparación usa la media global (1 / tiempo de paso medio) de cada pasada.
    if "frecuencia_paso_hz" in variables and variables["frecuencia_paso_hz"].get("n"):
        globales = [(c["variables"].get("frecuencia_paso_hz") or {}) for c in ces]
        pares = [(g.get("n", 0), g.get("media_global")) for g in globales if g.get("media_global")]
        if pares:
            variables["frecuencia_paso_hz"]["media_global"] = round(
                sum(n * v for n, v in pares) / max(1, sum(n for n, _ in pares)), 2)

    comparacion = comparar_con_referencia(
        variables, min(float(c.get("fs_muestreo") or 0) for c in ces), edad, True,
        {"regular": True}, {"estable": all((c.get("apoyo_estable") or {}).get("estable") for c in ces)},
        {"es_sprint": True}, _precision_conservadora([c.get("precision") for c in ces]))
    ipt = calculate_ipt_referenciado(comparacion)

    # Consistencia de cada falla:
    # - en_pasadas: en cuántas pasadas quedó confirmada por sí sola (alteración en esa pasada);
    # - misma_direccion: en cuántas la media de la pasada está a más de 2 DE de la referencia hacia el mismo lado
    #   que la jornada. Una pasada con pocos pasos puede quedar «no comparable» aunque su media ya esté lejos: la
    #   jornada confirma lo que cada pasada sola no alcanzaba a demostrar.
    consistencia = {}
    for clave, item in comparacion.items():
        if item.get("estado") == "alteracion":
            propias = sum(1 for c in ces if ((c.get("comparacion") or {}).get(clave) or {}).get("estado") == "alteracion")
            ref = item.get("referencia") or {}
            lado = 1 if (variables[clave].get("media") or 0) > (ref.get("media") or 0) else -1
            misma = 0
            if ref.get("de"):
                for c in ces:
                    m = ((c.get("variables") or {}).get(clave) or {}).get("media")
                    if m is not None and (m - ref["media"]) * lado > 2 * ref["de"]:
                        misma += 1
            consistencia[clave] = {"en_pasadas": propias, "misma_direccion": misma, "de": len(ces)}
            item["consistencia_entre_pasadas"] = consistencia[clave]

    vis = [p.get("video_info") or {} for p in incluidas]
    tasas = [v.get("valid_rate_pct") for v in vis if isinstance(v.get("valid_rate_pct"), (int, float))]
    video_info = {
        "valid_rate_pct": min(tasas) if tasas else None,
        "valid_frames": sum(v.get("valid_frames") or 0 for v in vis),
        "low_confidence": any(v.get("low_confidence") for v in vis),
        "calidad_video": {"chequeos": [c for p in incluidas for c in ((p.get("calidad_video") or {}).get("chequeos") or [])]},
    }
    evaluadas = [((p.get("analisis_articular") or {}).get("articulaciones_evaluadas")) for p in incluidas]
    articular = {"articulaciones_evaluadas": min([e for e in evaluadas if isinstance(e, int)], default=None)}
    recomendaciones = generar_recomendaciones(ipt, articular, video_info, edad)
    prescripcion = prescripcion_desde_plan(recomendaciones)

    usadas = [k for k, v in comparacion.items() if v.get("estado") not in ("no_comparable", "insuficiente")]
    return {**base, "disponible": True,
            "ipt_score": ipt.get("ipt_score"), "ipt_ic95": ipt.get("ic95"), "motivo": ipt.get("motivo"),
            "pasos_totales": sum(((c.get("regularidad") or {}).get("pasos_medidos") or 0) for c in ces),
            "variables_comparables": usadas,
            "comparacion_referencia": comparacion, "variables": variables,
            "fallas_consistencia": consistencia,
            "recomendaciones": recomendaciones, "prescripcion": prescripcion,
            "advertencia": ("IPT de la jornada: combina todas las pasadas válidas del día con un modelo de dos niveles "
                            "(ADR-050). Cada pasada conserva su propio IPT, que es el que se usa para la "
                            "repetibilidad.")}
