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
"""

ESTADOS_COMPARADOS = ("alteracion", "dentro_de_referencia", "dentro_del_error_del_metodo",
                      "dentro_de_la_variabilidad_entre_pasos")
GRUPO_COMPLETO = ("tiempo_apoyo_s",)
GRUPO_TECNICO = ("rodilla_contacto", "rodilla_despegue", "muslo_contacto", "muslo_despegue",
                 "muslo_contralateral_contacto", "distancia_relativa_contacto", "distancia_relativa_despegue")
GRUPO_BASICO = ("rodilla_min_balanceo", "muslo_max_elevacion", "frecuencia_paso_hz")
MIN_CUADROS_DESCRIPTIVO = 10
PIERNA_PX_PRECISION_BAJA = 80   # bajo este largo de pierna en la imagen, los ángulos se presentan como orientativos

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
    if fs is not None and fs < 60:
        out.append("Grabar en cámara lenta (120 a 240 cuadros/s) e indicar el factor al subir: con "
                   f"{fs:.0f} cuadros/s reales no se pueden medir los ángulos del contacto ni del despegue.")
    elif fs is not None and fs < 240:
        out.append("Para medir el tiempo de apoyo, grabar a 240 cuadros/s.")
    tam = chequeos.get("tamano_atleta")
    if tam and tam.get("estado") in ("falla", "aviso"):
        out.append("Acercar la cámara a unos 5 o 6 m del carril: el atleta debe ocupar al menos un tercio del alto de la imagen.")
    pasos = cinematica.get("conteo_pasos")
    reg = cinematica.get("regularidad") or {}
    if pasos is not None and pasos < 4 or (reg and not reg.get("regular") and any("Menos de tres pasos" in m for m in reg.get("motivos") or [])):
        out.append("Partir 15 a 20 m antes de la zona filmada y seguir corriendo hasta salir del cuadro: se necesitan 4 apoyos seguidos o más.")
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
    precision = None
    if isinstance(pierna, (int, float)):
        precision = ("baja" if pierna < PIERNA_PX_PRECISION_BAJA else "adecuada")
    return {
        "variables": filas,
        "largo_pierna_px": pierna,
        "precision": precision,
        "nota": ("Valores del tramo completo, sin comparar con la referencia. "
                 + (f"La pierna mide unos {pierna:.0f} px en la imagen: los ángulos son orientativos."
                    if precision == "baja" else "Sirven para observar y para comparar con otro video grabado igual.")),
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
    if nivel != "no_analizable":
        out["descriptivo"] = _descriptivo(inputs_robustos, analisis_articular, cin)
    return out
