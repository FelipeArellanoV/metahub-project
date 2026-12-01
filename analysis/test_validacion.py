"""Pruebas de las herramientas de validación (ADR-028). Uso: python -m pytest analysis -q"""
import csv
import json
import os
import random
import tempfile

from estadistica_fiabilidad import bland_altman, icc_a1, interpretar_icc, sem_mdc
import exportar_eventos
import fiabilidad_ipt
import validar_eventos


def test_icc_coincide_con_shrout_y_fleiss_1979():
    # Ejemplo clásico de 6 sujetos y 4 jueces: ICC(2,1) = 0,29, IC 95 % 0,019-0,76.
    r = icc_a1([[9, 2, 5, 8], [6, 1, 3, 2], [8, 4, 6, 8], [7, 1, 2, 6], [10, 5, 6, 9], [6, 2, 4, 7]])
    assert round(r["icc"], 2) == 0.29
    assert abs(r["ic95"][0] - 0.019) < 0.005 and abs(r["ic95"][1] - 0.76) < 0.01
    assert interpretar_icc(r) == "pobre"


def test_acuerdo_perfecto_y_sesgo_conocido():
    ba = bland_altman([12, 22, 32], [10, 20, 30])
    assert ba["sesgo"] == 2 and ba["MAE"] == 2 and ba["LoA_inf"] == ba["LoA_sup"] == 2
    assert icc_a1([[1, 1], [2, 2]]) is None                          # menos de 3 sujetos: no se calcula


def test_fiabilidad_recupera_un_error_de_medicion_conocido():
    rnd = random.Random(7)
    filas = [["atleta", "pasada", "ipt"]]
    for a in range(40):
        verdadero = rnd.gauss(80, 6)
        for p in (1, 2, 3):
            filas.append([a, p, round(verdadero + rnd.gauss(0, 1.5), 2)])
    with tempfile.TemporaryDirectory() as d:
        ruta = os.path.join(d, "pasadas.csv")
        with open(ruta, "w", newline="", encoding="utf-8") as f:
            csv.writer(f).writerows(filas)
        r = fiabilidad_ipt.analizar(fiabilidad_ipt.leer(ruta))["ipt"]
    assert r["n_atletas"] == 40 and r["pasadas"] == 3 and r["ICC_A1"] > 0.9
    assert 1.1 < r["SEM"] < 1.9                                       # el error simulado es 1,5
    assert abs(r["MDC95"] - 1.96 * 2 ** 0.5 * r["SEM"]) < 1e-9


def test_fiabilidad_sin_datos_suficientes_lo_dice():
    datos = {"ipt": {"1": {1: 80.0, 2: 81.0}, "2": {1: 70.0}}}
    r = fiabilidad_ipt.analizar(datos)["ipt"]
    assert "motivo" in r


ANALISIS = {
    "video_info": {"factor_camara_lenta": 4},
    "cinematica_eventos": {"pasos": [
        {"t_contacto": 0.100, "t_despegue": 0.205, "pierna": "A", "rodilla_contacto": 150.1, "muslo_contacto": 30.0},
        {"t_contacto": 0.320, "t_despegue": 0.424, "pierna": "B", "rodilla_contacto": 153.0, "rodilla_min_balanceo": 35.2},
        {"t_contacto": 0.540, "t_despegue": 0.645, "pierna": "A", "rodilla_contacto": 149.0},
    ]},
}


def test_exportar_usa_el_tiempo_del_archivo_y_no_revela_el_cuadro():
    filas = exportar_eventos.filas_por_paso(ANALISIS, exportar_eventos.factor_de(ANALISIS))
    assert [f["t_contacto_s"] for f in filas] == [0.4, 1.28, 2.16]       # tiempo real × 4
    for f in filas:
        assert f["ventana_desde_s"] < f["t_contacto_s"] < f["t_despegue_s"] < f["ventana_hasta_s"]
    with tempfile.TemporaryDirectory() as d:
        exportar_eventos.escribir(filas, d)
        with open(os.path.join(d, "planilla_observador.csv"), encoding="utf-8") as f:
            planilla = list(csv.DictReader(f))
        assert all(r["t_contacto_s"] == "" and r["rodilla_contacto"] == "" for r in planilla)
        assert planilla[1]["pierna"] == "B"


def test_validar_eventos_recupera_el_sesgo_y_el_error_de_tiempo():
    rnd = random.Random(3)
    with tempfile.TemporaryDirectory() as d:
        def escribir(nombre, filas):
            with open(os.path.join(d, nombre), "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=["paso", "rodilla_contacto", "t_contacto_s"])
                w.writeheader()
                w.writerows(filas)
        verdad = [(i, rnd.gauss(152, 6), 0.4 + i * 0.9) for i in range(1, 41)]
        escribir("A.csv", [{"paso": i, "rodilla_contacto": v + rnd.gauss(0, 1), "t_contacto_s": t} for i, v, t in verdad])
        escribir("B.csv", [{"paso": i, "rodilla_contacto": v + rnd.gauss(0, 1), "t_contacto_s": t} for i, v, t in verdad])
        # MetaHub: +5° de sesgo y el contacto un cuadro tarde (1/120 s del video).
        escribir("S.csv", [{"paso": i, "rodilla_contacto": v + 5 + rnd.gauss(0, 2), "t_contacto_s": t + 1 / 120}
                           for i, v, t in verdad])
        r = validar_eventos.analizar(*(validar_eventos.leer(os.path.join(d, n)) for n in ("S.csv", "A.csv", "B.csv")))
    rod = r["rodilla_contacto"]
    assert rod["n_pasos"] == 40 and 4 < rod["sistema_vs_referencia"]["sesgo"] < 6
    assert rod["entre_observadores"]["nivel"] in ("buena", "excelente")
    assert rod["MAE_dentro_del_error_asumido"] is True
    assert abs(r["t_contacto_s"]["sistema_vs_referencia"]["sesgo"] - 8.33) < 0.1   # ms
    assert r["rodilla_despegue"]["n"] == 0
