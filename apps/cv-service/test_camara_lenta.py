"""Pruebas de la lectura y verificación del factor de cámara lenta (ADR-037)."""
import struct

import camara_lenta as cl


def atomo(tipo, cuerpo):
    return struct.pack(">I4s", 8 + len(cuerpo), tipo) + cuerpo


def mp4_con_capture_fps(valor, en_udta=False, clase=23):
    clave = b"com.android.capture.fps"
    keys = atomo(b"keys", struct.pack(">II", 0, 1) + struct.pack(">I4s", 8 + len(clave), b"mdta") + clave)
    dato = struct.pack(">f", valor) if clase == 23 else str(valor).encode()
    ilst = atomo(b"ilst", atomo(struct.pack(">I", 1), atomo(b"data", struct.pack(">II", clase, 0) + dato)))
    hdlr = atomo(b"hdlr", b"\0" * 8 + b"mdta" + b"\0" * 13)
    if en_udta:
        meta = atomo(b"meta", struct.pack(">I", 0) + hdlr + keys + ilst)
        moov = atomo(b"moov", atomo(b"mvhd", b"\0" * 100) + atomo(b"udta", meta))
    else:
        meta = atomo(b"meta", hdlr + keys + ilst)
        moov = atomo(b"moov", atomo(b"mvhd", b"\0" * 100) + meta)
    return atomo(b"ftyp", b"isom\0\0\0\0isom") + atomo(b"mdat", b"\0" * 64) + moov


def test_lee_capture_fps_de_android(tmp_path):
    for en_udta in (False, True):
        p = tmp_path / f"v{en_udta}.mp4"
        p.write_bytes(mp4_con_capture_fps(240.0, en_udta))
        assert abs(cl.leer_capture_fps(str(p)) - 240.0) < 1e-3


def test_lee_capture_fps_como_texto(tmp_path):
    p = tmp_path / "t.mp4"
    p.write_bytes(mp4_con_capture_fps(120, clase=1))
    assert cl.leer_capture_fps(str(p)) == 120.0


def test_sin_metadato_o_archivo_ilegible(tmp_path):
    p = tmp_path / "sin.mp4"
    p.write_bytes(atomo(b"ftyp", b"isom") + atomo(b"moov", atomo(b"mvhd", b"\0" * 100)))
    assert cl.leer_capture_fps(str(p)) is None
    assert cl.leer_capture_fps(str(tmp_path / "no_existe.mp4")) is None
    basura = tmp_path / "basura.mp4"
    basura.write_bytes(b"\xff" * 50 + b"com.android.capture.fps" + b"\x00" * 10)
    assert cl.leer_capture_fps(str(basura)) is None


def test_metadato_aplica_el_factor_si_no_se_indico():
    f, info = cl.decidir_factor(30.0, 1.0, 240.0)
    assert f == 8.0 and info["origen"] == "metadato" and info["fps_reales"] == 240.0
    assert "automáticamente" in info["advertencias"][0]


def test_metadato_prevalece_si_el_indicado_no_calza():
    f, info = cl.decidir_factor(30.0, 4.0, 240.0)
    assert f == 8.0 and info["origen"] == "metadato" and "Se usó el valor del archivo" in info["advertencias"][0]
    f, info = cl.decidir_factor(30.0, 8.0, 240.0)
    assert f == 8.0 and info["origen"] == "indicado_y_metadato" and not info["advertencias"]


def test_factor_imposible_se_corrige_a_uno():
    f, info = cl.decidir_factor(240.0, 8.0, None)
    assert f == 1.0 and info["origen"] == "corregido"
    f, info = cl.decidir_factor(30.0, 8.0, None)
    assert f == 8.0 and info["origen"] == "indicado" and not info["advertencias"]


def test_metadato_igual_al_archivo_no_es_camara_lenta():
    f, info = cl.decidir_factor(30.0, 1.0, 30.0)
    assert f == 1.0 and info["origen"] == "indicado"


def test_frecuencia_revela_un_factor_equivocado():
    _, info = cl.decidir_factor(30.0, 8.0, None)
    cl.revisar_con_frecuencia(info, 9.5, 8.0, 5)
    assert info["consistente"] is False and "demasiado alto" in info["advertencias"][-1]
    _, info = cl.decidir_factor(30.0, 1.0, None)
    cl.revisar_con_frecuencia(info, 0.6, 1.0, 5)
    assert info["consistente"] is False and "cámara lenta" in info["advertencias"][-1]
    _, info = cl.decidir_factor(30.0, 1.0, None)
    cl.revisar_con_frecuencia(info, 4.3, 1.0, 5)
    assert info["consistente"] is True and not info["advertencias"]
    cl.revisar_con_frecuencia(info, None, 1.0, 0)
    assert info["consistente"] is None


# ------------------------------------------------------------------------------- ADR-047

def _info():
    return {"origen": "indicado", "advertencias": []}


def _lento(cuadros, factor):
    """El mismo corredor visto en un archivo en cámara lenta: cada instante dura `factor` veces más."""
    return [{"t": c["t"] * factor, "kp": c["kp"]} for c in cuadros]


def test_sospecha_camara_lenta_sin_factor_y_sugiere_x4():
    from camara_lenta import sospechar_camara_lenta
    from test_cinematica_eventos import corredor
    info = _info()
    s = sospechar_camara_lenta(info, _lento(corredor(fs=120.0, dur=3.0), 4.0)[::4], 1.0)   # archivo a 30 c/s
    assert s is not None and s["factor_probable"] == 4 and s["paso_s"] >= 0.65
    assert info["sospecha_camara_lenta"] is s and info["consistente"] is False and "×4" in info["advertencias"][-1]


def test_tiempo_real_no_es_sospechoso():
    from camara_lenta import sospechar_camara_lenta
    from test_cinematica_eventos import corredor
    assert sospechar_camara_lenta(_info(), corredor(fs=30.0, dur=4.0), 1.0) is None


def test_con_factor_indicado_o_metadato_no_se_revisa():
    from camara_lenta import sospechar_camara_lenta
    from test_cinematica_eventos import corredor
    lento = _lento(corredor(fs=120.0, dur=3.0), 4.0)[::4]
    assert sospechar_camara_lenta(_info(), lento, 4.0) is None
    assert sospechar_camara_lenta({"origen": "metadato", "advertencias": []}, lento, 1.0) is None


def test_sospecha_retira_la_comparacion_y_los_aspectos():
    from camara_lenta import sospechar_camara_lenta
    from cinematica_eventos import analizar_cinematica_eventos
    from nivel_analisis import retirar_comparaciones, evaluar_nivel
    from test_cinematica_eventos import corredor
    lento = _lento(corredor(fs=120.0, dur=3.0), 4.0)[::4]
    cin = analizar_cinematica_eventos(lento, 30.0)
    s = sospechar_camara_lenta(_info(), lento, 1.0)
    cin["sospecha_camara_lenta"] = s
    retirar_comparaciones(cin["comparacion"], s["motivo"])
    assert all(c["estado"] == "no_comparable" and "z" not in c for c in cin["comparacion"].values())
    n = evaluar_nivel(cin, {"apta_para_analisis": True, "chequeos": []}, {}, {}, 100)
    assert n["nivel"] == "descriptivo" and n["aspectos_a_revisar"] == []
    assert "cámara lenta" in n["resumen"] and "×4" in n["para_mejorar"][0]


def test_video_acelerado_con_x1_se_informa_como_camara_rapida():
    from camara_lenta import revisar_con_frecuencia
    info = revisar_con_frecuencia({"advertencias": []}, 9.5, 1.0, 6)
    assert info["consistente"] is False and "acelerado" in info["advertencias"][0]
    info = revisar_con_frecuencia({"advertencias": []}, 9.5, 4.0, 6)
    assert "demasiado alto" in info["advertencias"][0]
