"""
Tramo del corredor y zoom de búsqueda (ADR-036).

Problema (videos reales del 30-11): con la cámara fija y lejos, el atleta ocupa 12-22 % del alto del cuadro, entra y
sale del encuadre y a veces hay otras personas. Entonces:
  - el detector de MediaPipe pierde al atleta o estima mal sus puntos, porque lo recibe muy chico;
  - si hay otra persona, el detector (una pose por cuadro) a veces toma a esa persona;
  - los segundos sin nadie corriendo cuentan como "persona no detectada" en la calidad del video.

Solución, en dos pasadas:
  1. Pasada de planificación a <= PLAN_HZ cuadros/s con la detección normal. Las detecciones se encadenan en pistas
     por continuidad de posición; el corredor es la pista que más se desplaza en horizontal.
  2. Pasada de análisis: dentro del tramo del corredor, cada cuadro se estima en un recorte de tamaño y altura fijos
     que sigue al corredor solo en horizontal (zoom de búsqueda), y los puntos se llevan de vuelta a coordenadas del
     cuadro completo. Una detección lejos de la pista se descarta (otra persona). Fuera del tramo no se analiza.

Qué NO hace: no inventa cuadros ni suaviza puntos entre cuadros (cada cuadro se estima por separado, como en
ADR-032), y no cambia ningún umbral. El zoom no agrega detalle a la imagen: el chequeo de tamaño del atleta se
sigue midiendo sobre el cuadro original, porque la precisión depende de los píxeles reales del cuerpo.
"""
import numpy as np

PLAN_HZ = 30.0               # cuadros/s de la pasada de planificación (tiempo del archivo)
MIN_DETECCIONES_PISTA = 5    # detecciones mínimas para aceptar una pista como el corredor
SALTO_MAX_BASE = 0.04        # salto horizontal máximo entre detecciones encadenadas (fracción del ancho) ...
SALTO_MAX_POR_CUADRO = 0.04  # ... más esto por cada cuadro de planificación transcurrido
HUECO_MAX_CUADROS = 6        # cuadros de planificación sin detección que todavía no cortan la pista
MARGEN_TRAMO_S = 0.10        # margen antes y después del tramo detectado
ZOOM_ALTURA_MAX = 0.30       # se hace zoom si el cuerpo ocupa menos de esta fracción del alto del cuadro
ZOOM_ALTURA_OBJETIVO = 0.38  # fracción del alto del recorte que ocupa el cuerpo con el zoom
ZOOM_MIN = 1.25              # un zoom menor no vale la pena
RECORTE_ALTO_MIN_PX = 160    # recorte mínimo (px del video original)
DESVIO_MAX_ALTURAS = 1.5     # detección descartada si su cadera se aleja más de esto (en alturas de cuerpo) de la pista
VENTANA_SUAVIZADO = 9        # cuadros de planificación para suavizar la posición horizontal del recorte
# ADR-045: el recorte del zoom nunca es más apaisado que 16:9. En un video muy ancho (p. ej. 1280×210) un recorte con
# la proporción del cuadro sería otra franja delgada, y el detector, que trabaja con una imagen cuadrada, vería al
# atleta igual de chico.
ASPECTO_RECORTE_MAX = 16 / 9
# Búsqueda en mosaico (ADR-045): si en el cuadro completo no se encuentra a ningún corredor, la planificación se repite
# sobre piezas cuadradas superpuestas, ampliadas. Solo como respaldo: cuesta ~10-20 detecciones por cuadro.
PLAN_HZ_MOSAICO = 10.0
MOSAICO_LADO_MIN = 160       # px del video original
MOSAICO_SOLAPE = 0.5
# ADR-048: tramo corto en el cuadro completo -> se prueba el mosaico y se usa si su tramo es claramente más largo.
TRAMO_CORTO_S = 1.2           # tiempo del archivo
MOSAICO_MEJORA_MIN = 1.3


def medidas_deteccion(lm, width, height):
    """Centro horizontal de la cadera y extremos verticales del cuerpo, en píxeles (nariz, tobillos y pies)."""
    cx = (lm[23].x + lm[24].x) / 2 * width
    ys = [lm[i].y * height for i in (0, 27, 28, 31, 32)]
    return cx, min(ys), max(ys)


