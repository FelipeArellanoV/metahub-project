"""
Nivel del análisis según lo que el video permitió medir (ADR-037).

En la cancha la toma casi nunca es perfecta. En vez de "sirve / no sirve", el análisis informa un nivel:

  completo      se comparó el tiempo de apoyo (cámara lenta de 240 c/s o más) además de los ángulos;
  tecnico       se comparó al menos un ángulo en el contacto o el despegue (60 c/s o más);
  basico        se comparó el recobro o la frecuencia de paso (vale con 30 c/s, con pasos regulares);
  descriptivo   no se pudo comparar con la referencia, pero el corredor se midió: rangos articulares del tramo y
                fotogramas para que el entrenador observe. Sin puntaje y sin fallas;
  no_analizable no se identificó al corredor.

Si la calidad del video es "insuficiente" (ADR-019), el nivel queda como máximo en "descriptivo": un número que
la propia app considera poco fiable no se presenta como comparación con la referencia.
Todo lo que se informa sale del análisis; aquí solo se ordena y se explica.

Aspectos a revisar (ADR-044): variables medidas cuyo valor cae fuera del rango de la referencia (|z| > 2) pero que
no se pudieron confirmar como falla (pocos pasos, pasos irregulares, calidad o diferencia dentro del error). Se
muestran con su ± y los instantes del video para que el entrenador los mire en los fotogramas. Nunca prescriben
ejercicios ni entran en el IPT. Exigen que la detección de pasos sea regular (3 o más pasos completos y estables): con
pasos irregulares los valores por paso pueden ser artefactos de contactos falsos (en un video real de prueba, dos
recobros entre contactos de 0 cuadros daban muslo a 72° y a 33°). No se incluyen las variables cuyo valor no tiene sentido en este video: instantes de
contacto o despegue con pocos cuadros por segundo o con el apoyo inestable, carreras que no son sprint (la
referencia no aplica) o sentido de carrera desconocido.
"""
from referencias import REFERENCIA_MAXIMA_VELOCIDAD

ESTADOS_COMPARADOS = ("alteracion", "dentro_de_referencia", "dentro_del_error_del_metodo",
                      "dentro_de_la_variabilidad_entre_pasos")
GRUPO_COMPLETO = ("tiempo_apoyo_s",)
GRUPO_TECNICO = ("rodilla_contacto", "rodilla_despegue", "muslo_contacto", "muslo_despegue",
                 "muslo_contralateral_contacto", "distancia_relativa_contacto", "distancia_relativa_despegue")
GRUPO_BASICO = ("rodilla_min_balanceo", "muslo_max_elevacion", "frecuencia_paso_hz")
MIN_CUADROS_DESCRIPTIVO = 10
PIERNA_PX_PRECISION_BAJA = 80   # sin precisión medida: bajo este largo de pierna, los ángulos se presentan como orientativos
Z_ASPECTO = 2.0
MIN_PASOS_ASPECTO = 3
VARIABLES_DE_INSTANTE = ("rodilla_contacto", "rodilla_despegue", "muslo_contacto", "muslo_despegue",
                         "muslo_contralateral_contacto", "distancia_relativa_contacto",
                         "distancia_relativa_despegue", "tiempo_apoyo_s")
VARIABLES_DE_RECOBRO = ("rodilla_min_balanceo", "muslo_max_elevacion")

TITULOS = {
    "completo": "Análisis completo",
    "tecnico": "Análisis técnico",
    "basico": "Análisis básico",
    "descriptivo": "Observación descriptiva",
    "no_analizable": "No se pudo analizar",
}
RESUMENES = {
    "completo": "Se compararon con la referencia los ángulos del paso y los tiempos de apoyo.",
    "tecnico": "Se compararon con la referencia ángulos del contacto o del despegue. Los tiempos de apoyo necesitan cámara lenta de 240 c/s.",
    "basico": "Se compararon con la referencia el recobro de la pierna o la frecuencia de paso. Los ángulos del contacto y del despegue necesitan más cuadros por segundo o pasos más estables.",
    "descriptivo": "El corredor se midió, pero el video no permite compararlo con la referencia de forma fiable. Se muestran los rangos de movimiento y los fotogramas para la observación del entrenador, sin puntaje ni fallas.",
    "no_analizable": "No se identificó a un corredor en el video.",
}


