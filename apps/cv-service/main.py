"""
=========================================================================================
PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco

Memoria / Trabajo de Título:
Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
Profesor Guía: Dr. Marcos Lévano

Módulo: API Microservicio de Visión por Computador (main.py)
Descripción: Servidor FastAPI con MediaPipe PoseLandmarker y OpenCV para procesar
             videos reales, extraer cuadros y computar cinemática y simetría.
=========================================================================================
"""

import hashlib
import os
import io
import cv2
import base64
import logging
import tempfile
import math
import numpy as np
from typing import Dict, List, Optional, Any
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import mediapipe as mp
from mediapipe.tasks.python import vision
from mediapipe.tasks import python

from eventos_zancada import analizar_zancadas
from recomendaciones import generar_recomendaciones
from correcciones import prescripcion_desde_plan
from calidad_video import medidas_cuadro, evaluar_calidad_video, evaluar_datos_obtenidos
from metrics_engine import compute_biomechanical_metrics, calculate_angle, calculate_ipt_evaluation, calculate_ipt_referenciado, classify_kinematic_sector, calcular_simetria_sesion, resumir_articulaciones
from cinematica_eventos import analizar_cinematica_eventos
import zoom_corredor as zc
from camara_lenta import leer_capture_fps, decidir_factor, revisar_con_frecuencia, sospechar_camara_lenta
from nivel_analisis import evaluar_nivel, aplicar_control_de_calidad, retirar_comparaciones
from jornada import analizar_jornada

# Inicialización de la aplicación FastAPI
app = FastAPI(
    title="MetaHub CV Service — Real Biomechanics Lab",
    description="Microservicio de Visión por Computador con MediaPipe Pose para análisis biomecánico real de carrera (Memoria UCT).",
    version="1.2.0"
)

# El servicio de visión no se expone al navegador: la API lo llama por la red interna de Docker.
# CORS solo se habilita para los orígenes listados en CORS_ORIGINS (útil en desarrollo local).
_cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip() and o.strip() != "*"]
if _cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Authorization"],
    )

logger = logging.getLogger("metahub.cv")

# Inicialización de MediaPipe PoseLandmarker
# ADR-049: modelo "full". En 13 videos reales su ruido medido (ADR-044) fue menor que el del "lite" en todos, y los
# trotes de control siguieron rechazados. El error del método frente a Kinovea (ERROR_METODO_PILOTO_GRADOS) se midió
# con el "lite" y debe repetirse con este modelo. POSE_MODEL permite volver al anterior sin reconstruir la imagen.
MODELO_POSE = os.getenv("POSE_MODEL", "pose_landmarker_full.task")
MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", os.path.basename(MODELO_POSE))
SAMPLE_VIDEO_PATH = os.path.join(os.path.dirname(__file__), "sample_sprinter_clip.mp4")

detector = None

def get_detector():
    """Detector en modo IMAGEN: cada cuadro se estima por separado, sin el filtro temporal del modo VIDEO de
    MediaPipe, que suaviza posiciones y visibilidad y desplaza los extremos articulares y los instantes de
    contacto (ADR-032)."""
    global detector
    if detector is None:
        if not os.path.exists(MODEL_PATH):
            raise RuntimeError(f"Modelo MediaPipe no encontrado en {MODEL_PATH}")
        with open(MODEL_PATH, "rb") as f:
            model_bytes = f.read()
        base_options = python.BaseOptions(model_asset_buffer=model_bytes)
        options = vision.PoseLandmarkerOptions(
            base_options=base_options,
            num_poses=MAX_PERSONAS,
            output_segmentation_masks=False
        )
        detector = vision.PoseLandmarker.create_from_options(options)
    return detector


# Detección de pose robusta en video de alta resolución y carrera rápida (ADR-032).
# 1) El cuadro se reduce a MAX_LADO_DETECCION px de lado mayor solo para el detector: entregado en 4K, el
#    detector de personas falla mucho más. Los puntos salen normalizados (0-1) y se llevan a los píxeles del
#    video original; la calidad del video se sigue midiendo sobre el cuadro original.
# 2) Si el detector no encuentra al atleta en el cuadro completo, se reintenta en un recorte del cuadro
#    original centrado en su última posición (caja de los puntos ampliada RECORTE_MARGEN veces), siempre que
#    esa posición tenga menos de RECORTE_VENTANA_S. Cada cuadro sigue estimándose por separado: el recorte solo
#    indica dónde buscar, no mezcla ni suaviza puntos entre cuadros.
MAX_LADO_DETECCION = int(os.getenv("MAX_LADO_DETECCION", "1920"))
RECORTE_MARGEN = 1.6
RECORTE_VENTANA_S = 0.25
RECORTE_LADO_MAX = 1024
# Varias personas por cuadro (ADR-037): en una cancha escolar suele haber otros niños en la imagen. El detector
# entrega hasta MAX_PERSONAS poses y se elige la del corredor (la más cercana a su pista; sin pista, la más alta).
MAX_PERSONAS = int(os.getenv("MAX_PERSONAS", "3"))


class _PuntoPose:
    __slots__ = ("x", "y", "visibility", "presence")

    def __init__(self, x, y, visibility, presence):
        self.x, self.y, self.visibility, self.presence = x, y, visibility, presence


def _detectar_todas(pose_detector, bgr: np.ndarray):
    r = pose_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
    return list(r.pose_landmarks or [])


def _elegir(poses, preferir_x=None):
    """Con preferir_x (0-1 en la imagen entregada), la pose cuya cadera está más cerca; si no, la de mayor alto."""
    if not poses:
        return None
    if preferir_x is not None:
        return min(poses, key=lambda lm: abs((lm[23].x + lm[24].x) / 2 - preferir_x))
    return max(poses, key=lambda lm: max(p.y for p in lm) - min(p.y for p in lm))


def _detectar(pose_detector, bgr: np.ndarray, preferir_x=None):
    return _elegir(_detectar_todas(pose_detector, bgr), preferir_x)


