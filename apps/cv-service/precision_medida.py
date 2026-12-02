"""
Precisión medida en cada video (ADR-044).

En vez de suponer que un atleta pequeño en la imagen da ángulos poco precisos (umbral fijo de tamaño), se mide
el error aleatorio del detector en el propio video con una restricción física: el muslo (cadera-rodilla) y la
pierna (rodilla-tobillo) son segmentos rígidos, y en una toma lateral su largo en la imagen casi no cambia de
un cuadro al siguiente. Lo que sí cambia entre cuadros consecutivos es, sobre todo, el error de los puntos.

Modelo: cada punto tiene un error aleatorio isotrópico de desviación sigma (px), independiente entre puntos.
  - El largo L de un segmento tiene error de DE sigma·√2 (componente a lo largo del segmento).
  - La diferencia entre dos cuadros consecutivos, ΔL, tiene DE 2·sigma.  =>  sigma = DE(ΔL) / 2.
  - La orientación de un segmento tiene error de DE sigma·√2 / L (radianes; componente perpendicular).
  - Ángulo de rodilla (muslo vs pierna): DE ≈ √(2·sigma²/L_muslo² + 2·sigma²/L_pierna²).
  - Distancia horizontal pie-cadera (cadera = media de las dos): DE = sigma·√1,5; en % del largo de pierna.
La DE de ΔL se estima de forma robusta (1,4826 · MAD), para que un cambio de rótulo izquierda/derecha o un
cuadro mal detectado no la inflen.

Límites (declarados en el resultado):
  - Mide solo el error ALEATORIO. No detecta errores sistemáticos (un punto desplazado siempre igual,
    perspectiva, piernas intercambiadas de forma sostenida): esos los cubre el error del método frente a
    Kinovea (piloto), que se sigue aplicando como mínimo.
  - El largo real cambia un poco por perspectiva y rotación fuera del plano; eso infla la estimación (la hace
    conservadora), nunca la reduce.
"""
import math
from typing import Any, Dict, List, Optional

import numpy as np

MIN_PARES = 40          # diferencias entre cuadros consecutivos (4 segmentos: ~10 cuadros con ambas piernas)
MAD_A_DE = 1.4826


def _dist(a, b) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def estimar_precision(cuadros: List[Dict[str, Any]]) -> Dict[str, Any]:
    """`cuadros`: [{'t', 'kp': {nombre: [x_px, y_px]}}] en orden, como para la cinemática por evento."""
    series = {(lado, seg): [] for lado in ('left', 'right') for seg in ('muslo', 'pierna')}
    for c in cuadros:
        kp = c.get('kp') or {}
        for lado in ('left', 'right'):
            h, k, a = kp.get(f'{lado}_hip'), kp.get(f'{lado}_knee'), kp.get(f'{lado}_ankle')
            series[(lado, 'muslo')].append(_dist(h, k) if h and k else np.nan)
            series[(lado, 'pierna')].append(_dist(k, a) if k and a else np.nan)

    difs, largos = [], {'muslo': [], 'pierna': []}
    for (lado, seg), v in series.items():
        v = np.asarray(v, dtype=float)
        largos[seg].extend(v[~np.isnan(v)].tolist())
        d = np.diff(v)
        difs.extend(d[~np.isnan(d)].tolist())
    out: Dict[str, Any] = {"metodo": "consistencia_del_largo_de_segmentos", "pares": len(difs),
                           "disponible": False}
    if len(difs) < MIN_PARES or not largos['muslo'] or not largos['pierna']:
        out["motivo"] = "Pocos cuadros con la pierna completa para medir la precisión."
        return out
    d = np.asarray(difs)
    de_dif = MAD_A_DE * float(np.median(np.abs(d - np.median(d))))
    sigma = de_dif / 2.0
    lm, lp = float(np.median(largos['muslo'])), float(np.median(largos['pierna']))
    if lm <= 0 or lp <= 0:
        out["motivo"] = "Largo de segmentos no medible."
        return out
    rodilla = math.degrees(math.sqrt(2 * sigma ** 2 / lm ** 2 + 2 * sigma ** 2 / lp ** 2))
    muslo = math.degrees(math.sqrt(2) * sigma / lm)
    distancia = sigma * math.sqrt(1.5) / (lm + lp) * 100.0
    out.update({
        "disponible": True,
        "ruido_px": round(sigma, 2),
        "largo_muslo_px": round(lm, 1), "largo_pierna_px": round(lp, 1),
        # DE del error aleatorio de UNA medición (un cuadro).
        "de_cuadro": {"rodilla_grados": round(rodilla, 1), "muslo_grados": round(muslo, 1),
                      "distancia_pct": round(distancia, 1)},
        "nota": "Error aleatorio medido en este video (largo de muslo y pierna entre cuadros consecutivos). "
                "No incluye errores sistemáticos; esos se cubren con el error del método frente a Kinovea.",
    })
    return out


# Unidad de error aleatorio de cada variable de la referencia: "rodilla", "muslo" o "distancia".
TIPO_ERROR = {
    "rodilla_contacto": "rodilla_grados", "rodilla_despegue": "rodilla_grados",
    "rodilla_min_balanceo": "rodilla_grados",
    "muslo_contacto": "muslo_grados", "muslo_despegue": "muslo_grados",
    "muslo_contralateral_contacto": "muslo_grados", "muslo_max_elevacion": "muslo_grados",
    "distancia_relativa_contacto": "distancia_pct", "distancia_relativa_despegue": "distancia_pct",
}


def de_cuadro(precision: Optional[Dict[str, Any]], clave: str) -> Optional[float]:
    """DE del error aleatorio de una medición de `clave` en este video, o None si no aplica o no se midió."""
    if not precision or not precision.get("disponible"):
        return None
    tipo = TIPO_ERROR.get(clave)
    return (precision.get("de_cuadro") or {}).get(tipo) if tipo else None