def pistas(detecciones, width):
    """
    Encadena detecciones {"i", "cx", ...} en pistas por continuidad horizontal. Puede haber varias pistas abiertas a
    la vez: con una pose por cuadro, el detector puede alternar entre el corredor y otra persona.
    """
    cerradas, abiertas = [], []
    for d in sorted(detecciones, key=lambda x: x["i"]):
        vivas = []
        for p in abiertas:
            (vivas if d["i"] - p[-1]["i"] <= HUECO_MAX_CUADROS else cerradas).append(p)
        abiertas = vivas
        mejor, mejor_salto = None, None
        for p in abiertas:
            hueco = max(1, d["i"] - p[-1]["i"])
            # posición predicha con la velocidad reciente de la pista: si el corredor pasa junto a una persona quieta,
            # la pista sigue al que se mueve y no salta a la otra persona
            # ADR-048: velocidad = mediana de los avances por cuadro de las últimas detecciones. Con la diferencia
            # extremo a extremo, una sola pose mal formada (p. ej. 38 px de alto en un cuerpo de 225) desviaba la
            # predicción y partía la pista del corredor en tres: se analizaba solo el pedazo central.
            q = p[-5:]
            avances = [(b["cx"] - a["cx"]) / max(1, b["i"] - a["i"]) for a, b in zip(q, q[1:])]
            v = float(np.median(avances)) if avances else 0.0
            salto = abs(d["cx"] - (p[-1]["cx"] + v * hueco)) / width
            if salto <= SALTO_MAX_BASE + SALTO_MAX_POR_CUADRO * hueco and (mejor is None or salto < mejor_salto):
                mejor, mejor_salto = p, salto
        if mejor is None:
            abiertas.append([d])
        else:
            mejor.append(d)
    return cerradas + abiertas


def elegir_corredor(lista_pistas, width):
    """La pista del corredor es la que más se desplaza en horizontal; a igualdad, la más larga."""
    validas = [p for p in lista_pistas if len(p) >= MIN_DETECCIONES_PISTA]
    if not validas:
        return None
    return max(validas, key=lambda p: (round((max(d["cx"] for d in p) - min(d["cx"] for d in p)) / width, 2), len(p)))


def planificar(detecciones, width, height, fps_archivo, total_cuadros):
    """
    detecciones: lista de dicts {"f": índice de cuadro del archivo, "i": índice en la pasada de planificación,
                 "cx", "arriba", "abajo"} en píxeles.
    Devuelve el plan (tramo, posición horizontal por cuadro y recorte) o None si no hay un corredor identificable.
    """
    corredor = elegir_corredor(pistas(detecciones, width), width)
    if corredor is None:
        return None
    margen = int(round(MARGEN_TRAMO_S * fps_archivo))
    inicio = max(0, corredor[0]["f"] - margen)
    fin = min(total_cuadros - 1 if total_cuadros > 0 else corredor[-1]["f"] + margen, corredor[-1]["f"] + margen)
    alto_cuerpo = float(np.median([d["abajo"] - d["arriba"] for d in corredor]))
    arriba = min(d["arriba"] for d in corredor)
    abajo = max(d["abajo"] for d in corredor)
    fs = np.array([d["f"] for d in corredor], dtype=float)
    cxs = np.array([d["cx"] for d in corredor], dtype=float)
    if len(cxs) >= 3:
        k = min(VENTANA_SUAVIZADO, len(cxs) if len(cxs) % 2 else len(cxs) - 1)
        pad = k // 2
        cxs = np.convolve(np.pad(cxs, pad, mode="edge"), np.ones(k) / k, "valid")
    plan = {
        "inicio": int(inicio), "fin": int(fin),
        "fs": fs, "cxs": cxs,
        "alto_cuerpo_px": alto_cuerpo,
        "fraccion_alto": alto_cuerpo / height if height else None,
        "recorte": None, "zoom": 1.0,
        "detecciones_pista": len(corredor),
    }
    # Tamaño relativo al que ve el detector: en un cuadro más apaisado que 16:9 se mide contra el alto de un 16:9 del
    # mismo ancho (ADR-045); en los demás, igual que antes, contra el alto del cuadro.
    alto_ref = height if not width or width / height <= ASPECTO_RECORTE_MAX else width / ASPECTO_RECORTE_MAX
    if height and alto_cuerpo / alto_ref < ZOOM_ALTURA_MAX:
        ch = max(RECORTE_ALTO_MIN_PX, alto_cuerpo / ZOOM_ALTURA_OBJETIVO, (abajo - arriba) * 1.15)
        ch = min(float(height), ch)
        aspecto = min(width / height, ASPECTO_RECORTE_MAX)
        cw = min(float(width), ch * aspecto)
        ch = cw / aspecto
        # Ampliación que ve el detector (imagen cuadrada): lado mayor del cuadro / lado mayor del recorte. En 16:9 es
        # igual a alto / alto del recorte; en una franja ancha es mucho mayor.
        zoom = max(width, height) / max(cw, ch)
        if zoom >= ZOOM_MIN:
            cy = float(np.clip((arriba + abajo) / 2 - ch / 2, 0, height - ch))
            plan["recorte"] = (int(round(cw)), int(round(ch)), int(round(cy)))
            plan["zoom"] = round(zoom, 2)
    return plan