def _comparadas(comparacion, grupo, incluir_previas=False):
    """Variables del grupo comparadas con la referencia. Con incluir_previas, también las que se compararon y luego
    quedaron como no comparables por la calidad del video (ver aplicar_control_de_calidad)."""
    return [k for k in grupo if (comparacion.get(k) or {}).get("estado") in ESTADOS_COMPARADOS
            or (incluir_previas and (comparacion.get(k) or {}).get("estado_antes_de_calidad") in ESTADOS_COMPARADOS)]


def retirar_comparaciones(comparacion, motivo):
    """Retira todas las variables de la comparación con la referencia (ADR-047: cámara lenta no indicada). Las
    comparadas guardan su estado en "estado_antes_de_bloqueo"; todas quedan no_comparable, sin z y con el motivo."""
    n = 0
    for c in (comparacion or {}).values():
        if not isinstance(c, dict):
            continue
        if c.get("estado") in ESTADOS_COMPARADOS:
            c["estado_antes_de_bloqueo"] = c["estado"]
            n += 1
        c["estado"] = "no_comparable"
        c["motivo"] = motivo
        c.pop("z", None)
        c.pop("diferencia", None)
    return n


def aplicar_control_de_calidad(comparacion, calidad_video):
    """
    Si la calidad del video es insuficiente, ninguna variable se compara con la referencia: el estado pasa a
    "no_comparable" con el motivo, y el estado original queda en "estado_antes_de_calidad" para la trazabilidad.
    Así el IPT, las fallas y la línea base no usan comparaciones que la propia app considera poco fiables.
    Devuelve cuántas variables se retiraron.
    """
    if (calidad_video or {}).get("apta_para_analisis") is not False:
        return 0
    fallas = [c.get("mensaje") for c in (calidad_video or {}).get("chequeos") or [] if c.get("estado") == "falla"]
    motivo = "Calidad del video insuficiente para comparar con la referencia: " + " ".join(f for f in fallas if f)
    n = 0
    for c in (comparacion or {}).values():
        if isinstance(c, dict) and c.get("estado") in ESTADOS_COMPARADOS:
            c["estado_antes_de_calidad"] = c["estado"]
            c["estado"] = "no_comparable"
            c["motivo"] = motivo.strip()
            n += 1
    return n


