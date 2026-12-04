"""Prueba de integración del servicio de visión (T-02, T-03, T-05).

Ejecuta el endpoint real /api/cv/process-video con el video de muestra del repositorio
(MediaPipe PoseLandmarker real) y verifica contrato, cobertura y rangos físicos.
Uso: python test_integration.py
"""
import hashlib
import os
import sys
import traceback
from fastapi.testclient import TestClient
import main

os.environ['ALLOW_SAMPLE_VIDEO'] = 'true'   # solo para estas pruebas (ADR-018)
# ADR-049: el clip de muestra es una atleta con los pies FUERA del cuadro. El modelo "full" (el de la app) descarta
# bien esos tobillos (visibilidad 0,25-0,50) y el clip queda sin ángulos de rodilla; el "lite" los ubicaba en el borde
# con visibilidad 0,74. Estas pruebas verifican el contrato y la tubería, no el modelo, así que fijan el "lite".
main.MODEL_PATH = os.path.join(os.path.dirname(main.__file__), "models", "pose_landmarker_lite.task")
main.detector = None
client = TestClient(main.app)


def _sample_bytes():
    with open(main.SAMPLE_VIDEO_PATH, 'rb') as f:
        return f.read()


def test_health():
    assert client.get('/health').status_code == 200


def test_process_sample_full_scan():
    r = client.post('/api/cv/process-video', data={'use_sample': 'true', 'scan_full_video': 'true'})
    assert r.status_code == 200, r.text
    j = r.json()
    info = j['video_info']
    assert info['analyzed_frames'] > 0
    assert info['detection_rate_pct'] >= 80, info
    m = j['summary_metrics']
    assert 0 < m['peak_knee_extension'] <= 180
    # La simetría por rótulos izquierda/derecha se marca como no válida (ADR-023): no se informa como dato.
    assert m['avg_symmetry_score'] is None and m['symmetry_valid'] is False
    assert 0 <= m['symmetry_rom_rotulos_crudo'] <= 100
    # IPT v2 (ADR-023): el clip de muestra (3 s, 30 cuadros/s) no tiene zancadas comparables; sin
    # variables comparables no hay IPT y se informa el motivo, nunca un puntaje inventado.
    _ipt = j['ipt_evaluation']['ipt_score']
    assert (_ipt is None and j['ipt_evaluation']['motivo']) or 0 <= _ipt <= 100
    assert 'comparacion' in j['cinematica_eventos']
    ipt = j['ipt_evaluation']
    assert ipt['estado_validacion'] == 'experimental_no_validado' and ipt['advertencia']
    assert 'rodilla_p95' in ipt['inputs_robustos']
    assert ipt['inputs_robustos']['rodilla_p95'] <= m['peak_knee_extension']
    assert m['symmetry_method'] == 'rom_por_pierna_en_sesion'
    az = j['analisis_zancadas']
    assert az['metodo'] == 'maximo_local_tobillo_vertical' and 'conteo_zancadas' in az


def test_rejects_out_of_range_params():
    r = client.post('/api/cv/process-video', data={'use_sample': 'true', 'sample_stride': '0'})
    assert r.status_code == 422
    r = client.post('/api/cv/process-video', data={'use_sample': 'true', 'max_samples': '10'})
    assert r.status_code == 422


class _P:
    def __init__(self, x, y, v=0.9, p=0.9):
        self.x, self.y, self.visibility, self.presence = x, y, v, p


def test_filter_omits_low_confidence_and_out_of_frame_points():
    lm = [_P(0.5, 0.5) for _ in range(33)]
    lm[25] = _P(0.5, 0.5, v=0.2)          # rodilla izquierda: baja visibilidad
    lm[28] = _P(1.3, 0.5)                 # tobillo derecho: fuera del encuadre
    kp = main.reliable_keypoints(lm)
    assert 'left_knee' not in kp and 'right_ankle' not in kp
    assert 'left_hip' in kp and 'right_knee' in kp
    m = main.compute_biomechanical_metrics(kp)
    assert 'left_knee_angle' not in m and 'right_knee_angle' not in m


def test_filter_drops_physiologically_impossible_knee():
    kp = {'left_hip': [0.5, 0.3], 'left_knee': [0.5, 0.5], 'left_ankle': [0.5, 0.31]}  # tobillo sobre el muslo: ~0 grados
    assert main.drop_implausible_knees(kp) == 1
    assert 'left_knee' not in kp
    ok = {'right_hip': [0.5, 0.3], 'right_knee': [0.5, 0.5], 'right_ankle': [0.5, 0.7]}  # pierna extendida: 180 grados
    assert main.drop_implausible_knees(ok) == 0


def test_sample_summary_has_no_nonphysical_values():
    j = client.post('/api/cv/process-video', data={'use_sample': 'true', 'scan_full_video': 'true'}).json()
    assert j['video_info']['valid_frames'] > 0
    assert j['summary_metrics']['min_knee_flexion'] >= main.MIN_PLAUSIBLE_KNEE_DEG
    assert j['video_info']['low_confidence'] is False


def test_video_de_muestra_deshabilitado_por_defecto():
    previo = os.environ.pop('ALLOW_SAMPLE_VIDEO', None)
    try:
        assert client.post('/api/cv/process-video', data={'use_sample': 'true'}).status_code == 403
        assert client.post('/api/cv/process-video').status_code == 422       # sin archivo y sin muestra
    finally:
        if previo is not None:
            os.environ['ALLOW_SAMPLE_VIDEO'] = previo
        os.environ['ALLOW_SAMPLE_VIDEO'] = 'true'


