"""
Corrección según el error medido (ADR-027).

Una variable fuera de la referencia no se corrige siempre igual: depende de HACIA DÓNDE se aleja.
Un pie que toca el suelo muy por delante de la cadera (posible sobrezancada) pide otro trabajo que
un pie que toca más cerca de ella, y una frecuencia de paso más alta que la de los velocistas de
referencia no pide "subir la frecuencia".

Este módulo es la ÚNICA fuente de la regla "variable + sentido del error -> objetivo de corrección".
Lo usan los hallazgos (recomendaciones.py) y la prescripción del análisis (main.py); el frontend
asocia cada objetivo a los ejercicios de su catálogo (services/catalogoEjercicios.js), con los
mismos identificadores.

Las asociaciones son criterio de entrenamiento: hipótesis para el entrenador, no causas demostradas.
Cuando el sentido del error no tiene una corrección técnica clara, NO se prescribe nada y se dice por
qué. La tabla debe revisarla un profesional antes de usarse fuera del estudio.
"""

from evidencia import evidencia_de, evidencia_ejercicio

CRITERIO = ("Criterio de entrenamiento según el sentido del error; hipótesis a confirmar por el entrenador "
            "en el video y en la pista. No es diagnóstico.")

SIN_CORRECCION = ("La diferencia no se asocia a una corrección técnica concreta: puede deberse a la velocidad, "
                  "la estatura, la edad o el estilo del atleta. No se prescribe un ejercicio; la valora el entrenador.")