def _reducir(img: np.ndarray, lado_max: int) -> np.ndarray:
    alto, ancho = img.shape[:2]
    escala = lado_max / max(alto, ancho)
    if escala >= 1.0:
        return img
    return cv2.resize(img, (max(1, round(ancho * escala)), max(1, round(alto * escala))), interpolation=cv2.INTER_AREA)


def caja_pose(lm, width: float, height: float):
    xs = [p.x * width for p in lm]
    ys = [p.y * height for p in lm]
    return (min(xs), min(ys), max(xs), max(ys))


def detectar_pose(pose_detector, frame: np.ndarray, caja_previa=None, preferir_cx_px=None):
    """Devuelve (puntos, por_recorte). Los puntos quedan normalizados respecto del cuadro completo."""
    alto, ancho = frame.shape[:2]
    lm = _detectar(pose_detector, _reducir(frame, MAX_LADO_DETECCION),
                   None if preferir_cx_px is None else preferir_cx_px / ancho)
    if lm is not None or caja_previa is None:
        return lm, False
    x0, y0, x1, y1 = caja_previa
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    lado = max(x1 - x0, y1 - y0) * RECORTE_MARGEN
    ax, ay = int(max(0, cx - lado / 2)), int(max(0, cy - lado / 2))
    bx, by = int(min(ancho, cx + lado / 2)), int(min(alto, cy + lado / 2))
    lmc = detectar_en_recorte(pose_detector, frame, (ax, ay, bx, by), preferir_cx_px)
    return lmc, lmc is not None


def detectar_en_recorte(pose_detector, frame: np.ndarray, caja, preferir_cx_px=None):
    """Estima la pose en el recorte (x0, y0, x1, y1) y devuelve los puntos normalizados respecto del cuadro completo."""
    alto, ancho = frame.shape[:2]
    ax, ay, bx, by = caja
    if bx - ax < 16 or by - ay < 16:
        return None
    lmc = _detectar(pose_detector, _reducir(frame[ay:by, ax:bx], RECORTE_LADO_MAX),
                    None if preferir_cx_px is None else (preferir_cx_px - ax) / (bx - ax))
    if lmc is None:
        return None
    return [_PuntoPose((ax + p.x * (bx - ax)) / ancho, (ay + p.y * (by - ay)) / alto,
                       getattr(p, "visibility", 0), getattr(p, "presence", 1)) for p in lmc]


def planificar_tramo(video_source, fps, width, height, total_frames, processing_limit):
    """Pasada de planificación (ADR-036): detecta a <= PLAN_HZ cuadros/s y devuelve el plan del corredor o None."""
    pose_detector = get_detector()
    paso = max(1, int(round(fps / zc.PLAN_HZ)))
    cap = cv2.VideoCapture(video_source)
    detecciones, f, i, caja_previa = [], 0, 0, None
    try:
        while cap.isOpened() and f < processing_limit:
            if not cap.grab():
                break
            if f % paso == 0:
                ok, frame = cap.retrieve()
                if not ok:
                    break
                t = f / fps
                vigente = caja_previa[1] if caja_previa and t - caja_previa[0] <= RECORTE_VENTANA_S * max(1, paso) else None
                # Todas las personas del cuadro entran a la planificación: las pistas separan al corredor (ADR-037).
                poses = _detectar_todas(pose_detector, _reducir(frame, MAX_LADO_DETECCION))
                if not poses:
                    lm, _ = detectar_pose(pose_detector, frame, vigente)
                    poses = [lm] if lm is not None else []
                for lm in poses:
                    try:
                        cx, arriba, abajo = zc.medidas_deteccion(lm, width, height)
                        detecciones.append({"f": f, "i": i, "cx": cx, "arriba": arriba, "abajo": abajo})
                    except (IndexError, AttributeError):
                        pass
                if poses:
                    caja_previa = (t, caja_pose(_elegir(poses), width, height))
                i += 1
            f += 1
    finally:
        cap.release()
    plan = zc.planificar(detecciones, width, height, fps, total_frames if total_frames > 0 else f)
    if plan is None:
        plan = planificar_en_mosaico(pose_detector, video_source, fps, width, height, total_frames, processing_limit)
    elif zc.duracion_tramo_s(plan, fps) < zc.TRAMO_CORTO_S:
        # ADR-048: con un atleta pequeño en el cuadro, la búsqueda en el cuadro completo lo encuentra solo a ratos y el
        # tramo queda corto (WA0031: 0,7 s, sin ningún contacto). El mosaico se usa si encuentra un tramo claramente
        # más largo; si no, se mantiene el plan original.
        alternativo = planificar_en_mosaico(pose_detector, video_source, fps, width, height, total_frames,
                                            processing_limit)
        if alternativo is not None and (zc.duracion_tramo_s(alternativo, fps)
                                        >= zc.MOSAICO_MEJORA_MIN * zc.duracion_tramo_s(plan, fps)):
            plan = alternativo
    return plan


def planificar_en_mosaico(pose_detector, video_source, fps, width, height, total_frames, processing_limit):
    """Respaldo de la planificación (ADR-045): busca a las personas en piezas superpuestas y ampliadas del cuadro.
    Las detecciones se devuelven al cuadro completo y pasan por las mismas pistas que la búsqueda normal."""
    piezas = zc.mosaico(width, height)
    paso = max(1, int(round(fps / zc.PLAN_HZ_MOSAICO)))
    cap = cv2.VideoCapture(video_source)
    detecciones, f, i = [], 0, 0
    try:
        while cap.isOpened() and f < processing_limit:
            if not cap.grab():
                break
            if f % paso == 0:
                ok, frame = cap.retrieve()
                if not ok:
                    break
                for (ax, ay, bx, by) in piezas:
                    for lmc in _detectar_todas(pose_detector, _reducir(frame[ay:by, ax:bx], RECORTE_LADO_MAX)):
                        lm = [_PuntoPose((ax + p.x * (bx - ax)) / width, (ay + p.y * (by - ay)) / height,
                                         getattr(p, "visibility", 0), getattr(p, "presence", 1)) for p in lmc]
                        try:
                            cx, arriba, abajo = zc.medidas_deteccion(lm, width, height)
                            detecciones.append({"f": f, "i": i, "cx": cx, "arriba": arriba, "abajo": abajo})
                        except (IndexError, AttributeError):
                            pass
                i += 1
            f += 1
    finally:
        cap.release()
    plan = zc.planificar(zc.fusionar_duplicados(detecciones), width, height, fps,
                         total_frames if total_frames > 0 else f)
    if plan is not None:
        plan["busqueda"] = "mosaico"
    return plan


