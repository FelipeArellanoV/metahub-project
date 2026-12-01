"""
Base de evidencia de las correcciones (ADR-033).

Cada objetivo de corrección (correcciones.OBJETIVOS) tiene una ficha que responde dos preguntas distintas,
cada una con su propio nivel de evidencia:

1. Relevancia: ¿la falla se asocia con el rendimiento o con el riesgo de lesión?
2. Corrección: ¿los ejercicios propuestos cambian esa variable o mejoran el sprint?

Reglas:
- Solo se citan trabajos verificados en su fuente (resumen o texto completo) el 2026-11-29. El 2026-12-01 las 20
  referencias se contrastaron con Crossref (analysis/validar_bibliografia.py): título, año y primer autor coinciden en
  todas, y se agregaron los DOI de las 6 que no lo tenían. Lo que no tiene estudio
  se declara "práctica de entrenadores" (nivel D); no se rellena con citas genéricas.
- Si la evidencia contradice la relevancia de una falla, la ficha lo dice ("en_contra") y la prioridad baja.
- Es la ÚNICA fuente que puede citar el asistente (ADR-033): el asistente no puede citar nada fuera de BIBLIOGRAFIA.
- La base debe validarla un panel de expertos (V de Aiken, analysis/validacion_expertos) antes de usarse fuera del
  estudio.
"""

VERSION = "2026-11-29"

# Escala propia, declarada en ADR-033 (inspirada en las jerarquías de evidencia habituales).
NIVELES = {
    "A": "Síntesis de estudios (metaanálisis o revisión sistemática) o ensayo controlado.",
    "B": "Estudio experimental u observacional con medición directa.",
    "C": "Revisión narrativa, consenso de expertos o modelo biomecánico (simulación).",
    "D": "Práctica de entrenadores o principio mecánico, sin estudio que lo pruebe.",
    "en_contra": "Hay estudios que no encuentran la asociación que la práctica supone.",
}