def _para_mejorar(cinematica, calidad_video, fs):
    """Cambios concretos de grabación, en orden de impacto, deducidos de lo que limitó este video."""
    out = []
    chequeos = {c.get("id"): c for c in (calidad_video or {}).get("chequeos") or []}
    lenta = cinematica.get("sospecha_camara_lenta")
    if lenta:
        out.append(f"El video parece estar en cámara lenta: confirma el factor con «Reanalizar» (probablemente "
                   f"×{lenta.get('factor_probable')}: ×2 si se grabó a 60 cuadros/s, ×4 a 120, ×8 a 240). En los próximos "
                   "videos, comparte el archivo original y no por WhatsApp, que borra ese dato.")
    elif fs is not None and fs < 60:
        out.append("Grabar en cámara lenta (120 a 240 cuadros/s) e indicar el factor al subir: con "
                   f"{fs:.0f} cuadros/s reales no se pueden medir los ángulos del contacto ni del despegue.")
    elif fs is not None and fs < 240:
        out.append("Para medir el tiempo de apoyo, grabar a 240 cuadros/s.")
    # Tamaño (ADR-044/047): con la precisión medida, solo se aconseja acercar si el atleta es demasiado chico o el
    # esqueleto quedó inestable; si no, acercar reduciría los pasos en cuadro, que es lo que más limita en la práctica.
    tam = chequeos.get("tamano_atleta") or {}
    prec = chequeos.get("precision")
    if (tam.get("estado") == "falla" or (prec and prec.get("estado") in ("falla", "aviso"))
            or (not prec and tam.get("estado") == "aviso")):
        out.append("Acercar un poco la cámara, sin pasar de 7 u 8 m del carril: el atleta debe verse más grande y el "
                   "esqueleto más estable.")
    pasos = cinematica.get("conteo_pasos")
    reg = cinematica.get("regularidad") or {}
    if pasos is not None and pasos < 4 or (reg and not reg.get("regular") and any("Menos de tres pasos" in m for m in reg.get("motivos") or [])):
        out.append("Partir 15 a 20 m antes de la zona filmada y seguir corriendo hasta salir del cuadro, con la cámara a 7 u 8 m "
                   "para que el atleta pase al menos 2 segundos en la imagen: se necesitan 4 apoyos seguidos o más.")
    sprint = cinematica.get("es_sprint") or {}
    if sprint and sprint.get("es_sprint") is False and "trote" in (sprint.get("motivo") or ""):
        out.append("Correr a máxima velocidad: la referencia es de sprint, no de trote.")
    det = chequeos.get("deteccion")
    if det and det.get("estado") in ("falla", "aviso"):
        out.append("Una sola persona en la imagen, con el cuerpo completo y ropa que contraste con el fondo.")
    for c in (calidad_video or {}).get("chequeos") or []:
        if c.get("estado") in ("falla", "aviso") and c.get("id") not in ("tamano_atleta", "deteccion", "fps", "duracion") \
                and c.get("como_corregir"):
            out.append(c["como_corregir"])
    return list(dict.fromkeys(out))


def _aspectos_a_revisar(cinematica):
    """Desvíos observados que no se pudieron confirmar (ver docstring del módulo)."""
    from recomendaciones import LECTURA       # import tardío: misma redacción que los hallazgos
    cin = cinematica or {}
    comp = cin.get("comparacion") or {}
    fs = cin.get("fs_muestreo") or 0.0
    es_sprint = (cin.get("es_sprint") or {}).get("es_sprint")
    apoyo_estable = (cin.get("apoyo_estable") or {}).get("estable")
    sentido = (cin.get("sentido_de_carrera") or {}).get("sentido")
    if not (cin.get("regularidad") or {}).get("regular") or cin.get("sospecha_camara_lenta"):
        return []
    refs = REFERENCIA_MAXIMA_VELOCIDAD["variables"]
    pasos = cin.get("pasos") or []
    out = []
    for k, c in comp.items():
        obs = c.get("observado") or {}
        r = refs.get(k) or {}
        if c.get("estado") in ("alteracion", "dentro_de_referencia") or obs.get("valor") is None or not r:
            continue
        if (obs.get("n") or 0) < MIN_PASOS_ASPECTO or es_sprint is False:
            continue
        if fs < r.get("fs_min", 0.0) or (k in VARIABLES_DE_INSTANTE and apoyo_estable is False):
            continue
        if r.get("requiere_sentido") and sentido is None:
            continue
        dif = obs["valor"] - r["media"]
        z = dif / r["de"]
        if abs(z) <= Z_ASPECTO:
            continue
        sentido_dif = "mayor" if dif > 0 else "menor"
        momentos = [p["t_contacto"] for p in pasos if p.get(k) is not None and p.get("t_contacto") is not None]
        out.append({
            "variable": k, "etiqueta": c.get("etiqueta") or k, "unidad": c.get("unidad"),
            "valor": obs["valor"], "n": obs["n"], "ic95": obs.get("ic95"), "error_video": obs.get("error_video"),
            "referencia": {"media": r["media"], "de": r["de"]}, "z": round(z, 2), "sentido": sentido_dif,
            "lectura": LECTURA.get((k, sentido_dif)),
            "por_que_no_se_confirma": c.get("motivo") or {
                "dentro_del_error_del_metodo": "La diferencia es menor que el error del método.",
                "dentro_de_la_variabilidad_entre_pasos": "La variación entre pasos no permite afirmarlo.",
                "insuficiente": "Muy pocos pasos medidos.",
            }.get(c.get("estado"), "No se pudo comparar con la referencia."),
            # Para el recobro, el contacto que lo cierra; para los demás, el contacto del paso.
            "momentos_s": momentos[:6],
            "momento_descripcion": ("contacto que cierra el recobro medido" if k in VARIABLES_DE_RECOBRO
                                    else "contacto del paso medido"),
            "nota_poblacion": c.get("nota_poblacion"),
        })
    out.sort(key=lambda a: -abs(a["z"]))
    return out


