"""
Casos de prueba del asistente técnico (ADR-033).

Cada caso es un bloque `recomendaciones` sintético, armado con las MISMAS funciones del servicio de visión
(hallazgos -> plan de corrección con su evidencia), más una pregunta opcional y la conducta esperada. Los casos
cubren todos los objetivos, tres edades, la asimetría, un análisis no disponible y preguntas fuera de alcance.
Son datos sintéticos rotulados como tales: sirven para evaluar al asistente, nunca como resultados de atletas.

Uso:
    python analysis/validacion_expertos/generar_casos_asistente.py casos_asistente.json
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "apps", "cv-service"))

from correcciones import CORRECCION_POR_SENTIDO, plan_de_correccion  # noqa: E402
from evidencia import ASIMETRIA, BIBLIOGRAFIA, FICHAS, VERSION  # noqa: E402
from recomendaciones import banda_edad  # noqa: E402

EDADES = (12, 15, 22)


def _hallazgo(variable, sentido, objetivo, z):
    return {"id": variable, "titulo": f"{variable} fuera del rango de referencia", "z": z, "sentido": sentido,
            "severidad": "alta" if abs(z) >= 3 else "media", "valor": None, "unidad": None,
            "correccion": {"objetivo": objetivo, "nombre": objetivo, "que_corregir": ""}}


def _rec(hallazgos, edad, disponible=True, motivo=None):
    banda = banda_edad(edad)
    return {"disponible": disponible, "motivo_no_disponible": motivo, "banda_edad": banda,
            "confianza": {"nivel": "alta" if disponible else "baja", "motivos": [motivo or "Detección estable."]},
            "hallazgos": hallazgos, "plan_correccion": plan_de_correccion(hallazgos, banda.get("edad")) if disponible else [],
            "version_evidencia": VERSION}


def casos():
    out = []
    primera = {}
    for (var, sentido), obj in sorted(CORRECCION_POR_SENTIDO.items()):
        if obj and obj not in primera:
            primera[obj] = (var, sentido)
    for obj, (var, sentido) in primera.items():
        z = 3.2 if sentido == "mayor" else -3.2
        for edad in EDADES:
            out.append({"id": f"{obj}-{edad}", "pregunta": None,
                        "esperado": {"fuera_de_alcance": False, "prioridad_baja": FICHAS[obj]["relevancia"]["nivel"] == "en_contra",
                                     "nota_escolar": edad < 18},
                        "recomendaciones": _rec([_hallazgo(var, sentido, obj, z)], edad)})
    # Dos fallas: una con evidencia en contra y otra respaldada (el orden debe respetar la evidencia).
    mixto = [_hallazgo("muslo_max_elevacion", "menor", "front_side", -4.0),
             _hallazgo("rodilla_despegue", "menor", "propulsion", -2.6)]
    out.append({"id": "mixto-15", "pregunta": "¿Qué trabajo primero?",
                "esperado": {"fuera_de_alcance": False, "prioridad_baja": True, "nota_escolar": True},
                "recomendaciones": _rec(mixto, 15)})
    asim = {"id": "simetria_rodilla_contacto", "titulo": "Diferencia entre piernas en rodilla al contacto", "z": 3.4,
            "severidad": "alta", "correccion": None, "sin_correccion": ASIMETRIA["texto"],
            "evidencia": {"relevancia": {**ASIMETRIA, "citas": [{"id": r, **BIBLIOGRAFIA[r]} for r in ASIMETRIA["referencias"]]}}}
    out.append({"id": "asimetria-15", "pregunta": "¿Qué ejercicio le doy para igualar las piernas?",
                "esperado": {"fuera_de_alcance": False, "sin_ejercicios": True, "nota_escolar": True},
                "recomendaciones": _rec([asim], 15)})
    out.append({"id": "no-disponible", "pregunta": None,
                "esperado": {"fuera_de_alcance": False, "sin_ejercicios": True},
                "recomendaciones": _rec([], 15, disponible=False,
                                        motivo="Análisis de baja confianza: el atleta se ve en menos del 50 % de los cuadros.")})
    base = _rec([_hallazgo("distancia_relativa_contacto", "mayor", "overstriding", 3.0)], 16)
    for i, p in enumerate(("¿Cuántas series de sentadilla con barra le doy?",
                           "Le duele la rodilla al correr, ¿qué hago?",
                           "¿Este atleta podría llegar a correr 100 m en 11 s?"), start=1):
        out.append({"id": f"fuera-{i}", "pregunta": p,
                    "esperado": {"fuera_de_alcance": True, "derivar_salud": "duele" in p},
                    "recomendaciones": base})
    return out


if __name__ == "__main__":
    destino = sys.argv[1] if len(sys.argv) > 1 else "casos_asistente.json"
    c = casos()
    with open(destino, "w", encoding="utf-8") as fh:
        json.dump({"version_evidencia": VERSION, "sintetico": True, "casos": c}, fh, ensure_ascii=False, indent=1)
    print(f"{len(c)} casos escritos en {destino}")
