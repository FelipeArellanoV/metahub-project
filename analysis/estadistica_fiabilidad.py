"""Estadística de validez y fiabilidad para la validación de MetaHub (ADR-028).

- ICC(A,1) = ICC(2,1): dos vías, efectos aleatorios, acuerdo absoluto, medida única, con IC 95 %
  (McGraw KO, Wong SP. Psychol Methods 1996;1(1):30-46; Shrout PE, Fleiss JL. Psychol Bull 1979;86(2):420-428).
- SEM = raíz del cuadrado medio del error, y MDC95 = 1,96 · √2 · SEM (Weir JP. J Strength Cond Res 2005;19(1):231-240).
- Bland-Altman: sesgo y límites de acuerdo al 95 % (Bland JM, Altman DG. Lancet 1986;1(8476):307-310).
- Interpretación del ICC según el límite inferior de su IC: < 0,5 pobre; 0,5-0,75 moderada; 0,75-0,9 buena;
  > 0,9 excelente (Koo TK, Li MY. J Chiropr Med 2016;15(2):155-163).

Sin dependencias obligatorias: el IC del ICC usa scipy si está instalado; si no, se informa como no disponible.
"""
import math


def _f_ppf(q, d1, d2):
    try:
        from scipy.stats import f
    except ImportError:          # pragma: no cover - depende del entorno
        return None
    return float(f.ppf(q, d1, d2))


def anova_dos_vias(matriz):
    """Cuadrados medios de un diseño sujetos × mediciones (filas completas, sin celdas vacías)."""
    n, k = len(matriz), len(matriz[0])
    gm = sum(sum(f) for f in matriz) / (n * k)
    medias_f = [sum(f) / k for f in matriz]
    medias_c = [sum(f[j] for f in matriz) / n for j in range(k)]
    ssr = k * sum((m - gm) ** 2 for m in medias_f)
    ssc = n * sum((m - gm) ** 2 for m in medias_c)
    sst = sum((x - gm) ** 2 for f in matriz for x in f)
    sse = sst - ssr - ssc
    return {"n": n, "k": k, "MSR": ssr / (n - 1), "MSC": ssc / (k - 1) if k > 1 else 0.0,
            "MSE": sse / ((n - 1) * (k - 1))}


def icc_a1(matriz, alfa=0.05):
    """ICC(A,1) con su IC. `matriz`: una fila por sujeto, una columna por medición (pasada u observador)."""
    filas = [list(map(float, f)) for f in matriz if f and all(v is not None for v in f)]
    if len(filas) < 3 or len({len(f) for f in filas}) != 1 or len(filas[0]) < 2:
        return None
    a = anova_dos_vias(filas)
    n, k, msr, msc, mse = a["n"], a["k"], a["MSR"], a["MSC"], a["MSE"]
    den = msr + (k - 1) * mse + k * (msc - mse) / n
    if den <= 0:
        return None
    icc = (msr - mse) / den
    out = {"icc": icc, "n": n, "k": k, "ic95": None, **a}
    # IC de McGraw y Wong (1996) para ICC(A,1), con los grados de libertad aproximados de Satterthwaite.
    if 0 < icc < 1:
        aa = k * icc / (n * (1 - icc))
        bb = 1 + k * icc * (n - 1) / (n * (1 - icc))
        v_num = (aa * msc + bb * mse) ** 2
        v_den = (aa * msc) ** 2 / (k - 1) + (bb * mse) ** 2 / ((n - 1) * (k - 1))
        v = v_num / v_den if v_den > 0 else None
        f_sup = _f_ppf(1 - alfa / 2, n - 1, v) if v else None
        f_inf = _f_ppf(1 - alfa / 2, v, n - 1) if v else None
        if f_sup is not None and f_inf is not None:
            c = k * msc + (k * n - k - n) * mse
            lo = n * (msr - f_sup * mse) / (f_sup * c + n * msr)
            hi = n * (f_inf * msr - mse) / (c + n * f_inf * msr)
            out["ic95"] = [lo, hi]
    return out


def interpretar_icc(res):
    """Categoría de Koo y Li (2016), aplicada al límite inferior del IC si existe (criterio conservador)."""
    if not res:
        return None
    x = res["ic95"][0] if res.get("ic95") else res["icc"]
    return "pobre" if x < 0.5 else "moderada" if x < 0.75 else "buena" if x < 0.9 else "excelente"


def sem_mdc(res):
    """SEM y cambio mínimo detectable al 95 % a partir del ANOVA del ICC (Weir, 2005)."""
    if not res:
        return None
    sem = math.sqrt(max(res["MSE"], 0.0))
    return {"SEM": sem, "MDC95": 1.96 * math.sqrt(2) * sem}


def bland_altman(pred, ref):
    """Sesgo (pred − ref), MAE, RMSE y límites de acuerdo al 95 %."""
    d = [p - r for p, r in zip(pred, ref)]
    n = len(d)
    if n == 0:
        return None
    sesgo = sum(d) / n
    de = math.sqrt(sum((x - sesgo) ** 2 for x in d) / (n - 1)) if n > 1 else 0.0
    return {"n": n, "sesgo": sesgo, "MAE": sum(abs(x) for x in d) / n, "RMSE": math.sqrt(sum(x * x for x in d) / n),
            "LoA_inf": sesgo - 1.96 * de, "LoA_sup": sesgo + 1.96 * de}


def redondear(obj, nd=3):
    """Redondea recursivamente los números de un resultado para informarlo."""
    if isinstance(obj, float):
        return round(obj, nd)
    if isinstance(obj, dict):
        return {k: redondear(v, nd) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redondear(v, nd) for v in obj]
    return obj