class KeypointsPayload(BaseModel):
    image_width: Optional[float] = Field(None, description="Ancho de la imagen en px. Informar junto con image_height si las coordenadas están normalizadas (0-1); si no, se asumen coordenadas con ejes de igual escala.")
    image_height: Optional[float] = Field(None, description="Alto de la imagen en px.")
    left_hip: List[float] = Field(..., description="[x, y] cadera izquierda")
    left_knee: List[float] = Field(..., description="[x, y] rodilla izquierda")
    left_ankle: List[float] = Field(..., description="[x, y] tobillo izquierdo")
    right_hip: List[float] = Field(..., description="[x, y] cadera derecha")
    right_knee: List[float] = Field(..., description="[x, y] rodilla derecha")
    right_ankle: List[float] = Field(..., description="[x, y] tobillo derecho")
    left_shoulder: Optional[List[float]] = Field(None, description="[x, y] hombro izquierdo")
    right_shoulder: Optional[List[float]] = Field(None, description="[x, y] hombro derecho")


@app.get("/", summary="Información del microservicio")
def read_root():
    return {
        "servicio": "metahub-cv-service",
        "estado": "operativo",
        "modo": "real_inference",
        "motor_vision": "MediaPipe PoseLandmarker (Google)",
        "modelo_activo": os.path.basename(MODEL_PATH),
        "autores": ["Felipe Arellano Vargas", "Sofía Henríquez Soto"],
        "institucion": "Universidad Católica de Temuco",
        "version": "1.2.0"
    }


@app.get("/health", summary="Health Check")
@app.get("/api/cv/health", summary="Health Check Alias")
def health_check():
    return {"status": "ok", "servicio": "cv-service", "mediapipe": "ready"}


class PasadaJornada(BaseModel):
    session_id: Optional[int] = None
    cinematica_eventos: Dict[str, Any] = Field(default_factory=dict)
    calidad_video: Optional[Dict[str, Any]] = None
    video_info: Optional[Dict[str, Any]] = None
    analisis_articular: Optional[Dict[str, Any]] = None


class JornadaPayload(BaseModel):
    edad: Optional[int] = None
    pasadas: List[PasadaJornada] = Field(..., min_length=1, max_length=20)


@app.post("/api/cv/jornada", summary="IPT de la jornada: combina las pasadas válidas de un día (ADR-050)")
def jornada(payload: JornadaPayload):
    return analizar_jornada([p.model_dump() for p in payload.pasadas], payload.edad)


@app.post("/api/cv/metrics", summary="Cálculo matemático de ángulos desde keypoints")
def calculate_metrics(payload: KeypointsPayload):
    try:
        datos = payload.dict(exclude_none=True)
        width, height = datos.pop("image_width", None), datos.pop("image_height", None)
        if (width is None) != (height is None) or (width is not None and (width <= 0 or height <= 0)):
            raise ValueError("image_width e image_height deben informarse juntos y ser positivos.")
        if width is not None:  # coordenadas normalizadas: convertir a píxeles antes de calcular ángulos
            datos = to_pixel_space(datos, width, height)
        metricas = compute_biomechanical_metrics(datos)
        return {"status": "success", "metrics": metricas}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Fallo al calcular métricas")
        raise HTTPException(status_code=400, detail="Los puntos corporales enviados no son válidos.")


# Conexiones óseas estándar de MediaPipe Pose para renderizar el esqueleto
SKELETON_CONNECTIONS = [
    (0,1),(1,2),(2,3),(3,7),(0,4),(4,5),(5,6),(6,8),(9,10),
    (11,12),(11,13),(13,15),(15,17),(15,19),(15,21),(17,19),
    (12,14),(14,16),(16,18),(16,20),(16,22),(18,20),
    (11,23),(12,24),(23,24),(23,25),(25,27),(27,29),(29,31),(27,31),
    (24,26),(26,28),(28,30),(30,32),(28,32)
]


MIN_LANDMARK_CONFIDENCE = 0.4
MIN_VALID_RATE_PCT = 80.0
# Ángulo interno de rodilla mínimo plausible. Velocistas adultos llegan a 22,1° en el recobro (rango de
# Miyashiro et al., 2019); por debajo de 20° se considera un artefacto de detección (a calibrar).
MIN_PLAUSIBLE_KNEE_DEG = 20.0
# Frecuencia máxima de análisis en el recorrido completo (cuadros/s). Los eventos de contacto y despegue
# necesitan al menos 60 (ADR-023); antes se submuestreaba a 15.
MAX_HZ_ANALISIS = float(os.getenv("MAX_HZ_ANALISIS", "240"))


def reliable_keypoints(lm) -> Dict[str, List[float]]:
    """Devuelve solo los puntos clave con visibilidad y presencia suficientes y dentro del encuadre.

    Un punto bajo el umbral se omite (no se interpola), de modo que ningún ángulo se calcula con
    puntos poco fiables: compute_biomechanical_metrics solo evalúa articulaciones con sus tres puntos.
    """
    indices = {'left_hip': 23, 'right_hip': 24, 'left_knee': 25, 'right_knee': 26,
               'left_ankle': 27, 'right_ankle': 28, 'left_shoulder': 11, 'right_shoulder': 12,
               'left_foot_index': 31, 'right_foot_index': 32, 'left_heel': 29, 'right_heel': 30,
               'nose': 0, 'left_ear': 7, 'right_ear': 8}
    out = {}
    for name, i in indices.items():
        p = lm[i]
        if (getattr(p, "visibility", 0) >= MIN_LANDMARK_CONFIDENCE
                and getattr(p, "presence", 1) >= MIN_LANDMARK_CONFIDENCE
                and 0 <= p.x <= 1 and 0 <= p.y <= 1):
            out[name] = [round(p.x, 4), round(p.y, 4)]
    return out


