"""Pruebas del motor de recomendaciones (ADR-018): sin dato no hay recomendación."""
from recomendaciones import banda_edad, evaluar_confianza, generar_recomendaciones
from metrics_engine import calculate_ipt_referenciado

VIDEO_OK = {"valid_rate_pct": 90.0, "valid_frames": 120, "low_confidence": False}
ARTIC_OK = {"articulaciones_evaluadas": 3, "articulaciones": {
    "rodilla": {"evaluable": True, "simetria": 77.0},
    "cadera": {"evaluable": True, "simetria": 85.5},
    "tobillo": {"evaluable": True, "simetria": 60.0}}}


def ipt(edad=15, **valores):
    """IPT v2 a partir de la comparación con la referencia (ADR-023)."""
    from cinematica_eventos import comparar_con_referencia
    variables = {k: {"n": 6, "media": v, "por_pierna": {}} for k, v in valores.items()}
    return calculate_ipt_referenciado(comparar_con_referencia(variables, 120.0, edad, True))


def test_banda_de_edad():
    assert banda_edad(12)["etiqueta"] == "Sub-14"
    assert banda_edad(13)["etiqueta"] == "Sub-14"
    assert banda_edad(14)["etiqueta"] == "Sub-16"
    assert banda_edad(15)["etiqueta"] == "Sub-16"
    assert banda_edad(16)["etiqueta"] == "Sub-18"
    assert banda_edad(17)["etiqueta"] == "Sub-18"
    for fuera in (None, 9, 18, 40, "abc"):
        assert banda_edad(fuera)["etiqueta"] is None          # no se inventa una banda


def test_sin_metricas_no_recomienda():
    r = generar_recomendaciones(None, None, VIDEO_OK, 15)
    assert r["disponible"] is False and r["hallazgos"] == []
    r = generar_recomendaciones({}, None, VIDEO_OK, 15)
    assert r["disponible"] is False


def test_baja_confianza_no_recomienda():
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, {"valid_rate_pct": 45.0, "valid_frames": 80}, 15)
    assert r["disponible"] is False and "repite el video" in r["motivo_no_disponible"]
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, {"valid_rate_pct": 90.0, "valid_frames": 12}, 15)
    assert r["disponible"] is False
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, None, 15)
    assert r["confianza"]["nivel"] == "baja" and r["disponible"] is False
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, {**VIDEO_OK, "low_confidence": True}, 15)
    assert r["disponible"] is False


def test_tecnica_en_rango_no_genera_hallazgos():
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=32.0, rodilla_despegue=156.0), ARTIC_OK, VIDEO_OK, 15)
    assert r["disponible"] is True and r["hallazgos"] == [] and "mensaje" in r


def test_hallazgos_con_referencia_publicada():
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0, distancia_relativa_contacto=66.0,
                                    rodilla_despegue=160.0), ARTIC_OK, VIDEO_OK, 15)
    ids = [h["id"] for h in r["hallazgos"]]
    assert ids == ["rodilla_min_balanceo", "distancia_relativa_contacto"]   # ordenados por |z|
    for h in r["hallazgos"]:
        assert h["fuente"].startswith("Miyashiro") and h["estado_respaldo"] == "referencia_publicada"
        assert h["metrica"] and h["umbral"] and h["severidad"] == "alta"
    por_id = {h["id"]: h for h in r["hallazgos"]}
    assert por_id["rodilla_min_balanceo"]["tipo"] == "recobro"
    assert por_id["distancia_relativa_contacto"]["tipo"] == "contacto"
    assert "sobrezancada" in por_id["distancia_relativa_contacto"]["interpretacion"]
    assert "adultos" in por_id["rodilla_min_balanceo"]["interpretacion"]      # atleta de 15 años


def test_diferencia_menor_que_el_error_del_metodo_no_genera_hallazgo():
    # 44° en el recobro: z = 2,2 pero 12,4° no supera el error del método (14,6°).
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=44.0), ARTIC_OK, VIDEO_OK, 15)
    assert r["hallazgos"] == []


