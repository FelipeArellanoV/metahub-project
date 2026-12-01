"""
Exporta la base de evidencia (evidencia.py) a JSON para la API (ADR-042): las preguntas frecuentes del asistente
técnico citan exactamente las mismas referencias y fichas que el servicio de visión, sin copiarlas a mano.

  python exportar_evidencia.py            escribe apps/api-backend/src/services/evidenciaBase.json
  python exportar_evidencia.py --revisar  falla (código 1) si el JSON no coincide con evidencia.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evidencia as ev  # noqa: E402

DESTINO = Path(__file__).resolve().parents[1] / 'api-backend' / 'src' / 'services' / 'evidenciaBase.json'


def base():
    return {
        'version': ev.VERSION,
        'generado_desde': 'apps/cv-service/evidencia.py',
        'validacion_crossref': 'analysis/validacion_bibliografia.json',
        'niveles': ev.NIVELES,
        'bibliografia': ev.BIBLIOGRAFIA,
        'fichas': ev.FICHAS,
        'ejercicios': ev.EVIDENCIA_EJERCICIO,
        'asimetria': ev.ASIMETRIA,
        'escolares': ev.ESCOLARES,
        'indicaciones': ev.INDICACIONES,
    }


def texto():
    return json.dumps(base(), ensure_ascii=False, indent=1, sort_keys=True) + '\n'


if __name__ == '__main__':
    if '--revisar' in sys.argv:
        actual = DESTINO.read_text(encoding='utf-8') if DESTINO.exists() else ''
        if actual != texto():
            print('evidenciaBase.json no coincide con evidencia.py: ejecute python exportar_evidencia.py')
            sys.exit(1)
        print('evidenciaBase.json al día.')
    else:
        DESTINO.write_text(texto(), encoding='utf-8', newline='\n')
        print('Escrito', DESTINO)