# Objetivos de corrección. Los ejercicios usan los identificadores del catálogo del frontend.
OBJETIVOS = {
    "overstriding": {
        "nombre": "Apoyo bajo la cadera (evitar la sobrezancada)",
        "que_corregir": "El pie debe llegar al suelo más cerca de la vertical de la cadera, con la pierna "
                        "bajando activa hacia atrás y no estirada por delante.",
        "cue_verbal": "Pisa debajo de la cadera, el pie baja como una garra",
        "error_evitar": "Estirar la pierna por delante del cuerpo para alargar el paso: frena cada apoyo.",
        "ejercicios": [
            {"catalogo_id": "D-11", "fase": "Fase 1 · Técnica", "nombre": "Marcha A con apoyo bajo la cadera"},
            {"catalogo_id": "D-05", "fase": "Fase 2 · Transferencia", "nombre": "Zarpazo activo en carrera (paw-back)"},
            {"catalogo_id": "D-12", "fase": "Complemento · Prevención", "nombre": "Nórdico de isquiosurales"},
        ],
    },
    "front_side": {
        "nombre": "Elevación del muslo y recobro adelante",
        "que_corregir": "La pierna libre debe adelantarse antes: el muslo sube más y llega por delante cuando "
                        "la otra pierna apoya.",
        "cue_verbal": "Rodilla al frente y arriba, rápido",
        "error_evitar": "Echar el tronco hacia atrás para subir la rodilla.",
        "ejercicios": [
            {"catalogo_id": "D-11", "fase": "Fase 1 · Técnica", "nombre": "Marcha A con apoyo bajo la cadera"},
            {"catalogo_id": "D-01", "fase": "Fase 2 · Coordinación", "nombre": "Skipping A sobre vallas bajas"},
        ],
    },
    "knee_flexion": {
        "nombre": "Recobro con talón alto",
        "que_corregir": "En el recobro la rodilla debe cerrarse más: el talón sube hacia el glúteo y la pierna "
                        "avanza con una palanca corta.",
        "cue_verbal": "Talón al glúteo y rodilla adelante",
        "error_evitar": "Patear hacia atrás sin adelantar la rodilla: el talón sube pero la pierna no avanza.",
        "ejercicios": [
            {"catalogo_id": "D-08", "fase": "Fase 1 · Aislamiento", "nombre": "Talón al glúteo dinámico"},
            {"catalogo_id": "D-01", "fase": "Fase 2 · Coordinación", "nombre": "Skipping A sobre vallas bajas"},
        ],
    },
    "backside": {
        "nombre": "Recobrar antes la pierna de atrás",
        "que_corregir": "La pierna queda demasiado atrás al despegar: el empuje se prolonga y el recobro empieza "
                        "tarde. Hay que soltar el suelo antes y recoger el talón.",
        "cue_verbal": "Suelta el suelo y recoge rápido",
        "error_evitar": "Buscar más empuje alargando el apoyo: aumenta el tiempo en el suelo.",
        "ejercicios": [
            {"catalogo_id": "D-08", "fase": "Fase 1 · Aislamiento", "nombre": "Talón al glúteo dinámico"},
            {"catalogo_id": "D-06", "fase": "Fase 2 · Transferencia", "nombre": "Skipping rápido en frecuencia"},
            {"catalogo_id": "D-12", "fase": "Complemento · Prevención", "nombre": "Nórdico de isquiosurales"},
        ],
    },
    "propulsion": {
        "nombre": "Empuje completo al despegar",
        "que_corregir": "El despegue termina antes de lo esperado: la cadera y la rodilla extienden menos. "
                        "Hay que empujar el suelo hacia atrás hasta el final del apoyo.",
        "cue_verbal": "Empuja la pista hacia atrás",
        "error_evitar": "Saltar hacia arriba en vez de empujar hacia atrás, o quebrar el tronco al empujar.",
        "ejercicios": [
            {"catalogo_id": "D-10", "fase": "Fase 1 · Activación", "nombre": "Empuje en pared a 45° con triple extensión"},
            {"catalogo_id": "D-04", "fase": "Fase 2 · Fuerza reactiva", "nombre": "Zancadas reactivas en gradas"},
        ],
    },
    "stiffness": {
        "nombre": "Apoyo firme y breve",
        "que_corregir": "El apoyo cede o dura demasiado: la pierna debe llegar firme y devolver la energía "
                        "con un contacto corto.",
        "cue_verbal": "Tobillo y rodilla firmes, el suelo quema",
        "error_evitar": "Aterrizar de talón o hundir la rodilla al apoyar.",
        "ejercicios": [
            {"catalogo_id": "D-07", "fase": "Fase 1 · Rigidez", "nombre": "Bote de tobillo continuo (pogo)"},
            {"catalogo_id": "D-06", "fase": "Fase 2 · Transferencia", "nombre": "Skipping rápido en frecuencia"},
        ],
    },
    "cadence": {
        "nombre": "Frecuencia de paso",
        "que_corregir": "Da menos pasos por segundo que la referencia. Antes de corregir, confirmar que corría "
                        "a máxima velocidad: la frecuencia depende de la velocidad y del largo de pierna.",
        "cue_verbal": "Pies rápidos, contactos cortos",
        "error_evitar": "Acortar el paso a propósito: la frecuencia sube, pero la velocidad no.",
        "ejercicios": [
            {"catalogo_id": "D-06", "fase": "Fase 1 · Frecuencia", "nombre": "Skipping rápido en frecuencia"},
        ],
    },
    "asymmetry": {
        "nombre": "Igualar ambas piernas",
        "que_corregir": "Los pasos de una pierna difieren de los de la otra. Confirmar en el video cuál es "
                        "(con una cámara no se sabe cuál es la izquierda) y trabajar la pierna con el valor más "
                        "alejado de la referencia.",
        "cue_verbal": "Mismo apoyo y mismo empuje con las dos piernas",
        "error_evitar": "Corregir sin confirmar la asimetría: la perspectiva 2D puede generar diferencias aparentes.",
        "ejercicios": [
            {"catalogo_id": "D-02", "fase": "Fase 1 · Estabilidad", "nombre": "Trabajo propioceptivo en tobillo unipodal"},
            {"catalogo_id": "D-09", "fase": "Fase 2 · Pliometría unilateral", "nombre": "Saltos a una pierna comparando ambas"},
        ],
    },
}

# (variable, sentido del error) -> objetivo. None = sin corrección técnica asociada.
# "mayor" / "menor" se refieren al valor del atleta frente a la media de la referencia (Miyashiro et al., 2019),
# con las convenciones de referencias.py (ángulo interior de rodilla: 180° = extendida; muslo respecto de la
# vertical, positivo por delante de la cadera).
CORRECCION_POR_SENTIDO = {
    # Contacto
    ("rodilla_contacto", "mayor"): "overstriding",          # llega con la rodilla más estirada
    ("rodilla_contacto", "menor"): "stiffness",             # la rodilla llega más flexionada: el apoyo cede
    ("muslo_contacto", "mayor"): "overstriding",            # muslo más adelantado al apoyar: alcanza con la pierna
    ("muslo_contacto", "menor"): "front_side",
    ("distancia_relativa_contacto", "mayor"): "overstriding",
    ("distancia_relativa_contacto", "menor"): None,
    ("tiempo_apoyo_s", "mayor"): "stiffness",
    ("tiempo_apoyo_s", "menor"): None,
    # Despegue
    ("rodilla_despegue", "mayor"): "backside",              # rodilla más extendida: empuje prolongado
    ("rodilla_despegue", "menor"): "propulsion",
    ("muslo_despegue", "mayor"): "propulsion",              # muslo menos atrás: el empuje termina antes
    ("muslo_despegue", "menor"): "backside",                # muslo más atrás: la pierna queda atrás
    ("distancia_relativa_despegue", "mayor"): "backside",
    ("distancia_relativa_despegue", "menor"): "propulsion",
    # Recobro
    ("rodilla_min_balanceo", "mayor"): "knee_flexion",      # el talón sube menos
    ("rodilla_min_balanceo", "menor"): None,
    ("muslo_max_elevacion", "mayor"): None,
    ("muslo_max_elevacion", "menor"): "front_side",
    ("muslo_contralateral_contacto", "mayor"): None,
    ("muslo_contralateral_contacto", "menor"): "front_side",  # pierna libre atrasada: recobro tardío
    # Ritmo
    ("frecuencia_paso_hz", "mayor"): None,
    ("frecuencia_paso_hz", "menor"): "cadence",
}


