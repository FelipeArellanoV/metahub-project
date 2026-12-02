"""Pruebas de la precisión medida en el video, la tolerancia por video, la interpolación de extremos y los aspectos
a revisar (ADR-044). Uso: python -m pytest test_precision_medida.py"""
import sys

import numpy as np

sys.path.insert(0, '.')
from precision_medida import estimar_precision, de_cuadro
from cinematica_eventos import analizar_cinematica_eventos, comparar_con_referencia, _extremo, _angulo
from calidad_video import evaluar_calidad_video, ERROR_PILOTO_GRADOS
from nivel_analisis import evaluar_nivel
from test_cinematica_eventos import corredor


def _escalar(cuadros, f):
    return [{"t": c["t"], "kp": {k: [600 + (v[0] - 600) * f, 300 + (v[1] - 300) * f] for k, v in c["kp"].items()}}
            for c in cuadros]


def _ruido(cuadros, sigma, semilla=7):
    rng = np.random.default_rng(semilla)
    return [{"t": c["t"], "kp": {k: [v[0] + rng.normal(0, sigma), v[1] + rng.normal(0, sigma)]
                                 for k, v in c["kp"].items()}} for c in cuadros]


# ------------------------------------------------------------------------------- estimador

def test_recupera_el_ruido_conocido_y_el_error_de_rodilla():
    limpio = _escalar(corredor(fs=30.0, dur=6.0), 0.25)      # pierna de 100 px, como un atleta lejano
    for sigma in (1.0, 2.0):
        ruidoso = _ruido(limpio, sigma)
        p = estimar_precision(ruidoso)
        assert p["disponible"]
        assert abs(p["ruido_px"] - sigma) / sigma < 0.15, p
        err = [_angulo(r["kp"][f"{l}_hip"], r["kp"][f"{l}_knee"], r["kp"][f"{l}_ankle"]) -
               _angulo(c["kp"][f"{l}_hip"], c["kp"][f"{l}_knee"], c["kp"][f"{l}_ankle"])
               for r, c in zip(ruidoso, limpio) for l in ("left", "right")]
        real = float(np.std(err))
        assert abs(p["de_cuadro"]["rodilla_grados"] - real) / real < 0.2, (p["de_cuadro"], real)


def test_sin_ruido_la_precision_es_casi_perfecta():
    p = estimar_precision(corredor(fs=60.0, dur=3.0))
    assert p["disponible"] and p["ruido_px"] < 0.05


def test_pocos_cuadros_no_estima():
    p = estimar_precision(corredor(fs=30.0, dur=0.2))
    assert p["disponible"] is False and p["motivo"]


def test_de_cuadro_por_tipo_de_variable():
    p = {"disponible": True, "de_cuadro": {"rodilla_grados": 5.0, "muslo_grados": 3.0, "distancia_pct": 2.0}}
    assert de_cuadro(p, "rodilla_min_balanceo") == 5.0
    assert de_cuadro(p, "muslo_contacto") == 3.0
    assert de_cuadro(p, "distancia_relativa_contacto") == 2.0
    assert de_cuadro(p, "tiempo_apoyo_s") is None
    assert de_cuadro({"disponible": False}, "rodilla_contacto") is None


# ------------------------------------------------------------------------------- calidad del video

TEC = {"width": 1280, "height": 720, "fps": 30.0, "fps_valido": True, "duracion_s": 8.0}


def _medidas(alt):
    return [{"nitidez": 100.0, "brillo": 120.0, "altura_cuerpo": alt, "cortado": False, "razon_hombros": 0.2}] * 20


def _estado(r, id_):
    return next(c["estado"] for c in r["chequeos"] if c["id"] == id_)


def _prec(de):
    return {"disponible": True, "de_cuadro": {"rodilla_grados": de, "muslo_grados": de * 0.7, "distancia_pct": 2.0}}


def test_atleta_pequeno_con_precision_medida_es_aviso_y_no_rechazo():
    r = evaluar_calidad_video(TEC, _medidas(0.16), 95.0, _prec(5.0))
    assert _estado(r, "tamano_atleta") == "aviso" and _estado(r, "precision") == "ok"
    assert r["apta_para_analisis"] is True


def test_sin_precision_medida_se_mantiene_el_minimo_de_diseno():
    r = evaluar_calidad_video(TEC, _medidas(0.16), 95.0)
    assert _estado(r, "tamano_atleta") == "falla" and r["apta_para_analisis"] is False


def test_piso_de_seguridad_de_tamano():
    r = evaluar_calidad_video(TEC, _medidas(0.08), 95.0, _prec(3.0))
    assert _estado(r, "tamano_atleta") == "falla"


def test_precision_anclada_al_error_del_piloto():
    assert _estado(evaluar_calidad_video(TEC, _medidas(0.4), 95.0, _prec(ERROR_PILOTO_GRADOS / 2 - 0.1)), "precision") == "ok"
    assert _estado(evaluar_calidad_video(TEC, _medidas(0.4), 95.0, _prec(ERROR_PILOTO_GRADOS / 2 + 0.5)), "precision") == "aviso"
    r = evaluar_calidad_video(TEC, _medidas(0.4), 95.0, _prec(ERROR_PILOTO_GRADOS + 0.5))
    assert _estado(r, "precision") == "falla" and r["apta_para_analisis"] is False


