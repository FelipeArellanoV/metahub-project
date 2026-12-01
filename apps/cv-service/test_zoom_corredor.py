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