def to_pixel_space(kp: Dict[str, List[float]], width: float, height: float) -> Dict[str, List[float]]:
    """Convierte coordenadas normalizadas (0-1) a píxeles.

    MediaPipe entrega x/width e y/height. Con ejes de distinta escala (p. ej. 16:9) un ángulo calculado
    sobre coordenadas normalizadas queda distorsionado; en píxeles ambos ejes tienen la misma unidad.
    """
    return {name: [p[0] * width, p[1] * height] for name, p in kp.items()}


def drop_implausible_knees(kp: Dict[str, List[float]]) -> int:
    """Elimina la rodilla de una pierna cuyo ángulo es fisiológicamente imposible. Retorna cuántas se descartaron."""
    dropped = 0
    for side in ('left', 'right'):
        names = (f'{side}_hip', f'{side}_knee', f'{side}_ankle')
        if all(n in kp for n in names) and calculate_angle(kp[names[0]], kp[names[1]], kp[names[2]]) < MIN_PLAUSIBLE_KNEE_DEG:
            kp.pop(names[1]); dropped += 1
    return dropped


def draw_skeleton_on_frame(frame: np.ndarray, landmarks, metrics: Dict[str, Any]) -> np.ndarray:
    """Superpone el cuerpo detectado; no genera puntos fuera de imagen o con baja confianza."""
    h, w = frame.shape[:2]
    annotated = frame.copy()
    coords = {}
    for index, point in enumerate(landmarks):
        if (getattr(point, "visibility", 0) >= 0.4 and getattr(point, "presence", 1) >= 0.4
                and 0 <= point.x <= 1 and 0 <= point.y <= 1):
            coords[index] = (min(w-1, int(point.x*w)), min(h-1, int(point.y*h)))
    thickness = max(1, int(min(w,h)/150))
    for start, end in SKELETON_CONNECTIONS:
        if start in coords and end in coords:
            cv2.line(annotated, coords[start], coords[end], (255,255,255), thickness, cv2.LINE_AA)
    if 0 in coords and 11 in coords and 12 in coords:
        neck = ((coords[11][0]+coords[12][0])//2, (coords[11][1]+coords[12][1])//2)
        cv2.line(annotated, coords[0], neck, (255,255,255), thickness, cv2.LINE_AA)
    for index, xy in coords.items():
        color = (255,180,40) if index < 11 else ((40,70,255) if index < 23 else (100,255,50))
        cv2.circle(annotated, xy, max(2, thickness+1), color, -1, cv2.LINE_AA)
    return annotated


COLOR_ESTADO = {"alteracion": "#ff3366", "dentro_del_error_del_metodo": "#ffaa00",
                "dentro_de_la_variabilidad_entre_pasos": "#ffaa00",
                "dentro_de_referencia": "#00f5a0"}


def evaluaciones_por_referencia(comparacion: Dict[str, Any]):
    """Avisos breves para la pantalla, derivados SOLO de la comparación con la referencia (ADR-023)."""
    anomalias, fortalezas = [], []
    for item in (comparacion or {}).values():
        estado, valor = item.get("estado"), item.get("valor")
        if valor is None or estado not in COLOR_ESTADO:
            continue
        ref = item.get("referencia") or {}
        texto = (f"{item['etiqueta']}: {valor:.1f} {item['unidad']} frente a {ref.get('media')} ± {ref.get('de')} "
                 f"{item['unidad']} en velocistas de referencia (z = {item.get('z', 0):+.1f}).")
        if estado == "dentro_de_referencia":
            fortalezas.append({"type": "good", "badge": item["etiqueta"].upper(), "message": texto,
                               "color": COLOR_ESTADO[estado]})
        else:
            badge = {"alteracion": "ALTERACIÓN", "dentro_del_error_del_metodo": "DIFERENCIA DENTRO DEL ERROR",
                     "dentro_de_la_variabilidad_entre_pasos": "NO CONFIRMADA POR LOS PASOS"}[estado]
            consejo = ("Confirmar en el video y con un segundo registro antes de corregir." if estado == "alteracion"
                       else "La media se aleja, pero los pasos varían tanto que no se puede afirmar: repetir la medición."
                       if estado == "dentro_de_la_variabilidad_entre_pasos"
                       else "La diferencia no supera el error del método: no se atribuye al atleta.")
            anomalias.append({"type": "anomaly", "badge": f"{badge} · {item['etiqueta'].upper()}", "message": texto,
                              "advice": consejo, "color": COLOR_ESTADO[estado]})
    return anomalias, fortalezas


@app.post("/api/cv/process-video", summary="Extraer frames de video y procesar con MediaPipe real")
async def process_video(
    file: Optional[UploadFile] = File(None),
    use_sample: bool = Form(False),
    sample_stride: int = Form(3),
    max_frames: int = Form(150),
    scan_full_video: bool = Form(False),
    include_pose: bool = Form(False),
    max_samples: int = Form(4500),
    athlete_age: Optional[int] = Form(None),
    factor_camara_lenta: float = Form(1.0)
):
    """
    Recibe un archivo de video (.mp4, .webm, .mov) o usa el video de muestra de velocista.
    Extrae los cuadros con OpenCV, ejecuta MediaPipe PoseLandmarker en cada cuadro real,
    calcula ángulos vectoriales y simetría bilateral, y retorna la telemetría completa.
    """
    temp_path = None
    # Cámara lenta (ADR-023): el celular guarda el video a 25-30 cuadros/s aunque lo captó a 120-240. Con el
    # factor (captura / reproducción) los tiempos de la cinemática se llevan a tiempo real; el video y la
    # trayectoria del esqueleto conservan el tiempo del archivo para sincronizarse con la reproducción.
    if not 1 <= sample_stride <= 60 or not 1 <= max_frames <= 3600 or not 30 <= max_samples <= 6000             or not 1.0 <= factor_camara_lenta <= 16.0:
        raise HTTPException(status_code=422, detail="Parámetros de muestreo fuera de rango.")
    try:
        # Determinar fuente del video
        video_sha256 = None
        video_size = None
        if file is None and not use_sample:
            raise HTTPException(status_code=422, detail="Falta el archivo de video a analizar.")
        if use_sample or file is None:
            # El video de muestra es solo para desarrollo y pruebas (ADR-018): en operación real
            # ningún análisis puede basarse en él ni guardarse a nombre de un atleta.
            if os.getenv("ALLOW_SAMPLE_VIDEO", "false").lower() != "true":
                raise HTTPException(status_code=403, detail="El video de muestra está deshabilitado. Sube un video real.")
            if not os.path.exists(SAMPLE_VIDEO_PATH):
                raise HTTPException(status_code=404, detail="Video de muestra no encontrado en el servidor.")
            video_source = SAMPLE_VIDEO_PATH
            video_filename = "sample_sprint.webm"
        else:
            suffix = os.path.splitext(file.filename)[1] or ".mp4"
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                content = await file.read()
                video_sha256 = hashlib.sha256(content).hexdigest()
                video_size = len(content)
                tmp.write(content)
                temp_path = tmp.name
            video_source = temp_path
            video_filename = file.filename

        # Abrir video con OpenCV
        cap = cv2.VideoCapture(video_source)
        if not cap.isOpened():
            raise HTTPException(status_code=400, detail="No se pudo decodificar el archivo de video.")

        raw_fps = cap.get(cv2.CAP_PROP_FPS)
        fps = raw_fps if (raw_fps and 1.0 <= raw_fps <= 240.0) else 30.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        duration_sec = round(total_frames / fps, 2) if (total_frames > 0 and fps > 0) else 0.0
        # Factor de cámara lenta (ADR-037): del metadato del archivo si existe; si no, el indicado, verificado.
        factor_camara_lenta, verificacion_factor = decidir_factor(fps, factor_camara_lenta, leer_capture_fps(video_source))

        pose_detector = get_detector()
        caja_previa = None        # (t, caja en píxeles) de la última pose encontrada
        cuadros_por_recorte = 0

        if scan_full_video and duration_sec > 300:
            cap.release()
            raise HTTPException(status_code=413, detail="Usa un clip de hasta cinco minutos para analizar el recorrido completo.")
        effective_stride = sample_stride
        if scan_full_video:
            effective_stride = max(sample_stride, int(math.ceil(fps * factor_camara_lenta / MAX_HZ_ANALISIS)),
                                   int(math.ceil(max(1, total_frames) / max_samples)))
        processing_limit = total_frames if scan_full_video and total_frames > 0 else (int(fps * 300) if scan_full_video else max_frames)
        # Tramo del corredor y zoom de búsqueda (ADR-036): una pasada previa identifica al corredor; luego solo se
        # analiza su tramo, buscándolo en un recorte ampliado si se ve chico y descartando a otras personas.
        plan = planificar_tramo(video_source, fps, width, height, total_frames, processing_limit)
        cuadros_fuera_tramo = 0
        cuadros_por_zoom = 0
        detecciones_descartadas = 0
        pose_frames = []
        processed_frames = []
        preview_frames = []
        frame_idx = 0
        frames_with_pose = 0
        frames_valid = 0
        implausible_dropped = 0

        knee_angles = []
        hip_angles = []
        symmetries = []
        left_knees = []
        right_knees = []
        series_art = {k: [] for k in ('rodilla_izq','rodilla_der','cadera_izq','cadera_der','tobillo_izq','tobillo_der',
                                      'muslo_inclinacion_izq','muslo_inclinacion_der','pierna_inclinacion_izq',
                                      'pierna_inclinacion_der','tronco_inclinacion')}
        vis_izq = []   # visibilidad media por cuadro de cadera, rodilla y tobillo izquierdos
        vis_der = []
        medidas_calidad = []   # nitidez, luz, encuadre y plano por cuadro muestreado (ADR-019)
        cuadros_evento = []    # puntos en píxeles de cada cuadro muestreado, para la cinemática por evento (ADR-023)

        # Procesar cuadros
        while cap.isOpened() and frame_idx < processing_limit:
            ret, frame = cap.read()
            if not ret:
                break

            if frame_idx % effective_stride == 0 and plan is not None and not zc.en_tramo(plan, frame_idx):
                # Fuera del tramo del corredor (pista vacía u otras personas): no se analiza (ADR-036).
                cuadros_fuera_tramo += 1
                if include_pose:
                    pose_frames.append({"time": round(frame_idx / fps, 3), "frame": frame_idx, "landmarks": None})
            elif frame_idx % effective_stride == 0:
                time_sec = round(frame_idx / fps, 3)
                vigente = caja_previa[1] if caja_previa and time_sec - caja_previa[0] <= RECORTE_VENTANA_S else None
                _lm_det, _por_recorte = None, False
                _caja_zoom = zc.caja_recorte(plan, frame_idx, width)
                _pref = zc.cx_esperado(plan, frame_idx) if plan is not None else None
                if _caja_zoom is not None:
                    _lm_det = detectar_en_recorte(pose_detector, frame, _caja_zoom, _pref)
                    cuadros_por_zoom += int(_lm_det is not None)
                if _lm_det is None:
                    _lm_det, _por_recorte = detectar_pose(pose_detector, frame, vigente, _pref)
                if _lm_det is not None and plan is not None:
                    try:
                        _cx = zc.medidas_deteccion(_lm_det, width, height)[0]
                    except (IndexError, AttributeError):
                        _cx = None
                    if _cx is None or not zc.es_el_corredor(plan, frame_idx, _cx):
                        detecciones_descartadas += 1   # otra persona, lejos de la pista del corredor
                        _lm_det, _por_recorte = None, False
                if _lm_det is not None:
                    caja_previa = (time_sec, caja_pose(_lm_det, width, height))
                    cuadros_por_recorte += int(_por_recorte)
                _lm_cal = _lm_det
                medidas_calidad.append(medidas_cuadro(frame, _lm_cal, width, height))

                frame_data = {
                    "frame_index": frame_idx,
                    "time_sec": time_sec,
                    "has_pose": False,
                    "metrics": None,
                    "landmarks_summary": None
                }

                sample_landmarks = None
                if _lm_det is None:
                    cuadros_evento.append({"t": time_sec / factor_camara_lenta, "kp": {}})
                if _lm_det is not None:
                    frames_with_pose += 1
                    lm = _lm_det
                    try:
                        vis_izq.append(float(np.mean([getattr(lm[i], 'visibility', 0) for i in (23, 25, 27)])))
                        vis_der.append(float(np.mean([getattr(lm[i], 'visibility', 0) for i in (24, 26, 28)])))
                    except (IndexError, TypeError):
                        pass
                    if include_pose:
                        sample_landmarks = [[round(float(p.x),5), round(float(p.y),5),
                            round(float(getattr(p,"visibility",0)),3), round(float(getattr(p,"presence",1)),3)] for p in lm]
                    frame_data["has_pose"] = True

                    # Solo puntos con confianza suficiente (filtro de calidad)
                    kp_dict = reliable_keypoints(lm)            # normalizadas (0-1), para dibujo y exportación
                    kp_px = to_pixel_space(kp_dict, width, height)  # píxeles: ejes con la misma unidad para los ángulos
                    implausible_dropped += drop_implausible_knees(kp_px)
                    for name in [n for n in kp_dict if n not in kp_px]:
                        kp_dict.pop(name)

                    # Cálculo cinemático real con metrics_engine
                    metrics = compute_biomechanical_metrics(kp_px)
                    frame_data["metrics"] = metrics
                    cuadros_evento.append({"t": time_sec / factor_camara_lenta, "kp": dict(kp_px)})
                    for _n in ('left_foot_index', 'right_foot_index', 'left_heel', 'right_heel',
                               'nose', 'left_ear', 'right_ear'):   # solo para el cálculo; no se exportan
                        kp_dict.pop(_n, None)
                    frame_data["keypoints"] = kp_dict
                    for _clave, _met in (('rodilla_izq','left_knee_angle'),('rodilla_der','right_knee_angle'),
                                         ('cadera_izq','left_hip_angle'),('cadera_der','right_hip_angle'),
                                         ('tobillo_izq','left_ankle_angle'),('tobillo_der','right_ankle_angle'),
                                         ('muslo_inclinacion_izq','left_thigh_inclination'),('muslo_inclinacion_der','right_thigh_inclination'),
                                         ('pierna_inclinacion_izq','left_shank_inclination'),('pierna_inclinacion_der','right_shank_inclination')):
                        if _met in metrics:
                            series_art[_clave].append(metrics[_met])
                    for _met in ('left_trunk_inclination', 'right_trunk_inclination'):
                        if _met in metrics:
                            series_art['tronco_inclinacion'].append(metrics[_met])

                    if 'left_knee_angle' in metrics or 'right_knee_angle' in metrics:
                        frames_valid += 1
                    frame_data["valid"] = ('left_knee_angle' in metrics or 'right_knee_angle' in metrics)

                    if 'left_knee_angle' in metrics:
                        knee_angles.append(metrics['left_knee_angle'])
                        left_knees.append(metrics['left_knee_angle'])
                    if 'right_knee_angle' in metrics:
                        knee_angles.append(metrics['right_knee_angle'])
                        right_knees.append(metrics['right_knee_angle'])
                    if 'left_hip_angle' in metrics:
                        hip_angles.append(metrics['left_hip_angle'])
                    if 'right_hip_angle' in metrics:
                        hip_angles.append(metrics['right_hip_angle'])
                    if 'symmetry_score' in metrics:
                        symmetries.append(metrics['symmetry_score'])

                    # Resumen de landmarks corporales principales para la tabla
                    frame_data["landmarks_summary"] = {
                        f"{k}_{ax}": kp_dict[k][j]
                        for k in ('left_knee', 'left_hip', 'left_ankle') if k in kp_dict
                        for j, ax in enumerate(('x', 'y'))
                    }

                    # Guardar hasta 6 fotogramas de vista previa con esqueleto superpuesto
                    if len(preview_frames) < 8 and (frame_idx % (sample_stride * 3) == 0 or len(preview_frames) == 0):
                        annotated = draw_skeleton_on_frame(frame, lm, metrics)
                        # Redimensionar para reducir peso del JSON (ancho 480px)
                        preview_h = int(480 * height / width)
                        resized = cv2.resize(annotated, (480, preview_h))
                        _, buffer = cv2.imencode('.jpg', resized, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                        b64_str = base64.b64encode(buffer).decode('utf-8')
                        preview_frames.append({
                            "frame_index": frame_idx,
                            "time_sec": time_sec,
                            "image_base64": f"data:image/jpeg;base64,{b64_str}",
                            "metrics": metrics
                        })

                processed_frames.append(frame_data)
                if include_pose:
                    pose_frames.append({"time": time_sec, "frame": frame_idx, "landmarks": sample_landmarks})

            frame_idx += 1

        cap.release()
        if total_frames <= 0 or duration_sec <= 0.0:
            total_frames = frame_idx
            duration_sec = round(frame_idx / fps, 2) if fps > 0 else 0.0

        # Resumen y diagnósticos basados en datos reales
        peak_knee = max(knee_angles) if knee_angles else 0.0
        min_knee = min(knee_angles) if knee_angles else 0.0
        peak_hip = max(hip_angles) if hip_angles else 0.0
        # Simetría de sesión (ADR-013): resumen por pierna, independiente de la fase.
        # El promedio de la diferencia cuadro a cuadro se conserva solo como dato instantáneo.
        sym = calcular_simetria_sesion(left_knees, right_knees)
        analisis_articular = resumir_articulaciones(series_art)   # rodilla, cadera, tobillo, muslo, pierna y tronco (ADR-017)
        avg_symmetry = sym["symmetry"] if sym["valid"] else 0.0
        min_symmetry = avg_symmetry
        instant_symmetry_mean = round(float(np.mean(symmetries)), 2) if symmetries else None

        # Cálculo de Índice Propietario de Perfeccionamiento Técnico (IPT MetaHub UCT)
        # Autoría: Felipe Arellano Vargas & Sofía Henríquez Soto (2026)
        # Entradas robustas (ADR-014): el máximo y el mínimo de toda la sesión dependen de un solo
        # cuadro y de una detección errónea basta para distorsionarlos; se usan los percentiles 95 y 5.
        rob_peak_knee = float(np.percentile(knee_angles, 95)) if knee_angles else 0.0
        rob_min_knee = float(np.percentile(knee_angles, 5)) if knee_angles else 0.0
        # Flexión máxima de cadera = 180° - percentil 5 del ángulo hombro-cadera-rodilla (ADR-016)
        rob_hip_flexion = float(180.0 - np.percentile(hip_angles, 5)) if hip_angles else 0.0
        # Simetría del IPT: promedio de las articulaciones evaluables (rodilla, cadera, tobillo; ADR-017);
        # si ninguna lo es, se excluye del índice.
        _multi = analisis_articular["simetria_multiarticular"]
        _sim_ipt = _multi if _multi is not None else avg_symmetry
        _sim_disponible = _multi is not None
        # IPT v1 (ventanas de diseño): se conserva solo para comparar con sesiones antiguas.
        ipt_v1 = calculate_ipt_evaluation(rob_peak_knee, rob_min_knee, _sim_ipt, rob_hip_flexion,
                                          symmetry_available=_sim_disponible)
        # IPT v2 (ADR-023): variables medidas en el contacto, el despegue y el balanceo de cada zancada,
        # comparadas con la referencia publicada de máxima velocidad.
        fs_muestreo = fps * factor_camara_lenta / max(1, effective_stride)
        cinematica = analizar_cinematica_eventos(cuadros_evento, fs_muestreo, athlete_age)
        # Calidad del video antes del IPT (ADR-037): si es insuficiente, ninguna variable se compara con la referencia.
        _tasa_pose = (frames_with_pose / max(1, len(processed_frames))) * 100
        calidad_video = evaluar_calidad_video(
            {"width": width, "height": height, "fps": fps,
             "fps_valido": bool(raw_fps and 1.0 <= raw_fps <= 240.0), "duracion_s": duration_sec},
            medidas_calidad, _tasa_pose, cinematica.get("precision"))   # precisión medida en el video (ADR-044)
        # Cámara lenta no indicada (ADR-047): con los tiempos equivocados, nada se compara con la referencia.
        _sospecha_lenta = sospechar_camara_lenta(verificacion_factor, cuadros_evento, factor_camara_lenta)
        if _sospecha_lenta:
            cinematica["sospecha_camara_lenta"] = _sospecha_lenta
            retirar_comparaciones(cinematica["comparacion"],
                                  _sospecha_lenta["motivo"] + f" Indica el factor (probablemente ×{_sospecha_lenta['factor_probable']}).")
        _retiradas_por_calidad = aplicar_control_de_calidad(cinematica["comparacion"], calidad_video)
        _frec = ((cinematica.get("variables") or {}).get("frecuencia_paso_hz") or {}).get("media")
        revisar_con_frecuencia(verificacion_factor, _frec, factor_camara_lenta, cinematica.get("conteo_pasos"))
        # La simetría por rango de movimiento usa los rótulos izquierda/derecha de MediaPipe, que no son fiables
        # en vista lateral; el IPT v2 solo usa la simetría por pasos alternos (ADR-023).
        ipt_eval = calculate_ipt_referenciado(cinematica["comparacion"], cinematica.get("pasos"))
        if _sospecha_lenta and ipt_eval.get("ipt_score") is None:
            ipt_eval["motivo"] = ("Sin IPT: el video parece estar en cámara lenta sin el factor indicado; confirma el "
                                  f"factor con «Reanalizar» (probablemente ×{_sospecha_lenta['factor_probable']}).")
        elif _retiradas_por_calidad and ipt_eval.get("ipt_score") is None:
            ipt_eval["motivo"] = ("Sin IPT: la calidad del video es insuficiente para comparar con la referencia ("
                                  + " ".join(c["mensaje"] for c in calidad_video["chequeos"] if c["estado"] == "falla")
                                  + "). Revisa «Qué se pudo medir» para saber cómo mejorar la toma.")
        ipt_eval["ipt_v1_diseno"] = ipt_v1["ipt_score"]
        ipt_eval["flexion_cadera_max"] = round(rob_hip_flexion, 1)
        anomalies, praises = evaluaciones_por_referencia(ipt_eval["comparacion_referencia"])
        ipt_eval["simetria_metodo"] = "promedio_multiarticular_rodilla_cadera_tobillo"
        ipt_eval["inputs_robustos"] = {"rodilla_p95": round(rob_peak_knee, 1),
                                       "rodilla_p5": round(rob_min_knee, 1),
                                       "cadera_flexion_max": round(rob_hip_flexion, 1)}
        ipt_eval["symmetry_excluded"] = not _sim_disponible
        # Contexto de la simetría: en vista lateral la pierna lejana puede quedar ocluida y su rango de
        # movimiento subestimarse; se informa la visibilidad media de cada pierna (sin umbral, solo contexto).
        ipt_eval["simetria_contexto"] = {
            "rom_izquierda": sym.get("left_rom"), "rom_derecha": sym.get("right_rom"),
            "visibilidad_media_izquierda": round(float(np.mean(vis_izq)), 3) if vis_izq else None,
            "visibilidad_media_derecha": round(float(np.mean(vis_der)), 3) if vis_der else None,
            "nota": "Una diferencia grande de visibilidad entre piernas sugiere oclusión de la pierna lejana."}
        _v = ipt_eval["ipt_score"]
        # Cerca de un corte de categoría (80 o 90) o con un intervalo de confianza que lo cruza.
        _ic = ipt_eval.get("ic95")
        ipt_eval["cerca_de_umbral"] = _v is not None and (
            min(abs(_v - 80.0), abs(_v - 90.0)) < 3.0 or bool(_ic and any(_ic[0] < c < _ic[1] for c in (80.0, 90.0))))
        ipt_eval["estado_validacion"] = "experimental_no_validado"
        ipt_eval["advertencia"] = ("Índice con método publicado (GDI/GPS) y referencia publicada, pero su adaptación a "
                                   "sprint 2D aún no está validada contra Kinovea. Úselo para seguir al mismo atleta; "
                                   "la categoría no es concluyente" +
                                   (" porque el puntaje o su intervalo de confianza toca un corte (80 o 90)."
                                    if ipt_eval["cerca_de_umbral"] else "."))

        _zancadas = analizar_zancadas(processed_frames)
        calidad_datos = evaluar_datos_obtenidos(left_knees, right_knees, vis_izq, vis_der, _zancadas)

        video_info_resp = {
                "modelo_pose": os.path.basename(MODEL_PATH),
                "filename": video_filename,
                "sha256": video_sha256,
                "size_bytes": video_size,
                "source": "muestra_desarrollo" if video_sha256 is None else "video_subido",
                "resolution": f"{width}x{height}",
                "fps": round(fps, 1),
                # Para la validación (ADR-028): con el factor se pasa del tiempo real al tiempo del archivo de video.
                "factor_camara_lenta": factor_camara_lenta,
                "total_video_frames": total_frames,
                "duration_seconds": duration_sec,
                "analyzed_frames": len(processed_frames),
                "frames_with_pose": frames_with_pose,
                "frames_pose_por_recorte": cuadros_por_recorte,
                # ADR-036: los porcentajes de detección y de cuadros válidos se calculan sobre el tramo del corredor.
                "frames_pose_por_zoom": cuadros_por_zoom,
                "detecciones_descartadas_otra_persona": detecciones_descartadas,
                "frames_fuera_de_tramo": cuadros_fuera_tramo,
                "tramo_corredor": zc.resumen(plan, fps, len(processed_frames), frames_with_pose),
                "verificacion_factor": verificacion_factor,
                "detection_rate_pct": round((frames_with_pose / max(1, len(processed_frames))) * 100, 1),
                "valid_frames": frames_valid,
                "implausible_knees_dropped": implausible_dropped,
                "valid_rate_pct": round((frames_valid / max(1, len(processed_frames))) * 100, 1),
                "low_confidence": (frames_valid / max(1, len(processed_frames))) * 100 < MIN_VALID_RATE_PCT,
                "calidad_video": calidad_video,
                "calidad_datos": calidad_datos
            }

        # La prescripción sale del plan de corrección (sentido del error de cada hallazgo, ADR-027), no del sector
        # con menor puntaje: un alejamiento sin corrección técnica asociada no debe prescribir ejercicios.
        recomendaciones = generar_recomendaciones(ipt_eval, analisis_articular, video_info_resp, athlete_age)
        prescripcion = prescripcion_desde_plan(recomendaciones)
        ipt_eval["prescripcion_completa"] = prescripcion
        ipt_eval["drill_prescrito"] = prescripcion["ejercicios"][0]["nombre"] if prescripcion else None
        nivel_analisis = evaluar_nivel(cinematica, calidad_video, analisis_articular, ipt_eval["inputs_robustos"],
                                       frames_valid, video_info_resp["tramo_corredor"])

        return {
            "status": "success",
            "pose_track": {
                "version": 1, "landmark_count": 33, "width": width, "height": height,
                "fps": fps, "duration": duration_sec, "sample_stride": effective_stride,
                "sample_interval": round(effective_stride / fps, 5),
                "full_video": scan_full_video, "connections": SKELETON_CONNECTIONS,
                "frames": pose_frames
            } if include_pose else None,
            "video_info": video_info_resp,
            "summary_metrics": {
                "peak_knee_extension": peak_knee,
                "min_knee_flexion": min_knee,
                "peak_hip_extension": peak_hip,
                # Simetría por rango de movimiento con los rótulos izquierda/derecha de MediaPipe: no es fiable
                # en vista lateral (el modelo intercambia las piernas). Se conserva el dato crudo, marcado como
                # no válido; la simetría válida es la de pasos alternos en cinematica_eventos (ADR-023).
                "avg_symmetry_score": None,
                "symmetry_rom_rotulos_crudo": avg_symmetry,
                "symmetry_multiarticular": None,
                "min_symmetry_score": min_symmetry,
                "symmetry_method": sym["method"],
                "symmetry_valid": False,
                "symmetry_reason": "rotulos_izquierda_derecha_no_fiables_en_vista_lateral",
                "left_knee_rom": sym["left_rom"],
                "right_knee_rom": sym["right_rom"],
                "instant_symmetry_mean": instant_symmetry_mean,
                "total_anomalies": len(anomalies),
                "total_praises": len(praises)
            },
            "ipt_evaluation": ipt_eval,
            "analisis_articular": {**analisis_articular, "simetria_fiable": False,
                                   "nota_simetria": "Rangos por pierna según los rótulos de MediaPipe, que intercambia "
                                                    "las piernas en vista lateral: la simetría no es fiable."},
            "recomendaciones": recomendaciones,
            "analisis_zancadas": _zancadas,
            "cinematica_eventos": cinematica,
            "nivel_analisis": nivel_analisis,
            "ai_evaluations": {
                "praises": praises,
                "anomalies": anomalies
            },
            "preview_frames": preview_frames,
            "processed_frames": processed_frames
        }

    except HTTPException:
        raise
    except Exception:
        # El detalle queda en el registro del servicio; al cliente no se le exponen rutas ni trazas.
        logger.exception("Fallo inesperado procesando video")
        raise HTTPException(status_code=500, detail="Error interno procesando el video.")
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass
