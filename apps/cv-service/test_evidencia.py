"""Base de evidencia de las correcciones (ADR-033)."""
import unittest

from correcciones import OBJETIVOS, CORRECCION_POR_SENTIDO, plan_de_correccion
from evidencia import (BIBLIOGRAFIA, EVIDENCIA_EJERCICIO, FICHAS, NIVELES, ASIMETRIA, ESCOLARES,
                       INDICACIONES, evidencia_de)
from recomendaciones import hallazgos_por_referencia


def _bloques():
    for obj, f in FICHAS.items():
        yield f"{obj}.relevancia", f["relevancia"]
        yield f"{obj}.correccion", f["correccion"]
    for eid, e in EVIDENCIA_EJERCICIO.items():
        yield eid, e
    yield "asimetria", ASIMETRIA
    yield "escolares", ESCOLARES
    yield "indicaciones", INDICACIONES


class TestBaseDeEvidencia(unittest.TestCase):
    def test_cada_objetivo_prescribible_tiene_ficha(self):
        prescribibles = {v for v in CORRECCION_POR_SENTIDO.values() if v}
        self.assertEqual(prescribibles - set(FICHAS), set())

    def test_cada_ejercicio_del_plan_tiene_respaldo(self):
        for obj in FICHAS:
            for e in OBJETIVOS[obj]["ejercicios"]:
                self.assertIn(e["catalogo_id"], EVIDENCIA_EJERCICIO, f"{obj}: {e['catalogo_id']}")

    def test_toda_referencia_existe_y_todo_nivel_es_valido(self):
        for nombre, b in _bloques():
            self.assertIn(b["nivel"], NIVELES, nombre)
            self.assertTrue(b["referencias"], nombre)
            for r in b["referencias"]:
                self.assertIn(r, BIBLIOGRAFIA, f"{nombre}: {r}")
            self.assertTrue(b["texto"].strip(), nombre)

    def test_bibliografia_completa(self):
        for k, ref in BIBLIOGRAFIA.items():
            self.assertTrue(ref["cita"].strip(), k)
            self.assertIn("doi", ref, k)   # None si no se verificó: nunca un DOI inventado
            self.assertIn("tipo", ref, k)

    def test_escolares_solo_bajo_18(self):
        self.assertIn("escolares", evidencia_de("propulsion", 14))
        self.assertNotIn("escolares", evidencia_de("propulsion", 22))
        self.assertNotIn("escolares", evidencia_de("propulsion", None))

    def test_relevancia_en_contra_va_al_final_del_plan(self):
        hallazgos = [
            {"id": "muslo_max_elevacion", "z": -4.0, "severidad": "alta",
             "correccion": {"objetivo": "front_side"}},
            {"id": "rodilla_despegue", "z": -2.5, "severidad": "media",
             "correccion": {"objetivo": "propulsion"}},
        ]
        plan = plan_de_correccion(hallazgos)
        self.assertEqual([p["objetivo"] for p in plan], ["propulsion", "front_side"])
        self.assertTrue(plan[1]["evidencia"]["prioridad_baja"])
        self.assertTrue(all(e["evidencia"] for p in plan for e in p["ejercicios"]))

    def test_asimetria_se_informa_sin_ejercicios(self):
        comparacion = {"rodilla_contacto": {
            "etiqueta": "Rodilla al contacto", "estado": "dentro_de_referencia", "unidad": "°",
            "referencia": {"media": 152.3, "de": 5.6}, "error_metodo": 3.0,
            "bilateral": {"z": 3.5, "diferencia": 19.6, "pierna_a": 160.0, "pierna_b": 140.4}}}
        h = hallazgos_por_referencia(comparacion)
        self.assertEqual(len(h), 1)
        self.assertIsNone(h[0]["correccion"])
        self.assertIn("Haugen", h[0]["sin_correccion"])
        self.assertEqual(plan_de_correccion(h), [])



class TestMensajeSinComparacion(unittest.TestCase):
    """Un video en que nada se pudo comparar no debe leerse como "sin fallas" (prueba real del 2026-11-29)."""

    def _rec(self, comparacion):
        from recomendaciones import generar_recomendaciones
        return generar_recomendaciones({"comparacion_referencia": comparacion}, {"articulaciones_evaluadas": 4},
                                       {"valid_rate_pct": 95, "valid_frames": 300}, 15)

    def test_nada_comparable_lo_dice(self):
        motivo = "Ritmo de 2.97 pasos/s, propio de un trote."
        r = self._rec({"rodilla_contacto": {"etiqueta": "Rodilla", "estado": "no_comparable", "motivo": motivo},
                       "muslo_despegue": {"etiqueta": "Muslo", "estado": "no_comparable", "motivo": motivo}})
        self.assertTrue(r["sin_comparacion"])
        self.assertIn("No se pudo comparar ninguna variable", r["mensaje"])
        self.assertIn("trote", r["mensaje"])
        self.assertNotIn("Mantener", r["mensaje"])

    def test_comparadas_sin_fallas_dice_cuantas(self):
        r = self._rec({"rodilla_contacto": {"etiqueta": "Rodilla", "estado": "dentro_de_referencia"},
                       "muslo_despegue": {"etiqueta": "Muslo", "estado": "no_comparable", "motivo": "x"}})
        self.assertNotIn("sin_comparacion", r)
        self.assertIn("La única variable comparada no se alejó", r["mensaje"])


if __name__ == "__main__":
    unittest.main()


def test_base_exportada_para_la_api_al_dia():
    """Las preguntas frecuentes de la API citan la misma base (ADR-042): el JSON exportado debe coincidir."""
    import exportar_evidencia as ex
    if not ex.DESTINO.exists():
        import pytest
        pytest.skip('Sin la carpeta de la API en este entorno.')
    assert ex.DESTINO.read_text(encoding='utf-8') == ex.texto(), 'Ejecute: python exportar_evidencia.py'


def test_toda_referencia_tiene_doi_verificado():
    """El 2026-12-01 las 20 referencias se contrastaron con Crossref y todas tienen DOI."""
    import re
    import evidencia as ev
    for clave, ref in ev.BIBLIOGRAFIA.items():
        assert ref.get('doi') and re.match(r'^10\.\d{4,9}/\S+$', ref['doi']), clave
