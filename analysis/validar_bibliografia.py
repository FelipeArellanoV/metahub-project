"""
Validación bibliográfica contra Crossref (registro oficial de DOI).

Para cada referencia de cv-service/evidencia.py (BIBLIOGRAFIA):
  - con DOI: consulta https://api.crossref.org/works/<doi> y compara título, año, revista y primer autor con la cita;
  - sin DOI: busca la cita en Crossref y propone el DOI solo si título, año y primer autor coinciden (no se agrega
    a la base de forma automática: se informa para revisarlo).
Uso:  python analysis/validar_bibliografia.py [--json salida.json]
Solo envía a Crossref los datos públicos de cada cita (título, autores, revista); ningún dato de atletas.
"""
import difflib
import importlib.util
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
AGENTE = 'MetaHub-validacion-bibliografica/1.0'


def cargar_base():
    spec = importlib.util.spec_from_file_location('evidencia', RAIZ / 'apps' / 'cv-service' / 'evidencia.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def normal(t):
    t = unicodedata.normalize('NFKD', str(t or '')).encode('ascii', 'ignore').decode().lower()
    t = re.sub(r'<[^>]+>', ' ', t)          # etiquetas JATS en títulos de Crossref
    return re.sub(r'[^a-z0-9]+', ' ', t).strip()


def partes(cita):
    """Autores, título, revista y año de una cita estilo Vancouver de la base."""
    m = re.match(r'^(?P<autores>.+?)\.\s+(?P<titulo>.+?[.?!])\s+(?P<resto>.+)$', cita)
    autores, titulo, resto = (m.group('autores'), m.group('titulo'), m.group('resto')) if m else ('', cita, '')
    anio = re.search(r'(19|20)\d{2}', resto)
    primer = autores.split(',')[0].strip().split(' ')
    apellido = ' '.join(primer[:-1]) if len(primer) > 1 else primer[0]
    return {'primer_autor': apellido, 'titulo': titulo.rstrip('.'), 'anio': int(anio.group(0)) if anio else None,
            'revista': resto.split('.')[0]}


def pedir(url):
    req = urllib.request.Request(url, headers={'User-Agent': AGENTE})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def anio_de(w):
    for k in ('published-print', 'published-online', 'issued'):
        d = (w.get(k) or {}).get('date-parts')
        if d and d[0] and d[0][0]:
            return int(d[0][0])
    return None


def comparar(p, w):
    titulo_cr = (w.get('title') or [''])[0]
    sim = difflib.SequenceMatcher(None, normal(p['titulo']), normal(titulo_cr)).ratio()
    autores = w.get('author') or []
    primer_cr = autores[0].get('family', '') if autores else ''
    return {
        'titulo_crossref': titulo_cr,
        'similitud_titulo': round(sim, 3),
        'anio_crossref': anio_de(w),
        'anio_ok': p['anio'] is not None and anio_de(w) is not None and abs(anio_de(w) - p['anio']) <= 1,
        'primer_autor_crossref': primer_cr,
        'autor_ok': normal(primer_cr) != '' and (normal(primer_cr) in normal(p['primer_autor'])
                                                  or normal(p['primer_autor']) in normal(primer_cr)),
        'revista_crossref': (w.get('container-title') or [''])[0],
        'doi_crossref': w.get('DOI'),
    }


def validar(clave, ref):
    p = partes(ref['cita'])
    out = {'id': clave, 'cita': ref['cita'], 'doi_base': ref.get('doi')}
    try:
        if ref.get('doi'):
            w = pedir('https://api.crossref.org/works/' + urllib.parse.quote(ref['doi']))['message']
            out.update(comparar(p, w))
            out['estado'] = 'verificada' if out['similitud_titulo'] >= 0.85 and out['anio_ok'] and out['autor_ok'] else 'revisar'
        else:
            q = urllib.parse.urlencode({'query.bibliographic': ref['cita'], 'rows': 5})
            candidatos = pedir('https://api.crossref.org/works?' + q)['message']['items']
            mejores = sorted((comparar(p, w) for w in candidatos), key=lambda c: c['similitud_titulo'], reverse=True)
            m = mejores[0] if mejores else None
            if m and m['similitud_titulo'] >= 0.9 and m['anio_ok'] and m['autor_ok']:
                out.update(m); out['estado'] = 'doi_encontrado'
            else:
                out.update(m or {}); out['estado'] = 'sin_doi_confirmado'
    except Exception as e:  # red o registro no disponible: se informa, no se inventa
        out['estado'] = 'error'
        out['error'] = str(e)[:200]
    return out


def main():
    base = cargar_base()
    resultados = []
    for clave, ref in base.BIBLIOGRAFIA.items():
        r = validar(clave, ref)
        resultados.append(r)
        print(f"{r['estado']:<20} {clave:<26} sim={r.get('similitud_titulo')} año={r.get('anio_crossref')} "
              f"autor={r.get('primer_autor_crossref')} doi={r.get('doi_crossref') or r.get('doi_base')}")
        time.sleep(0.4)   # cortesía con la API pública
    if '--json' in sys.argv:
        destino = Path(sys.argv[sys.argv.index('--json') + 1])
        destino.write_text(json.dumps({'version_base': base.VERSION, 'fecha': time.strftime('%Y-%m-%d'),
                                       'resultados': resultados}, ensure_ascii=False, indent=1), encoding='utf-8')
    return 0 if all(r['estado'] in ('verificada', 'doi_encontrado') for r in resultados) else 1


if __name__ == '__main__':
    sys.exit(main())