def correccion_para(variable, sentido):
    """Objetivo de corrección de una variable según el sentido de su error, o None si no corresponde."""
    clave = CORRECCION_POR_SENTIDO.get((variable, sentido))
    if clave is None:
        return None
    return {"objetivo": clave, **{k: OBJETIVOS[clave][k] for k in ("nombre", "que_corregir")}}


def plan_de_correccion(hallazgos, edad=None):
    """Objetivos a trabajar, del más urgente al menos urgente.

    La prioridad es el mayor |z| de los hallazgos que responden a cada objetivo: se corrige primero lo que más se
    aleja de la referencia. Los objetivos cuya relevancia contradice la evidencia (ADR-033) van al final, aunque su
    |z| sea mayor. Los hallazgos sin corrección asociada no entran al plan. Cada objetivo y cada ejercicio llevan su
    respaldo bibliográfico (evidencia.py)."""
    por_objetivo = {}
    for h in hallazgos or []:
        obj = (h.get("correccion") or {}).get("objetivo")
        if not obj:
            continue
        p = por_objetivo.setdefault(obj, {"objetivo": obj, "hallazgos": [], "z_max": 0.0, "severidad": "media"})
        p["hallazgos"].append(h["id"])
        p["z_max"] = max(p["z_max"], abs(h.get("z") or 0.0))
        if h.get("severidad") == "alta":
            p["severidad"] = "alta"
    for p in por_objetivo.values():
        p["evidencia"] = evidencia_de(p["objetivo"], edad)
    plan = sorted(por_objetivo.values(),
                  key=lambda p: (bool((p["evidencia"] or {}).get("prioridad_baja")), -p["z_max"]))
    for i, p in enumerate(plan, start=1):
        o = OBJETIVOS[p["objetivo"]]
        p.update(prioridad=i, z_max=round(p["z_max"], 2), nombre=o["nombre"], que_corregir=o["que_corregir"],
                 cue_verbal=o["cue_verbal"], error_evitar=o["error_evitar"],
                 ejercicios=[{**e, "evidencia": evidencia_ejercicio(e["catalogo_id"])} for e in o["ejercicios"]])
    return plan


def prescripcion_desde_plan(recomendaciones):
    """Prescripción principal del análisis: el objetivo de mayor prioridad del plan.

    Sin recomendaciones disponibles (baja confianza) o sin hallazgos corregibles no hay prescripción: se devuelve
    None y quien la muestra explica el motivo con recomendaciones.motivo_no_disponible o .mensaje."""
    rec = recomendaciones or {}
    plan = rec.get("plan_correccion") or []
    if not rec.get("disponible") or not plan:
        return None
    p = plan[0]
    por_id = {h["id"]: h for h in rec.get("hallazgos") or []}
    origen = [por_id[i] for i in p["hallazgos"] if i in por_id]
    detalle = "; ".join(f"{h['titulo'].replace(' fuera del rango de referencia', '').lower()} "
                        f"({h['valor']} {h.get('unidad') or ''}, z = {h['z']:+.1f})".replace(" ,", ",")
                        for h in origen)
    return {
        "sector": p["nombre"],
        "objetivo": p["objetivo"],
        "causa_biomecanica": (f"Hipótesis a verificar por el entrenador: {detalle}. {p['que_corregir']} "
                              "La medición 2D, el error del método y la edad del atleta pueden explicar parte de la "
                              "diferencia."),
        "cue_verbal": p["cue_verbal"],
        "error_evitar": p["error_evitar"],
        "ejercicios": [{"fase": e["fase"], "nombre": e["nombre"], "catalogo_id": e["catalogo_id"],
                        "protocolo": "Dosis según la banda de edad (catálogo de ejercicios).",
                        "foco": p["que_corregir"], "evidencia": e.get("evidencia")} for e in p["ejercicios"]],
        "evidencia": p.get("evidencia"),
        "criterio": CRITERIO,
    }
