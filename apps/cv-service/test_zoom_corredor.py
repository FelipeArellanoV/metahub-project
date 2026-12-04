"""Pruebas del tramo del corredor y el zoom de búsqueda (ADR-036)."""
import zoom_corredor as zc

W, H, FPS = 1280, 720, 30.0


def det(f, cx, alto=90.0, arriba=300.0):
    return {"f": f, "i": f, "cx": cx, "arriba": arriba, "abajo": arriba + alto}


def corredor(desde=40, hasta=100, x0=100.0, vx=18.0, alto=90.0):
    return [det(f, x0 + vx * (f - desde), alto) for f in range(desde, hasta)]


def test_elige_al_que_se_desplaza_y_no_al_que_esta_quieto():
    quieto = [det(f, 1100.0 + (f % 3), 200.0, 250.0) for f in range(0, 140)]   # otra persona, más grande y quieta
    corre = corredor()
    plan = zc.planificar(sorted(quieto + corre, key=lambda d: d["f"]), W, H, FPS, 140)
    assert plan is not None
    assert plan["detecciones_pista"] == len(corre)
    assert 40 - 4 <= plan["inicio"] <= 40 and 99 <= plan["fin"] <= 99 + 4


def test_alternancia_entre_dos_personas_no_une_las_pistas():
    dets = []
    for f in range(40, 100):
        dets.append(det(f, 100.0 + 18 * (f - 40)) if f % 2 == 0 else det(f, 1150.0, 200.0, 250.0))
    plan = zc.planificar(dets, W, H, FPS, 140)
    assert plan is not None
    # la posición esperada sigue al corredor, no a la persona quieta
    assert abs(zc.cx_esperado(plan, 70) - (100.0 + 18 * 30)) < 40


def test_sin_detecciones_suficientes_no_hay_plan():
    assert zc.planificar([det(1, 100.0), det(2, 120.0)], W, H, FPS, 10) is None
    assert zc.planificar([], W, H, FPS, 10) is None
    r = zc.resumen(None, FPS, 0, 0)
    assert r["aplicado"] is False and r["motivo"]


def test_zoom_solo_si_el_atleta_es_chico():
    chico = zc.planificar(corredor(alto=90.0), W, H, FPS, 140)       # 12,5 % del alto
    grande = zc.planificar(corredor(alto=300.0), W, H, FPS, 140)     # 42 % del alto
    assert chico["recorte"] is not None and chico["zoom"] >= 2.5
    assert grande["recorte"] is None and grande["zoom"] == 1.0


def test_recorte_mantiene_proporcion_altura_fija_y_queda_dentro_del_cuadro():
    plan = zc.planificar(corredor(alto=90.0), W, H, FPS, 140)
    cw, ch, cy = plan["recorte"]
    assert abs(cw / ch - W / H) < 0.01
    for f in (plan["inicio"], 70, plan["fin"]):
        x0, y0, x1, y1 = zc.caja_recorte(plan, f, W)
        assert 0 <= x0 and x1 <= W and y0 == cy and y1 - y0 == ch
        assert x0 <= zc.cx_esperado(plan, f) <= x1


def test_descarta_detecciones_lejos_de_la_pista():
    plan = zc.planificar(corredor(alto=90.0), W, H, FPS, 140)
    esperado = zc.cx_esperado(plan, 70)
    assert zc.es_el_corredor(plan, 70, esperado + 50)
    assert not zc.es_el_corredor(plan, 70, esperado + 400)
    assert zc.es_el_corredor(None, 70, 9999)   # sin plan no se filtra


def test_en_tramo_y_resumen():
    plan = zc.planificar(corredor(), W, H, FPS, 140)
    assert not zc.en_tramo(plan, 0) and zc.en_tramo(plan, 70) and not zc.en_tramo(plan, 139)
    r = zc.resumen(plan, FPS, 60, 57)
    assert r["aplicado"] and r["zoom_busqueda"] and r["cuadros_con_corredor"] == 57
    assert "no agrega detalle" in r["nota"]


# ------------------------------------------------------------------------------- ADR-045

def test_mosaico_cubre_el_cuadro_con_solape():
    piezas = zc.mosaico(W, H)
    assert all(x1 - x0 == y1 - y0 == 360 for x0, y0, x1, y1 in piezas)
    assert min(p[0] for p in piezas) == 0 and max(p[2] for p in piezas) == W
    assert min(p[1] for p in piezas) == 0 and max(p[3] for p in piezas) == H
    # franja muy ancha (1280×210): piezas cuadradas del alto disponible, a lo ancho
    franja = zc.mosaico(1280, 210)
    assert all(x1 - x0 == y1 - y0 == 160 for x0, y0, x1, y1 in franja)
    assert max(p[2] for p in franja) == 1280 and max(p[3] for p in franja) == 210


def test_fusiona_la_misma_persona_vista_en_dos_piezas():
    d = [det(5, 400.0), det(5, 410.0), det(5, 900.0), det(6, 420.0)]
    f = zc.fusionar_duplicados(d)
    assert [(x["i"], x["cx"]) for x in f] == [(5, 400.0), (5, 900.0), (6, 420.0)]


def test_recorte_no_es_mas_apaisado_que_16_9_en_un_video_franja():
    plan = zc.planificar([dict(x, arriba=80.0, abajo=120.0) for x in corredor(alto=40.0)], 1280, 210, FPS, 140)
    assert plan is not None and plan["recorte"] is not None
    cw, ch, _ = plan["recorte"]
    assert cw / ch <= 16 / 9 + 0.01
    assert plan["zoom"] > 4          # el detector ve al atleta >4 veces más grande que en la franja completa


def test_resumen_informa_la_busqueda_en_mosaico():
    plan = zc.planificar(corredor(alto=90.0), W, H, FPS, 140)
    plan["busqueda"] = "mosaico"
    r = zc.resumen(plan, FPS, 10, 9)
    assert r["busqueda"] == "mosaico" and "por partes" in r["nota"]


def test_en_una_franja_un_atleta_de_un_tercio_del_alto_igual_recibe_zoom():
    # 70 px en 1280×210 es 33 % del alto, pero para el detector (imagen cuadrada) es tan chico como 10 % de un 720p.
    plan = zc.planificar([dict(x, arriba=70.0, abajo=140.0) for x in corredor(alto=70.0)], 1280, 210, FPS, 140)
    assert plan["recorte"] is not None and plan["zoom"] > 3


def test_una_pose_mal_formada_no_parte_la_pista_del_corredor():
    # ADR-048 (video real): una detección basura desplazada 130 px se colaba en la pista y desviaba la predicción;
    # la detección siguiente del corredor quedaba fuera y la pista se partía. Con la mediana sigue entera.
    dets = corredor(desde=0, hasta=60, x0=1700.0, vx=-16.0, alto=225.0)
    basura = dict(dets[30], cx=dets[30]["cx"] + 130, arriba=dets[30]["abajo"] - 38)
    dets = dets[:30] + [basura] + dets[31:]
    largas = [p for p in zc.pistas(dets, 1920) if len(p) >= zc.MIN_DETECCIONES_PISTA]
    assert len(largas) == 1 and len(largas[0]) >= 59


def test_duracion_del_tramo():
    plan = zc.planificar(corredor(desde=30, hasta=60), W, H, FPS, 200)
    assert abs(zc.duracion_tramo_s(plan, FPS) - (plan["fin"] - plan["inicio"]) / FPS) < 1e-9
    assert zc.duracion_tramo_s(None, FPS) == 0.0
