"""Pruebas del nivel del análisis y del control de calidad previo al IPT (ADR-037)."""
import copy

import nivel_analisis as na

CALIDAD_OK = {"apta_para_analisis": True, "chequeos": [{"id": "resolucion", "estado": "ok"}]}
CALIDAD_MALA = {"apta_para_analisis": False, "chequeos": [
    {"id": "tamano_atleta", "estado": "falla", "mensaje": "El atleta se ve muy pequeño.", "como_corregir": "Acercar."}]}
INPUTS = {"rodilla_p5": 50.1, "rodilla_p95": 171.0, "cadera_flexion_max": 101.2}
ARTIC = {"tronco_inclinacion": {"media": 19.3, "p5": 11.4, "p95": 26.7}}


def cin(estados, fs=30.0, pasos=5, pierna=54.3, regular=True):
    return {"fs_muestreo": fs, "conteo_pasos": pasos, "largo_pierna_px": pierna,
            "regularidad": {"regular": regular, "motivos": [] if regular else ["Menos de tres pasos completos medidos (x)."]},
            "es_sprint": {"es_sprint": True},
            "comparacion": {k: {"etiqueta": k, "estado": e, "motivo": None if e != "no_comparable" else "falta algo"}
                            for k, e in estados.items()}}


def test_niveles_segun_lo_comparado():
    base = {"tiempo_apoyo_s": "no_comparable", "rodilla_contacto": "no_comparable", "rodilla_min_balanceo": "no_comparable"}
    assert na.evaluar_nivel(cin({**base, "tiempo_apoyo_s": "dentro_de_referencia", "rodilla_contacto": "alteracion"}),
                            CALIDAD_OK, ARTIC, INPUTS, 100)["nivel"] == "completo"
    assert na.evaluar_nivel(cin({**base, "rodilla_contacto": "alteracion"}), CALIDAD_OK, ARTIC, INPUTS, 100)["nivel"] == "tecnico"
    r = na.evaluar_nivel(cin({**base, "rodilla_min_balanceo": "dentro_de_referencia"}), CALIDAD_OK, ARTIC, INPUTS, 100)
    assert r["nivel"] == "basico" and [c["variable"] for c in r["comparadas"]] == ["rodilla_min_balanceo"]
    assert {n["variable"] for n in r["no_comparadas"]} == {"tiempo_apoyo_s", "rodilla_contacto"}
    assert na.evaluar_nivel(cin(base), CALIDAD_OK, ARTIC, INPUTS, 40)["nivel"] == "descriptivo"
    r = na.evaluar_nivel(cin(base), CALIDAD_OK, ARTIC, INPUTS, 3)
    assert r["nivel"] == "no_analizable" and "descriptivo" not in r


def test_calidad_insuficiente_limita_a_descriptivo_y_retira_las_comparaciones():
    c = cin({"rodilla_min_balanceo": "alteracion", "frecuencia_paso_hz": "dentro_de_referencia",
             "rodilla_contacto": "no_comparable"})
    original = copy.deepcopy(c)
    assert na.aplicar_control_de_calidad(c["comparacion"], CALIDAD_OK) == 0 and c == original
    assert na.aplicar_control_de_calidad(c["comparacion"], CALIDAD_MALA) == 2
    rb = c["comparacion"]["rodilla_min_balanceo"]
    assert rb["estado"] == "no_comparable" and rb["estado_antes_de_calidad"] == "alteracion"
    assert "muy pequeño" in rb["motivo"]
    assert c["comparacion"]["rodilla_contacto"]["motivo"] == "falta algo"   # las ya no comparables no cambian
    r = na.evaluar_nivel(c, CALIDAD_MALA, ARTIC, INPUTS, 60)
    assert r["nivel"] == "descriptivo" and r["limitado_por_calidad"] and not r["comparadas"]
    assert r["resumen"].startswith("La calidad del video no alcanza") and "muy pequeño." in r["resumen"]


def test_descriptivo_trae_rangos_y_advierte_precision_baja():
    r = na.evaluar_nivel(cin({"rodilla_contacto": "no_comparable"}, pierna=54.3), CALIDAD_OK, ARTIC, INPUTS, 60)
    d = r["descriptivo"]
    assert {v["clave"] for v in d["variables"]} == {"rodilla_min", "rodilla_max", "cadera_flexion", "tronco"}
    assert d["precision"] == "baja" and "54 px" in d["nota"]
    r = na.evaluar_nivel(cin({"rodilla_contacto": "no_comparable"}, pierna=150.0), CALIDAD_OK, ARTIC, INPUTS, 60)
    assert r["descriptivo"]["precision"] == "adecuada"


def test_para_mejorar_sale_de_lo_que_limito_el_video():
    r = na.evaluar_nivel(cin({"rodilla_contacto": "no_comparable"}, fs=30.0, pasos=2, regular=False),
                         CALIDAD_MALA, ARTIC, INPUTS, 60)
    textos = " ".join(r["para_mejorar"])
    assert "cámara lenta" in textos and "5 o 6 m" in textos and "15 a 20 m" in textos
    r = na.evaluar_nivel(cin({"tiempo_apoyo_s": "dentro_de_referencia", "rodilla_contacto": "alteracion"}, fs=240.0, pasos=8),
                         CALIDAD_OK, ARTIC, INPUTS, 200)
    assert r["para_mejorar"] == []
