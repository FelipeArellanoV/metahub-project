"""Validez de la medición por paso de MetaHub frente a Kinovea (ADR-028).

Uso:
    python analysis/validar_eventos.py sistema_eventos.csv observador_A.csv observador_B.csv [salida.json]

Cada CSV tiene una fila por paso (ver exportar_eventos.py). Puede repetirse con varios videos concatenando las filas
y agregando una columna `video` (opcional); el par (video, paso) identifica cada paso.

Calcula, por variable:
  - MetaHub frente a la referencia (media de los dos observadores): sesgo, MAE, RMSE y límites de Bland-Altman;
    ICC(A,1) entre MetaHub y la referencia.
  - Acuerdo entre observadores: ICC(A,1) con IC 95 % y MAE (si es bajo, la referencia misma no es fiable).
  - Detección de eventos: error del instante de contacto y de despegue en milisegundos (tiempo del video).
  - Si la diferencia media cabe en el error que hoy asume MetaHub (14,6°, piloto de la Etapa 3).
Con menos de 30 pasos de al menos 5 atletas el resultado es preliminar.
"""
import csv
import json
import sys

from estadistica_fiabilidad import bland_altman, icc_a1, interpretar_icc, redondear

VARIABLES = ["rodilla_contacto", "rodilla_despegue", "muslo_contacto", "muslo_despegue",
             "muslo_contralateral_contacto", "rodilla_min_balanceo"]
TIEMPOS = ["t_contacto_s", "t_despegue_s"]
ERROR_ASUMIDO_GRADOS = 14.64


def leer(ruta):
    out = {}
    with open(ruta, newline="", encoding="utf-8-sig") as f:
        # Acepta «,» o «;» como separador: Excel en español guarda con «;» y la coma decimal.
        muestra = f.read(4096)
        f.seek(0)
        delim = ";" if muestra.count(";") > muestra.count(",") else ","
        for r in csv.DictReader(f, delimiter=delim):
            clave = ((r.get("video") or "").strip(), int(r["paso"]))
            fila = {}
            for c in VARIABLES + TIEMPOS:
                v = (r.get(c) or "").strip().replace(",", ".")
                if v != "":
                    fila[c] = float(v)
            out[clave] = fila
    return out


def analizar(S, A, B):
    res = {}
    for c in VARIABLES + TIEMPOS:
        claves = sorted(k for k in S if c in S[k] and c in A.get(k, {}) and c in B.get(k, {}))
        if not claves:
            res[c] = {"n": 0, "motivo": "Sin pasos con valor del sistema y de ambos observadores."}
            continue
        s = [S[k][c] for k in claves]
        a = [A[k][c] for k in claves]
        b = [B[k][c] for k in claves]
        ref = [(x + y) / 2 for x, y in zip(a, b)]
        escala = 1000.0 if c in TIEMPOS else 1.0          # tiempos en ms
        ba = bland_altman([x * escala for x in s], [x * escala for x in ref])
        icc_obs = icc_a1([[x, y] for x, y in zip(a, b)])
        icc_sis = icc_a1([[x, y] for x, y in zip(s, ref)])
        r = {"n_pasos": len(claves), "n_videos": len({k[0] for k in claves}),
             "unidad": "ms" if c in TIEMPOS else "°",
             "sistema_vs_referencia": ba,
             "ICC_sistema_referencia": icc_sis and {"icc": icc_sis["icc"], "ic95": icc_sis["ic95"],
                                                    "nivel": interpretar_icc(icc_sis)},
             "entre_observadores": {"MAE": bland_altman([x * escala for x in a], [x * escala for x in b])["MAE"],
                                    "ICC": icc_obs and icc_obs["icc"], "ic95": icc_obs and icc_obs["ic95"],
                                    "nivel": interpretar_icc(icc_obs)},
             "preliminar": len(claves) < 30}
        if c not in TIEMPOS:
            r["MAE_dentro_del_error_asumido"] = ba["MAE"] <= ERROR_ASUMIDO_GRADOS
        res[c] = r
    return res


def main(argv):
    if len(argv) < 3:
        sys.exit(__doc__)
    res = redondear(analizar(leer(argv[0]), leer(argv[1]), leer(argv[2])), 2)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    if len(argv) > 3:
        with open(argv[3], "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main(sys.argv[1:])