def test_variables_no_comparables_se_declaran():
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=32.0), ARTIC_OK, VIDEO_OK, 15)
    assert any(t.startswith("Rodilla al contacto") for t in r["no_evaluado"])
    assert any("tronco" in t for t in r["no_evaluado"])


def test_edad_desconocida_se_declara():
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, VIDEO_OK, None)
    assert r["banda_edad"]["etiqueta"] is None and "Edad no registrada" in r["advertencia"]


def test_confianza_media_por_pocas_articulaciones():
    c = evaluar_confianza({"valid_rate_pct": 90.0, "valid_frames": 100}, {"articulaciones_evaluadas": 1})
    assert c["nivel"] == "media"


def test_la_correccion_depende_del_sentido_del_error():
    # Pie muy por delante de la cadera (z = +4,5): sobrezancada. Muy cerca bajo la cadera (z = −4,5): sin corrección.
    lejos = generar_recomendaciones(ipt(distancia_relativa_contacto=66.0), ARTIC_OK, VIDEO_OK, 15)
    cerca = generar_recomendaciones(ipt(distancia_relativa_contacto=33.6), ARTIC_OK, VIDEO_OK, 15)
    hl, hc = lejos["hallazgos"][0], cerca["hallazgos"][0]
    assert hl["sentido"] == "mayor" and hl["correccion"]["objetivo"] == "overstriding"
    assert hc["sentido"] == "menor" and hc["correccion"] is None and "No se prescribe" in hc["sin_correccion"]
    assert [p["objetivo"] for p in lejos["plan_correccion"]] == ["overstriding"]
    assert cerca["plan_correccion"] == [] and "No se prescriben ejercicios" in cerca["mensaje"]


def test_frecuencia_alta_no_pide_subir_la_frecuencia():
    alta = generar_recomendaciones(ipt(edad=20, frecuencia_paso_hz=5.8, rodilla_min_balanceo=32.0), ARTIC_OK, VIDEO_OK, 20)
    baja = generar_recomendaciones(ipt(edad=20, frecuencia_paso_hz=3.4, rodilla_min_balanceo=32.0), ARTIC_OK, VIDEO_OK, 20)
    assert alta["plan_correccion"] == []
    assert baja["plan_correccion"][0]["objetivo"] == "cadence"


def test_en_menores_la_frecuencia_es_un_dato_y_no_una_falla():
    # ADR-048: 3,2 pasos/s es normal en una escolar en sprint; no se compara con velocistas adultos.
    r = ipt(edad=13, frecuencia_paso_hz=3.2, rodilla_min_balanceo=32.0)
    assert generar_recomendaciones(r, ARTIC_OK, VIDEO_OK, 13)["plan_correccion"] == []


def test_recobro_segun_sentido():
    talon_bajo = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, VIDEO_OK, 15)
    assert talon_bajo["hallazgos"][0]["correccion"]["objetivo"] == "knee_flexion"
    # Rodilla más cerrada que la referencia en el recobro: no es una falla que corregir.
    from recomendaciones import hallazgos_por_referencia
    comp = {"rodilla_min_balanceo": {"etiqueta": "Rodilla mínima en el recobro", "unidad": "°", "estado": "alteracion",
                                     "valor": 8.0, "z": -4.2, "sentido": "menor", "n": 6,
                                     "referencia": {"media": 31.6, "de": 5.6}}}
    assert hallazgos_por_referencia(comp)[0]["correccion"] is None


