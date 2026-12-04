"""IPT de la jornada (ADR-050): modelo de dos niveles y reglas de inclusión de pasadas."""
from cinematica_eventos import analizar_cinematica_eventos
from jornada import analizar_jornada, combinar_variable, motivo_exclusion, t975
from test_cinematica_eventos import corredor


def _var(n, media, de):
    return {"n": n, "media": media, "de": de}


def test_pasadas_que_concuerdan_estrechan_el_intervalo():
    # Dos pasadas de 4 pasos con la misma media: el error sale de la variación dentro de las pasadas (gl = N - k).
    sola = combinar_variable([_var(4, 30.0, 8.0)])
    junta = combinar_variable([_var(4, 30.0, 8.0), _var(4, 30.5, 8.0)])
    ancho = lambda r: r["ic95"][1] - r["ic95"][0]
    assert junta["fuente_error"] == "dentro_de_pasadas" and junta["gl"] == 6 and junta["n"] == 8
    assert ancho(junta) < 0.6 * ancho(sola)


def test_pasadas_que_no_concuerdan_agrandan_el_intervalo():
    # Medias muy distintas entre pasadas: el error sale de la variación ENTRE pasadas, con k - 1 = 1 gl.
    r = combinar_variable([_var(4, 20.0, 3.0), _var(4, 40.0, 3.0)])
    assert r["fuente_error"] == "entre_pasadas" and r["gl"] == 1
    assert (r["ic95"][1] - r["ic95"][0]) / 2 > 20.0          # no se inventa precisión
    assert abs(r["media"] - 30.0) < 1e-9


def test_t975_es_conservador_entre_valores_tabulados():
    assert t975(1) == 12.71 and t975(11) == t975(10) and t975(40) == 1.96


def test_motivos_de_exclusion():
    ok = {"cinematica_eventos": {"variables": {"x": {}}, "es_sprint": {"es_sprint": True},
                                 "regularidad": {"regular": True}}}
    assert motivo_exclusion(ok) is None
    assert "sprint" in motivo_exclusion({"cinematica_eventos": {**ok["cinematica_eventos"], "es_sprint": {"es_sprint": False}}})
    assert "irregular" in motivo_exclusion({"cinematica_eventos": {**ok["cinematica_eventos"], "regularidad": {"regular": False}}})
    assert "cámara lenta" in motivo_exclusion({"cinematica_eventos": {**ok["cinematica_eventos"], "sospecha_camara_lenta": {"x": 1}}})
    mala = {**ok, "calidad_video": {"chequeos": [{"estado": "falla", "mensaje": "Resolución baja."}]}}
    assert "Resolución baja" in motivo_exclusion(mala)


def _pasada(sid, **kw):
    return {"session_id": sid, "cinematica_eventos": analizar_cinematica_eventos(corredor(**kw), 120.0, edad=20),
            "video_info": {"valid_rate_pct": 100.0, "valid_frames": 400}, "analisis_articular": {"articulaciones_evaluadas": 3}}


def test_jornada_con_dos_sprints_y_un_trote():
    trote = _pasada(3, periodo=0.8, apoyo=0.3 / 0.8, dur=6.0)
    r = analizar_jornada([_pasada(1), _pasada(2), trote], edad=20)
    assert r["disponible"] and r["pasadas_incluidas"] == [1, 2]
    assert r["pasadas_excluidas"][0]["session_id"] == 3 and "sprint" in r["pasadas_excluidas"][0]["motivo"]
    assert r["ipt_score"] is not None and len(r["variables_comparables"]) >= 2
    assert r["recomendaciones"] is not None


def test_jornada_con_una_sola_pasada_valida_no_se_calcula():
    trote = _pasada(2, periodo=0.8, apoyo=0.3 / 0.8, dur=6.0)
    r = analizar_jornada([_pasada(1), trote], edad=20)
    assert r["disponible"] is False and "al menos 2" in r["motivo"]


def test_falla_de_la_jornada_informa_en_cuantas_pasadas_aparece():
    # Recobro alterado (rodilla mínima 55°, ADR-023) en ambas pasadas: la jornada lo confirma 2 de 2.
    r = analizar_jornada([_pasada(1, rod_min=55.0), _pasada(2, rod_min=55.0)], edad=20)
    item = r["comparacion_referencia"]["rodilla_min_balanceo"]
    assert item["estado"] == "alteracion"
    assert item["consistencia_entre_pasadas"] == {"en_pasadas": 2, "misma_direccion": 2, "de": 2}


def test_el_mismo_video_subido_dos_veces_cuenta_una_sola_vez():
    a, b, c = _pasada(1), _pasada(2), _pasada(3)
    a["video_info"]["sha256"] = c["video_info"]["sha256"] = "abc"
    r = analizar_jornada([a, b, c], edad=20)
    assert r["pasadas_incluidas"] == [2, 3]
    assert r["pasadas_excluidas"] == [{"session_id": 1, "motivo": "Es el mismo video que la sesión 3: se cuenta una sola vez."}]