BIBLIOGRAFIA = {
    "miyashiro_2019": {
        "cita": "Miyashiro K, Nagahara R, Yamamoto K, Nishijima T. Kinematics of maximal speed sprinting with different "
                "running speed, leg length, and step characteristics. Front Sports Act Living. 2019;1:37.",
        "doi": "10.3389/fspor.2019.00037", "tipo": "observacional", "poblacion": "79 velocistas varones adultos",
    },
    "haugen_2018_frontside": {
        "cita": "Haugen T, Danielsen J, Alnes LO, McGhie D, Sandbakk Ø, Ettema G. On the importance of \"front-side "
                "mechanics\" in athletics sprinting. Int J Sports Physiol Perform. 2018;13(4):420-427.",
        "doi": "10.1123/ijspp.2016-0812", "tipo": "observacional", "poblacion": "velocistas competitivos",
    },
    "haugen_2018_asimetria": {
        "cita": "Haugen T, Danielsen J, McGhie D, Sandbakk Ø, Ettema G. Kinematic stride cycle asymmetry is not "
                "associated with sprint performance and injury prevalence in athletic sprinters. Scand J Med Sci "
                "Sports. 2018;28(3):1001-1008.",
        "doi": "10.1111/sms.12953", "tipo": "observacional", "poblacion": "22 velocistas competitivos, 3D a 250 Hz",
    },
    "haugen_2019_revision": {
        "cita": "Haugen T, Seiler S, Sandbakk Ø, Tønnessen E. The training and development of elite sprint "
                "performance: an integration of scientific and best practice literature. Sports Med Open. 2019;5:44.",
        "doi": "10.1186/s40798-019-0221-0", "tipo": "revision_narrativa", "poblacion": "velocistas de élite",
    },
    "hunter_2004": {
        "cita": "Hunter JP, Marshall RN, McNair PJ. Interaction of step length and step rate during sprint running. "
                "Med Sci Sports Exerc. 2004;36(2):261-271.",
        "doi": "10.1249/01.MSS.0000113664.15777.53", "tipo": "observacional", "poblacion": "36 atletas, a los 16 m",
    },
    "hunter_2005": {
        "cita": "Hunter JP, Marshall RN, McNair PJ. Relationships between ground reaction force impulse and kinematics "
                "of sprint-running acceleration. J Appl Biomech. 2005;21(1):31-43.",
        "doi": "10.1123/jab.21.1.31", "tipo": "observacional", "poblacion": "36 atletas, aceleración (16 m)",
    },
    "weyand_2000": {
        "cita": "Weyand PG, Sternlight DB, Bellizzi MJ, Wright S. Faster top running speeds are achieved with greater "
                "ground forces not more rapid leg movements. J Appl Physiol. 2000;89(5):1991-1999.",
        "doi": "10.1152/jappl.2000.89.5.1991", "tipo": "observacional", "poblacion": "33 corredores en cinta",
    },
    "clark_2020": {
        "cita": "Clark KP, Meng CR, Stearne DJ. 'Whip from the hip': thigh angular motion, ground contact mechanics, "
                "and running speed. Biol Open. 2020;9(10):bio053546.",
        "doi": "10.1242/bio.053546", "tipo": "observacional", "poblacion": "40 sujetos, 3,1 a 10,0 m/s",
    },
    "chumanov_2011": {
        "cita": "Chumanov ES, Heiderscheit BC, Thelen DG. Hamstring musculotendon dynamics during stance and swing "
                "phases of high-speed running. Med Sci Sports Exerc. 2011;43(3):525-532.",
        "doi": "10.1249/MSS.0b013e3181f23fe8", "tipo": "simulacion", "poblacion": "12 sujetos, 80-100 % de la velocidad máxima",
    },
    "van_der_horst_2015": {
        "cita": "van der Horst N, Smits DW, Petersen J, Goedhart EA, Backx FJ. The preventive effect of the Nordic "
                "hamstring exercise on hamstring injuries in amateur soccer players: a randomized controlled trial. "
                "Am J Sports Med. 2015.",
        "doi": "10.1177/0363546515574057", "tipo": "ensayo_controlado", "poblacion": "579 futbolistas aficionados varones adultos",
    },
    "saez_de_villarreal_2012": {
        "cita": "Sáez de Villarreal E, Requena B, Cronin JB. The effects of plyometric training on sprint performance: "
                "a meta-analysis. J Strength Cond Res. 2012;26(2):575-584.",
        "doi": "10.1519/JSC.0b013e318220fd03", "tipo": "metaanalisis", "poblacion": "26 estudios",
    },
    "seitz_2014": {
        "cita": "Seitz LB, Reyes A, Tran TT, Saez de Villarreal E, Haff GG. Increases in lower-body strength transfer "
                "positively to sprint performance: a systematic review with meta-analysis. Sports Med. "
                "2014;44(12):1693-1702.",
        "doi": "10.1007/s40279-014-0227-1", "tipo": "metaanalisis", "poblacion": "15 estudios, 510 sujetos",
    },
    "petrakos_2016": {
        "cita": "Petrakos G, Morin JB, Egan B. Resisted sled sprint training to improve sprint performance: a systematic "
                "review. Sports Med. 2016;46(3):381-400.",
        "doi": "10.1007/s40279-015-0422-8", "tipo": "revision_sistematica", "poblacion": "estudios longitudinales",
    },
    "rumpf_2012": {
        "cita": "Rumpf MC, Cronin JB, Pinder SD, Oliver J, Hughes M. Effect of different training methods on running "
                "sprint times in male youth. Pediatr Exerc Sci. 2012;24(2):170-186.",
        "doi": "10.1123/pes.24.2.170", "tipo": "metaanalisis", "poblacion": "varones de 8 a 18 años, 15 estudios",
    },
    "lloyd_2012": {
        "cita": "Lloyd RS, Oliver JL, Hughes MG, Williams CA. The effects of 4-weeks of plyometric training on reactive "
                "strength index and leg stiffness in male youths. J Strength Cond Res. 2012;26(10):2812-2819.",
        "doi": "10.1519/JSC.0b013e318242d2ec", "tipo": "experimental_controlado", "poblacion": "129 niños de 9, 12 y 15 años",
    },
    "lloyd_2014_consenso": {
        "cita": "Lloyd RS, Faigenbaum AD, Stone MH, et al. Position statement on youth resistance training: the 2014 "
                "International Consensus. Br J Sports Med. 2014;48(7):498-505.",
        "doi": "10.1136/bjsports-2013-092952", "tipo": "consenso", "poblacion": "niños y adolescentes",
    },
    "meyers_2017": {
        "cita": "Meyers RW, Oliver JL, Hughes MG, Lloyd RS, Cronin JB. Influence of age, maturity, and body size on the "
                "spatiotemporal determinants of maximal sprint speed in boys. J Strength Cond Res. 2017;31(4):1009-1016.",
        "doi": "10.1519/JSC.0000000000001310", "tipo": "observacional", "poblacion": "375 niños, 13,0 años de media",
    },
    "chatzilazaridis_2024": {
        "cita": "Chatzilazaridis I, Panoutsakopoulos V, Bassa E, Kotzamanidou MC, Papaiakovou GI. Effects of age and sex "
                "on the kinematics of the sprinting technique in the maximum velocity phase. Appl Sci. 2024;14(14):6057.",
        "doi": "10.3390/app14146057", "tipo": "observacional",
        "poblacion": "42 velocistas: prepúberes y adultos de ambos sexos (verificado solo el resumen)",
    },
    "benz_2016": {
        "cita": "Benz A, Winkelman N, Porter J, Nimphius S. Coaching instructions and cues for enhancing sprint "
                "performance. Strength Cond J. 2016;38(1):1-11.",
        "doi": "10.1519/SSC.0000000000000185", "tipo": "revision_narrativa", "poblacion": "",
    },
    "li_2022": {
        "cita": "Li D, Zhang L, Yue X, Memmert D, Zhang Y. Effect of attentional focus on sprint performance: a "
                "meta-analysis. Int J Environ Res Public Health. 2022;19(10):6254.",
        "doi": "10.3390/ijerph19106254", "tipo": "metaanalisis", "poblacion": "6 estudios, 166 participantes",
    },
}