def test_plan_ordenado_por_alejamiento_y_prescripcion():
    from correcciones import OBJETIVOS, prescripcion_desde_plan
    r = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0, distancia_relativa_contacto=66.0,
                                    rodilla_despegue=172.0), ARTIC_OK, VIDEO_OK, 15)
    plan = r["plan_correccion"]
    assert [p["objetivo"] for p in plan] == ["knee_flexion", "overstriding", "backside"]
    assert [p["prioridad"] for p in plan] == [1, 2, 3]
    assert plan[0]["z_max"] >= plan[1]["z_max"] >= plan[2]["z_max"]
    assert plan[0]["hallazgos"] == ["rodilla_min_balanceo"] and plan[0]["ejercicios"]
    pres = prescripcion_desde_plan(r)
    assert pres["objetivo"] == "knee_flexion" and pres["cue_verbal"] == OBJETIVOS["knee_flexion"]["cue_verbal"]
    assert "60.0" in pres["causa_biomecanica"] and pres["ejercicios"][0]["catalogo_id"]
    # Sin recomendaciones disponibles (baja confianza) no hay prescripción.
    baja = generar_recomendaciones(ipt(rodilla_min_balanceo=60.0), ARTIC_OK, {"valid_rate_pct": 40.0, "valid_frames": 80}, 15)
    assert prescripcion_desde_plan(baja) is None


def test_tabla_de_correccion_completa_y_coherente():
    from correcciones import CORRECCION_POR_SENTIDO, OBJETIVOS
    from referencias import REFERENCIA_MAXIMA_VELOCIDAD
    for variable in REFERENCIA_MAXIMA_VELOCIDAD["variables"]:
        for sentido in ("mayor", "menor"):
            assert (variable, sentido) in CORRECCION_POR_SENTIDO, (variable, sentido)   # ninguna queda sin decidir
    for objetivo in CORRECCION_POR_SENTIDO.values():
        assert objetivo is None or objetivo in OBJETIVOS
    for o in OBJETIVOS.values():
        assert o["ejercicios"] and all(e["catalogo_id"].startswith("D-") for e in o["ejercicios"])


def test_falla_confirmada_solo_si_el_ic_de_los_pasos_queda_fuera_de_2_de():
    """ADR-029: la media fuera de 2 DE no basta si la variación entre pasos no permite afirmarlo."""
    from cinematica_eventos import comparar_con_referencia
    from metrics_engine import calculate_ipt_referenciado
    def comp(ic, media=60.0):
        return comparar_con_referencia({"rodilla_min_balanceo": {"n": 6, "media": media, "ic95": ic, "por_pierna": {}},
                                        "muslo_max_elevacion": {"n": 6, "media": 70.0, "ic95": [68.0, 72.0]}},
                                       120.0, 15, True)
    # Límite de 2 DE: 31,6 + 2 · 5,6 = 42,8°. IC [55, 65] queda fuera: falla confirmada.
    firme = comp([55.0, 65.0])
    assert firme["rodilla_min_balanceo"]["estado"] == "alteracion"
    # IC [41, 55] (±7°) cruza el límite: no se afirma la falla, pero la variable sigue siendo comparable.
    dudosa = comp([41.0, 55.0], media=48.0)
    assert dudosa["rodilla_min_balanceo"]["estado"] == "dentro_de_la_variabilidad_entre_pasos"
    assert dudosa["rodilla_min_balanceo"]["ic95"] == [41.0, 55.0]
    # ADR-044: un IC de ±22° (más de 2 DE de la referencia) ya no permite ubicar al atleta: no se compara.
    assert comp([38.0, 82.0])["rodilla_min_balanceo"]["estado"] == "no_comparable"
    r = generar_recomendaciones(calculate_ipt_referenciado(dudosa), ARTIC_OK, VIDEO_OK, 15)
    assert r["hallazgos"] == [] and r["plan_correccion"] == []
    ipt_eval = calculate_ipt_referenciado(dudosa)
    assert "rodilla_min_balanceo" in ipt_eval["variables_usadas"]          # su z sigue entrando al IPT


if __name__ == "__main__":
    pruebas = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for prueba in pruebas:
        prueba()
    print(f"[OK] {len(pruebas)} pruebas del motor de recomendaciones aprobadas.")