def test_video_subido_queda_trazado_y_genera_recomendaciones():
    os.environ.pop('ALLOW_SAMPLE_VIDEO', None)                                # operación real: sin muestra
    try:
        datos = _sample_bytes()
        r = client.post('/api/cv/process-video', files={'file': ('mi_video.mp4', datos, 'video/mp4')},
                        data={'scan_full_video': 'true', 'athlete_age': '15'})
        assert r.status_code == 200, r.text
        j = r.json()
        assert j['video_info']['filename'] == 'mi_video.mp4'
        assert j['video_info']['sha256'] == hashlib.sha256(datos).hexdigest()
        assert j['video_info']['size_bytes'] == len(datos)
        assert j['video_info']['source'] == 'video_subido'
        cvq = j['video_info']['calidad_video']
        assert cvq['nivel'] in ('adecuada', 'limitada', 'insuficiente') and cvq['chequeos']
        assert 'calidad_datos' in j['video_info']
        rec = j['recomendaciones']
        assert rec['banda_edad']['etiqueta'] == 'Sub-16' and rec['estado_validacion'] == 'experimental_no_validado'
        assert rec['confianza']['nivel'] in ('alta', 'media', 'baja')
        # sin edad: no se dosifica por edad
        j2 = client.post('/api/cv/process-video', files={'file': ('otro.mp4', datos, 'video/mp4')}).json()
        assert j2['recomendaciones']['banda_edad']['etiqueta'] is None
    finally:
        os.environ['ALLOW_SAMPLE_VIDEO'] = 'true'


def test_angle_is_independent_of_image_aspect_ratio():
    # En píxeles: BA = (0,-300) y BC = (300,300) => 135 grados exactos, sea cual sea la resolución.
    for w, h in ((1920, 1080), (1080, 1920), (1000, 1000)):
        # misma geometría en píxeles; solo cambia cómo se normaliza
        kp = {'left_hip': [960, 300], 'left_knee': [960, 600], 'left_ankle': [1260, 900]}
        norm = {k: [v[0] / w, v[1] / h] for k, v in kp.items()}
        px = main.to_pixel_space(norm, w, h)
        assert abs(main.compute_biomechanical_metrics(px)['left_knee_angle'] - 135.0) < 0.01


def test_normalized_coordinates_without_correction_are_distorted():
    # Documenta el defecto corregido: calcular sobre coordenadas normalizadas 16:9 NO da 135 grados.
    w, h = 1920, 1080
    kp = {'left_hip': [960 / w, 300 / h], 'left_knee': [960 / w, 600 / h], 'left_ankle': [1260 / w, 900 / h]}
    assert abs(main.calculate_angle(kp['left_hip'], kp['left_knee'], kp['left_ankle']) - 135.0) > 5


def test_metrics_endpoint_corrects_with_image_size():
    w, h = 1920, 1080
    body = {'left_hip': [960 / w, 300 / h], 'left_knee': [960 / w, 600 / h], 'left_ankle': [1260 / w, 900 / h],
            'right_hip': [960 / w, 300 / h], 'right_knee': [960 / w, 600 / h], 'right_ankle': [960 / w, 900 / h],
            'image_width': w, 'image_height': h}
    r = client.post('/api/cv/metrics', json=body)
    assert r.status_code == 200
    m = r.json()['metrics']
    assert abs(m['left_knee_angle'] - 135.0) < 0.01 and abs(m['right_knee_angle'] - 180.0) < 0.01
    bad = dict(body); bad.pop('image_height')
    assert client.post('/api/cv/metrics', json=bad).status_code == 400


if __name__ == '__main__':
    tests = [v for k, v in sorted(globals().items()) if k.startswith('test_')]
    fails = 0
    for t in tests:
        try:
            t(); print('OK  ', t.__name__)
        except Exception as e:
            fails += 1; print('FAIL', t.__name__, repr(e)[:200]); traceback.print_exc()
    print(f'{len(tests)-fails} pasadas, {fails} falladas')
    sys.exit(1 if fails else 0)


def test_recorte_lleva_los_puntos_al_cuadro_completo():
    """ADR-032: si el cuadro completo no da pose, se busca en un recorte y los puntos vuelven a coordenadas
    del cuadro completo."""
    import numpy as np

    class Punto:
        def __init__(self, x, y):
            self.x, self.y, self.visibility, self.presence = x, y, 0.9, 0.95

    class Falso:
        def __init__(self):
            self.llamadas = []

        def detect(self, imagen):
            alto, ancho = imagen.numpy_view().shape[:2]
            self.llamadas.append((ancho, alto))
            if len(self.llamadas) == 1:                      # cuadro completo: no encuentra a nadie
                return type("R", (), {"pose_landmarks": []})
            return type("R", (), {"pose_landmarks": [[Punto(0.5, 0.5)] * 33]})

    cuadro = np.zeros((2160, 3840, 3), dtype=np.uint8)
    det = Falso()
    lm, por_recorte = main.detectar_pose(det, cuadro, (1000, 1000, 1200, 1400))
    assert por_recorte and det.llamadas[0] == (1920, 1080)   # el cuadro 4K se reduce para el detector
    # caja 200x400 centrada en (1100, 1200) -> lado 640 -> recorte [780,1420] x [880,1520]
    assert abs(lm[0].x * 3840 - 1100) < 1 and abs(lm[0].y * 2160 - 1200) < 1
    assert lm[0].visibility == 0.9 and lm[0].presence == 0.95
    sin_previa, rec = main.detectar_pose(Falso(), cuadro, None)
    assert sin_previa is None and rec is False