# Respaldo de los ejercicios de técnica en general: sin estudios de transferencia (Haugen et al., 2019).
_DRILL_TECNICO = {
    "nivel": "D", "referencias": ["haugen_2019_revision"],
    "texto": "Ejercicio técnico de uso extendido. La revisión de Haugen et al. (2019) califica el entrenamiento técnico "
             "como de 'acuerdo pobre': muy pocos estudios muestran cómo lograr la mecánica óptima. Debe parecerse a la "
             "acción del sprint para transferir.",
}
_PLIOMETRIA = {
    "nivel": "A", "referencias": ["saez_de_villarreal_2012", "rumpf_2012"],
    "texto": "La pliometría mejora el sprint (metaanálisis de Sáez de Villarreal et al., 2012) y en jóvenes es el método "
             "con mayor efecto antes y alrededor del estirón (Rumpf et al., 2012). La evidencia es sobre el tiempo de "
             "sprint, no sobre el ángulo medido.",
}

EVIDENCIA_EJERCICIO = {
    "D-01": _DRILL_TECNICO,
    "D-05": _DRILL_TECNICO,
    "D-06": _DRILL_TECNICO,
    "D-08": _DRILL_TECNICO,
    "D-11": _DRILL_TECNICO,
    "D-04": _PLIOMETRIA,
    "D-07": {"nivel": "B", "referencias": ["lloyd_2012", "saez_de_villarreal_2012"],
             "texto": "Cuatro semanas de pliometría aumentaron la rigidez de la pierna en niños de 12 y 15 años, no en los "
                      "de 9 (Lloyd et al., 2012). Haugen et al. (2019) advierten que el trabajo de contactos muy breves "
                      "exige al tendón de Aquiles: progresar con cuidado."},
    "D-10": {"nivel": "C", "referencias": ["seitz_2014", "hunter_2005"],
             "texto": "La fuerza del tren inferior se asocia con mejoras del sprint (metaanálisis de Seitz et al., 2014; "
                      "su correlación principal fue cuestionada por motivos estadísticos). El empuje en pared es un "
                      "ejercicio técnico de aceleración sin estudio propio."},
    "D-12": {"nivel": "A", "referencias": ["van_der_horst_2015", "chumanov_2011"],
             "texto": "El nórdico de isquiosurales redujo las lesiones de isquiosurales en un ensayo aleatorizado con "
                      "futbolistas adultos (van der Horst et al., 2015). Es prevención: no corrige la técnica."},
}