def _descriptivo(inputs_robustos, analisis_articular, cinematica):
    ir = inputs_robustos or {}
    aa = analisis_articular or {}
    tr = aa.get("tronco_inclinacion") or {}
    filas = []
    if ir.get("rodilla_p5") is not None:
        filas.append({"clave": "rodilla_min", "etiqueta": "Rodilla más doblada (recobro)", "valor": ir["rodilla_p5"], "unidad": "°",
                      "nota": "Ángulo interior cadera-rodilla-tobillo; percentil 5 del tramo."})
    if ir.get("rodilla_p95") is not None:
        filas.append({"clave": "rodilla_max", "etiqueta": "Rodilla más estirada", "valor": ir["rodilla_p95"], "unidad": "°",
                      "nota": "Percentil 95 del tramo."})
    if ir.get("cadera_flexion_max") is not None:
        filas.append({"clave": "cadera_flexion", "etiqueta": "Flexión máxima de cadera", "valor": ir["cadera_flexion_max"], "unidad": "°",
                      "nota": "180° menos el percentil 5 del ángulo hombro-cadera-rodilla."})
    if tr.get("media") is not None:
        filas.append({"clave": "tronco", "etiqueta": "Inclinación del tronco", "valor": tr["media"], "unidad": "°",
                      "nota": f"Media del tramo (entre {tr.get('p5')}° y {tr.get('p95')}°)."})
    pierna = cinematica.get("largo_pierna_px")
    medida = cinematica.get("precision") or {}
    precision, de_rodilla = None, None
    if medida.get("disponible"):
        # ADR-044: con la precisión medida en el video, la calificación sale del error, no del tamaño en píxeles.
        from calidad_video import ERROR_PILOTO_GRADOS
        de_rodilla = (medida.get("de_cuadro") or {}).get("rodilla_grados")
        if de_rodilla is not None:
            precision = "baja" if 2 * de_rodilla > ERROR_PILOTO_GRADOS else "adecuada"
    elif isinstance(pierna, (int, float)):
        precision = ("baja" if pierna < PIERNA_PX_PRECISION_BAJA else "adecuada")
    if de_rodilla is not None:
        nota_precision = (f"Precisión medida en este video: ±{de_rodilla:.1f}° por cuadro en la rodilla "
                          f"(±{2 * de_rodilla:.1f}° al 95 %)" +
                          (": los ángulos son orientativos." if precision == "baja" else
                           ". Sirven para observar y para comparar con otro video grabado igual."))
    elif precision == "baja":
        nota_precision = f"La pierna mide unos {pierna:.0f} px en la imagen: los ángulos son orientativos."
    else:
        nota_precision = "Sirven para observar y para comparar con otro video grabado igual."
    return {
        "variables": filas,
        "largo_pierna_px": pierna,
        "precision": precision,
        "error_rodilla_cuadro": de_rodilla,
        "nota": "Valores del tramo completo, sin comparar con la referencia. " + nota_precision,
    }