def mosaico(width, height):
    """Piezas cuadradas (x0, y0, x1, y1) que cubren el cuadro con solape; lado = la mitad del lado corto (mín. 160 px)."""
    lado = int(min(min(width, height), max(MOSAICO_LADO_MIN, min(width, height) // 2)))
    paso = max(1, int(lado * (1 - MOSAICO_SOLAPE)))
    def posiciones(total):
        xs = list(range(0, max(1, total - lado + 1), paso))
        if xs[-1] + lado < total:
            xs.append(total - lado)
        return xs
    return [(x, y, x + lado, y + lado) for y in posiciones(height) for x in posiciones(width)]


def fusionar_duplicados(detecciones):
    """Una misma persona puede aparecer en dos piezas solapadas: se conserva una detección por persona y cuadro
    (dos detecciones del mismo cuadro con la cadera a menos de media altura de cuerpo son la misma persona)."""
    out = []
    for d in detecciones:
        alto = max(d["abajo"] - d["arriba"], 1.0)
        if not any(o["i"] == d["i"] and abs(o["cx"] - d["cx"]) < 0.5 * alto for o in out):
            out.append(d)
    return out


def duracion_tramo_s(plan, fps_archivo):
    """Duración del tramo del plan en segundos del archivo."""
    return (plan["fin"] - plan["inicio"]) / fps_archivo if plan and fps_archivo else 0.0


def en_tramo(plan, f):
    return plan is not None and plan["inicio"] <= f <= plan["fin"]


def cx_esperado(plan, f):
    return float(np.interp(f, plan["fs"], plan["cxs"]))


def caja_recorte(plan, f, width):
    """(x0, y0, x1, y1) del recorte de zoom en el cuadro f, o None si el plan no usa zoom."""
    if plan is None or plan["recorte"] is None:
        return None
    cw, ch, cy = plan["recorte"]
    x0 = int(round(np.clip(cx_esperado(plan, f) - cw / 2, 0, width - cw)))
    return (x0, cy, x0 + cw, cy + ch)


def es_el_corredor(plan, f, cx):
    """La detección pertenece al corredor si su cadera está cerca de la posición esperada de la pista."""
    if plan is None:
        return True
    return abs(cx - cx_esperado(plan, f)) <= DESVIO_MAX_ALTURAS * max(plan["alto_cuerpo_px"], 1.0)


def resumen(plan, fps_archivo, cuadros_tramo, detectados_tramo):
    if plan is None:
        return {"aplicado": False,
                "motivo": "No se identificó un corredor con desplazamiento continuo: se analizó el video completo."}
    return {
        "aplicado": True,
        "inicio_s": round(plan["inicio"] / fps_archivo, 3),
        "fin_s": round(plan["fin"] / fps_archivo, 3),
        "cuadros_analizados_en_tramo": cuadros_tramo,
        "cuadros_con_corredor": detectados_tramo,
        "zoom_busqueda": plan["zoom"] if plan["recorte"] else None,
        "busqueda": plan.get("busqueda", "cuadro_completo"),
        "altura_cuerpo_fraccion": round(plan["fraccion_alto"], 3) if plan["fraccion_alto"] is not None else None,
        "nota": ("Solo se analiza el tramo en que el corredor está en el cuadro. "
                 + ("El corredor se encontró buscándolo por partes de la imagen (se ve pequeño). "
                    if plan.get("busqueda") == "mosaico" else "")
                 + ("El zoom solo ayuda a encontrar al atleta: no agrega detalle a la imagen, y el tamaño del "
                    "atleta se evalúa sobre el cuadro original." if plan["recorte"] else "")).strip(),
    }