# Fichas por objetivo de corrección (mismas claves que correcciones.OBJETIVOS).
FICHAS = {
    "overstriding": {
        "relevancia": {
            "nivel": "B", "referencias": ["hunter_2005", "chumanov_2011"],
            "texto": "En la aceleración, un contacto más cerca de la cadera y más activo se asoció con menos frenado "
                     "(Hunter et al., 2005; medido a los 16 m, no en máxima velocidad). El final del balanceo, cuando "
                     "la pierna se estira por delante, es la fase de mayor exigencia de los isquiosurales en la "
                     "simulación de Chumanov et al. (2011).",
        },
        "correccion": {
            "nivel": "D", "referencias": ["haugen_2019_revision"],
            "texto": "No hay estudios que muestren que los ejercicios técnicos reduzcan la distancia del apoyo. Se "
                     "proponen como práctica de entrenadores; el nórdico se suma como prevención, no como corrección.",
        },
    },
    "front_side": {
        "relevancia": {
            "nivel": "en_contra", "referencias": ["haugen_2018_frontside", "weyand_2000", "clark_2020"],
            "texto": "En velocistas, la 'mecánica de adelante' no se asoció con el rendimiento en máxima velocidad; sí "
                     "el tiempo de contacto, la frecuencia y la velocidad horizontal del tobillo (Haugen et al., 2018). "
                     "La velocidad máxima depende más de la fuerza contra el suelo que de mover las piernas más rápido "
                     "(Weyand et al., 2000), aunque la velocidad angular del muslo crece con la velocidad de carrera "
                     "(Clark et al., 2020).",
        },
        "correccion": {
            "nivel": "D", "referencias": ["haugen_2019_revision"],
            "texto": "Ejercicios técnicos sin estudios de transferencia. Prioridad baja frente a fallas con mejor "
                     "respaldo.",
        },
    },
    "knee_flexion": {
        "relevancia": {
            "nivel": "D", "referencias": ["miyashiro_2019"],
            "texto": "Principio mecánico: con la rodilla más cerrada, la pierna avanza con menos inercia. No se "
                     "encontró un estudio que asocie la rodilla mínima del recobro con el rendimiento; el valor de "
                     "referencia sale de Miyashiro et al. (2019).",
        },
        "correccion": {
            "nivel": "D", "referencias": ["haugen_2019_revision"],
            "texto": "Ejercicios técnicos sin estudios de transferencia.",
        },
    },
    "backside": {
        "relevancia": {
            "nivel": "en_contra", "referencias": ["haugen_2018_frontside", "chumanov_2011"],
            "texto": "Las variables de la pierna de atrás no estuvieron entre las más asociadas con la máxima velocidad "
                     "(Haugen et al., 2018); el tiempo de contacto y la frecuencia sí. La exigencia de los isquiosurales "
                     "es mayor en el balanceo a alta velocidad (Chumanov et al., 2011).",
        },
        "correccion": {
            "nivel": "D", "referencias": ["haugen_2019_revision"],
            "texto": "Ejercicios técnicos sin estudios de transferencia; el nórdico se suma como prevención.",
        },
    },
    "propulsion": {
        "relevancia": {
            "nivel": "B", "referencias": ["hunter_2005", "weyand_2000"],
            "texto": "El impulso propulsivo explicó el 57 % de la variación de la velocidad en la aceleración (Hunter "
                     "et al., 2005), y los más rápidos aplican más fuerza contra el suelo (Weyand et al., 2000). El "
                     "ángulo de despegue es un indicador indirecto de ese empuje.",
        },
        "correccion": {
            "nivel": "A", "referencias": ["saez_de_villarreal_2012", "seitz_2014", "rumpf_2012", "petrakos_2016"],
            "texto": "La pliometría y la fuerza mejoran el tiempo de sprint (metaanálisis). El arrastre de trineo no ha "
                     "demostrado ser mejor que el sprint libre (Petrakos et al., 2016). La evidencia es sobre el "
                     "rendimiento, no sobre el ángulo de despegue.",
        },
    },
    "stiffness": {
        "relevancia": {
            "nivel": "B", "referencias": ["haugen_2018_frontside", "haugen_2019_revision"],
            "texto": "El tiempo de contacto está entre las variables más asociadas con la máxima velocidad (Haugen et "
                     "al., 2018), y los velocistas de mayor nivel corren con más rigidez de pierna (Haugen et al., 2019).",
        },
        "correccion": {
            "nivel": "B", "referencias": ["lloyd_2012", "saez_de_villarreal_2012"],
            "texto": "La pliometría aumenta la rigidez de la pierna en jóvenes de 12 y 15 años (Lloyd et al., 2012) y "
                     "mejora el sprint (metaanálisis). Requiere medir tiempos de apoyo a 240 cuadros/s o más.",
        },
    },
    "cadence": {
        "relevancia": {
            "nivel": "B", "referencias": ["hunter_2004", "meyers_2017", "weyand_2000"],
            "texto": "Largo y frecuencia de paso se compensan entre sí (Hunter et al., 2004). Antes del estirón, la "
                     "velocidad de los niños depende sobre todo de la frecuencia; después, del largo de paso (Meyers et "
                     "al., 2017). Subir la frecuencia acortando el paso no aumenta la velocidad.",
        },
        "correccion": {
            "nivel": "D", "referencias": ["haugen_2019_revision"],
            "texto": "Ejercicios de frecuencia sin estudios de transferencia.",
        },
    },
}