# ------------------------------------------------------------------------------- tolerancia por video

def _vars(valor, n=8, de=2.0):
    return {"rodilla_min_balanceo": {"n": n, "media": valor, "de": de, "ic95": [valor - 1.0, valor + 1.0]},
            "frecuencia_paso_hz": {"n": n, "media": 4.6, "media_global": 4.6}}


REG = {"regular": True}
SPRINT = {"es_sprint": True}


def test_tolerancia_usa_el_mayor_entre_piloto_y_video():
    # Video con ±10° por cuadro: tolerancia 20° (> 14,6° del piloto).
    p = _prec(10.0)
    c = comparar_con_referencia(_vars(50.0), 30.0, None, True, REG, None, SPRINT, p)["rodilla_min_balanceo"]
    assert c["error_metodo"] == 20.0 and c["origen_tolerancia"] == "video" and c["error_piloto"] > 14
    assert c["estado"] == "dentro_del_error_del_metodo"           # 18,4° < 20°: no se atribuye al atleta
    c = comparar_con_referencia(_vars(55.0), 30.0, None, True, REG, None, SPRINT, p)["rodilla_min_balanceo"]
    assert c["estado"] == "alteracion"                            # 23,4° > 20°
    # Video preciso: manda el piloto, como antes de ADR-044.
    c = comparar_con_referencia(_vars(50.0), 30.0, None, True, REG, None, SPRINT, _prec(3.0))["rodilla_min_balanceo"]
    assert c["origen_tolerancia"] == "piloto" and c["estado"] == "alteracion"


def test_observado_se_informa_aunque_no_se_compare():
    c = comparar_con_referencia(_vars(90.0, n=2), 24.0, None, True, {"regular": False, "motivos": ["x"]},
                                None, SPRINT, _prec(5.0))["rodilla_min_balanceo"]
    assert c["estado"] == "no_comparable" and "valor" not in c
    assert c["observado"]["valor"] == 90.0 and c["observado"]["error_video"] == 10.0


# ------------------------------------------------------------------------------- interpolación de extremos

def test_parabola_recupera_el_vertice():
    xs = [0, 1, 2, 3]
    vals = [(x - 1.3) ** 2 + 30 for x in xs]
    assert abs(_extremo(vals, xs, True, True) - 30.0) < 1e-9
    assert _extremo(vals, xs, True, False) == min(vals)
    # Vecino no consecutivo (cuadro sin detección): no se refina.
    assert _extremo(vals, [0, 1, 3, 4], True, True) == min(vals)


def test_a_24_hz_el_recobro_se_acerca_a_la_verdad():
    r = analizar_cinematica_eventos([c for i, c in enumerate(corredor(fs=240.0, dur=6.0)) if i % 10 == 3], 24.0)
    assert r["interpolacion_extremos"] is True
    assert abs(r["variables"]["rodilla_min_balanceo"]["media"] - 31.6) < 1.0
    assert abs(r["variables"]["muslo_max_elevacion"]["media"] - 70.3) < 1.0


def test_a_60_hz_no_se_interpola():
    r = analizar_cinematica_eventos([c for i, c in enumerate(corredor()) if i % 2 == 0], 60.0)
    assert r["interpolacion_extremos"] is False


# ------------------------------------------------------------------------------- aspectos a revisar

def _cin(estado="no_comparable", fs=24.0, sprint=True, valor=95.0, n=3, clave="rodilla_min_balanceo", regular=True):
    return {"fs_muestreo": fs, "es_sprint": {"es_sprint": sprint}, "apoyo_estable": {"estable": True},
            "regularidad": {"regular": regular},
            "sentido_de_carrera": {"sentido": 1},
            "pasos": [{"t_contacto": 1.0, clave: valor}, {"t_contacto": 1.25, clave: valor}],
            "comparacion": {clave: {"etiqueta": "X", "unidad": "°", "estado": estado, "motivo": "Pasos irregulares.",
                                    "observado": {"valor": valor, "n": n, "error_video": 11.4}}}}


def _nivel(cin):
    return evaluar_nivel(cin, {"apta_para_analisis": True, "chequeos": []}, {}, {}, 100)


def test_aspecto_no_confirmado_se_informa_sin_ejercicios():
    a = _nivel(_cin())["aspectos_a_revisar"]
    assert len(a) == 1 and a[0]["variable"] == "rodilla_min_balanceo" and a[0]["sentido"] == "mayor"
    assert "talón" in a[0]["lectura"] and a[0]["momentos_s"] == [1.0, 1.25]
    assert a[0]["por_que_no_se_confirma"] == "Pasos irregulares."
    assert not any(k in a[0] for k in ("ejercicios", "plan", "drill"))


def test_sin_aspecto_si_esta_dentro_de_referencia_o_confirmado():
    assert _nivel(_cin(valor=35.0))["aspectos_a_revisar"] == []
    assert _nivel(_cin(estado="alteracion"))["aspectos_a_revisar"] == []