def evaluar_nivel(cinematica, calidad_video, analisis_articular, inputs_robustos, cuadros_validos, tramo=None):
    cin = cinematica or {}
    comp = cin.get("comparacion") or {}
    fs = cin.get("fs_muestreo")
    calidad_insuficiente = (calidad_video or {}).get("apta_para_analisis") is False
    completo = _comparadas(comp, GRUPO_COMPLETO, calidad_insuficiente)
    tecnico = _comparadas(comp, GRUPO_TECNICO, calidad_insuficiente)
    basico = _comparadas(comp, GRUPO_BASICO, calidad_insuficiente)
    if completo and (tecnico or basico):
        nivel = "completo"
    elif tecnico:
        nivel = "tecnico"
    elif basico:
        nivel = "basico"
    elif (cuadros_validos or 0) >= MIN_CUADROS_DESCRIPTIVO:
        nivel = "descriptivo"
    else:
        nivel = "no_analizable"

    limitado_por_calidad = calidad_insuficiente and nivel in ("completo", "tecnico", "basico")
    if limitado_por_calidad:
        nivel = "descriptivo"
    if nivel == "no_analizable" and tramo and tramo.get("aplicado") is False and (cuadros_validos or 0) == 0:
        motivo_no = "No se detectó a ninguna persona corriendo."
    else:
        motivo_no = None

    medidas = set(completo + tecnico + basico) if not limitado_por_calidad else set()
    no_medido = []
    for k, c in comp.items():
        if k in medidas:
            continue
        motivo = c.get("motivo")
        no_medido.append({"variable": k, "etiqueta": c.get("etiqueta") or k, "motivo": motivo})

    out = {
        "nivel": nivel,
        "titulo": TITULOS[nivel],
        "resumen": RESUMENES[nivel] if not motivo_no else motivo_no,
        "comparadas": [{"variable": k, "etiqueta": (comp.get(k) or {}).get("etiqueta") or k} for k in comp if k in medidas],
        "no_comparadas": no_medido,
        "para_mejorar": _para_mejorar(cin, calidad_video, fs),
        "limitado_por_calidad": limitado_por_calidad,
    }
    if limitado_por_calidad:
        fallas = [c.get("mensaje") for c in (calidad_video or {}).get("chequeos") or [] if c.get("estado") == "falla"]
        out["resumen"] = ("La calidad del video no alcanza para comparar con la referencia: " +
                          " ".join(f.rstrip(".") + "." for f in fallas if f) +
                          " Se muestran los rangos de movimiento y los fotogramas para la observación del entrenador, "
                          "sin puntaje ni fallas.")
    if cin.get("sospecha_camara_lenta") and nivel != "no_analizable":
        out["resumen"] = ("El video parece estar en cámara lenta sin el factor indicado: los tiempos y los pasos saldrían "
                          "equivocados, así que no se comparó con la referencia. Confirma el factor con «Reanalizar» "
                          f"(probablemente ×{cin['sospecha_camara_lenta'].get('factor_probable')}).")
        out["sospecha_camara_lenta"] = cin["sospecha_camara_lenta"]
    if nivel != "no_analizable":
        out["descriptivo"] = _descriptivo(inputs_robustos, analisis_articular, cin)
        out["aspectos_a_revisar"] = _aspectos_a_revisar(cin)
        if out["aspectos_a_revisar"]:
            out["nota_aspectos"] = ("Desvíos que se ven en el video pero no se pudieron confirmar. Revíselos en los "
                                    "fotogramas indicados antes de decidir: no son fallas ni generan ejercicios.")
    # Condición fuera de la validada frente a Kinovea (ADR-044): se compara, pero se advierte.
    chequeos = {c.get("id"): c for c in (calidad_video or {}).get("chequeos") or []}
    fuera = []
    tam = chequeos.get("tamano_atleta") or {}
    if isinstance(tam.get("valor"), (int, float)) and tam["valor"] < 0.20 and nivel in ("completo", "tecnico", "basico"):
        fuera.append(f"El atleta ocupa {tam['valor'] * 100:.0f} % del alto de la imagen: el error del método frente a "
                     "Kinovea no se midió con atletas tan pequeños. La tolerancia usa la precisión medida en este video.")
    prec = chequeos.get("precision") or {}
    if prec.get("estado") == "aviso" and nivel in ("completo", "tecnico", "basico"):
        fuera.append(prec.get("mensaje"))
    out["fuera_de_condicion_validada"] = [f for f in fuera if f]
    return out