# Diferencias entre piernas: no se prescribe (Haugen et al., 2018).
ASIMETRIA = {
    "nivel": "en_contra", "referencias": ["haugen_2018_asimetria"],
    "texto": "En velocistas, la asimetría cinemática entre piernas no se asoció con el rendimiento ni con lesiones "
             "(Haugen et al., 2018). Se informa para observarla, sin ejercicios: con una cámara 2D, además, la pierna "
             "lejana se ve peor.",
}

# Consideraciones para escolares (se agregan a cada ficha cuando la edad es menor de 18).
ESCOLARES = {
    "nivel": "A", "referencias": ["lloyd_2014_consenso", "rumpf_2012", "meyers_2017", "chatzilazaridis_2024"],
    "texto": "La referencia es de velocistas adultos: los niños prepúberes difieren sobre todo en el tobillo y en la "
             "rodilla de la pierna libre (Chatzilazaridis et al., 2024), así que una diferencia no siempre es una "
             "falla. El entrenamiento de fuerza supervisado es seguro y recomendado en jóvenes (consenso de Lloyd et "
             "al., 2014), y la pliometría es lo que más mejora el sprint antes del estirón (Rumpf et al., 2012).",
}

INDICACIONES = {
    "nivel": "A", "referencias": ["li_2022", "benz_2016"],
    "texto": "Las indicaciones con foco externo (en el suelo o en el entorno, no en el propio cuerpo) mejoran algo el "
             "sprint (metaanálisis de Li et al., 2022; g = 0,28).",
}


def _con_citas(bloque):
    return {**bloque, "citas": [{"id": r, **BIBLIOGRAFIA[r]} for r in bloque["referencias"]]}


def evidencia_de(objetivo, edad=None):
    """Ficha de evidencia de un objetivo de corrección, con las citas completas. None si no existe."""
    ficha = FICHAS.get(objetivo)
    if ficha is None:
        return None
    out = {
        "version": VERSION,
        "relevancia": _con_citas(ficha["relevancia"]),
        "correccion": _con_citas(ficha["correccion"]),
        "indicaciones": _con_citas(INDICACIONES),
        "prioridad_baja": ficha["relevancia"]["nivel"] == "en_contra",
    }
    if isinstance(edad, int) and edad < 18:
        out["escolares"] = _con_citas(ESCOLARES)
    return out


def evidencia_ejercicio(catalogo_id):
    e = EVIDENCIA_EJERCICIO.get(catalogo_id)
    return _con_citas(e) if e else None