def test_sin_aspecto_si_la_variable_no_tiene_sentido_en_el_video():
    # Ángulo al contacto a 24 c/s: el instante no se puede medir.
    assert _nivel(_cin(clave="rodilla_contacto", valor=120.0))["aspectos_a_revisar"] == []
    # Trote: la referencia de sprint no aplica.
    assert _nivel(_cin(sprint=False))["aspectos_a_revisar"] == []
    # Menos de 3 pasos.
    assert _nivel(_cin(n=2))["aspectos_a_revisar"] == []
    # Pasos irregulares: los valores por paso pueden ser artefactos de contactos falsos.
    assert _nivel(_cin(regular=False))["aspectos_a_revisar"] == []


def test_advierte_condicion_no_validada_al_comparar():
    cin = _cin(estado="alteracion")
    cv = {"apta_para_analisis": True, "chequeos": [{"id": "tamano_atleta", "estado": "aviso", "valor": 0.16}]}
    r = evaluar_nivel(cin, cv, {}, {}, 100)
    assert r["nivel"] == "basico" and any("16 %" in f for f in r["fuera_de_condicion_validada"])


def test_de_punta_a_punta_desvio_dentro_del_error_queda_como_aspecto():
    # Recobro de 44°: z = 2,2 pero 12,4° < 14,6° del piloto -> no es falla; sí es un aspecto a revisar.
    cin = analizar_cinematica_eventos(corredor(rod_min=44.0), 120.0)
    assert cin["comparacion"]["rodilla_min_balanceo"]["estado"] == "dentro_del_error_del_metodo"
    r = _nivel(cin)
    a = {x["variable"]: x for x in r["aspectos_a_revisar"]}
    assert "rodilla_min_balanceo" in a and a["rodilla_min_balanceo"]["sentido"] == "mayor"
    assert "error del método" in a["rodilla_min_balanceo"]["por_que_no_se_confirma"]
    assert len(a["rodilla_min_balanceo"]["momentos_s"]) >= 3


def test_ic_mas_ancho_que_2_de_no_se_compara_ni_entra_al_ipt():
    from metrics_engine import calculate_ipt_referenciado
    # Caso real (video escolar 409): recobro 87°, 47° y 51° en 3 pasos -> IC 95 % de ±54°, frente a 2 DE = 11,2°.
    v = {"rodilla_min_balanceo": {"n": 3, "media": 61.7, "de": 21.8, "ic95": [7.5, 115.9]},
         "muslo_max_elevacion": {"n": 3, "media": 75.6, "de": 18.5, "ic95": [29.1, 122.0]},
         "frecuencia_paso_hz": {"n": 3, "media": 4.29, "media_global": 4.29}}
    comp = comparar_con_referencia(v, 30.0, None, True, REG, None, SPRINT, _prec(9.2))
    for k in ("rodilla_min_balanceo", "muslo_max_elevacion"):
        assert comp[k]["estado"] == "no_comparable" and comp[k]["incertidumbre_excesiva"], comp[k]
        assert "z" not in comp[k] and "IC 95 %" in comp[k]["motivo"]
    assert calculate_ipt_referenciado(comp, [])["ipt_score"] is None
    # El desvío del recobro queda como aspecto a revisar, con su motivo.
    cin = {"fs_muestreo": 30.0, "es_sprint": SPRINT, "apoyo_estable": {"estable": True}, "regularidad": REG,
           "sentido_de_carrera": {"sentido": 1}, "pasos": [], "comparacion": comp}
    a = _nivel(cin)["aspectos_a_revisar"]
    assert [x["variable"] for x in a] == ["rodilla_min_balanceo"] and "varían demasiado" in a[0]["por_que_no_se_confirma"]


def test_ic_estrecho_si_se_compara():
    v = {"rodilla_min_balanceo": {"n": 8, "media": 33.0, "de": 3.0, "ic95": [30.5, 35.5]}}
    c = comparar_con_referencia(v, 30.0, None, True, REG, None, SPRINT, _prec(4.0))["rodilla_min_balanceo"]
    assert c["estado"] == "dentro_de_referencia" and "incertidumbre_excesiva" not in c


def test_frecuencia_con_pasos_muy_variables_no_se_califica():
    # 3 pasos a 30 c/s: 0,2 / 0,3 / 0,2 s -> 5,0 / 3,3 / 5,0 pasos/s; IC mucho más ancho que 2 DE (0,44).
    v = {"frecuencia_paso_hz": {"n": 3, "media": 4.44, "media_global": 4.29, "ic95": [2.05, 6.83]}}
    c = comparar_con_referencia(v, 30.0, None, True, REG, None, SPRINT, None)["frecuencia_paso_hz"]
    assert c["estado"] == "no_comparable" and c["incertidumbre_excesiva"]
    # Pasos estables: se compara como antes.
    v = {"frecuencia_paso_hz": {"n": 6, "media": 4.6, "media_global": 4.6, "ic95": [4.5, 4.7]}}
    c = comparar_con_referencia(v, 30.0, None, True, REG, None, SPRINT, None)["frecuencia_paso_hz"]
    assert c["estado"] == "dentro_de_referencia"
