/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Interfaz de Captura en Vivo con Calibrador de Terreno y Telemetría Biomecánica
 * =========================================================================================
 */

import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Camera,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  FileText,
  FileVideo,
  Flame,
  FolderOpen,
  Gauge,
  Layers,
  Maximize2,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  StopCircle,
  SwitchCamera,
  Target,
  ThumbsUp,
  UploadCloud,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layout, PageHeader } from '../components/UI.jsx';
import api from '../services/api.js';
import { AnimatePresence } from 'framer-motion';
import { EASE_OUT, SteppedProgress, motion } from '../components/Motion.jsx';
import { createRequestId } from '../services/requestId.js';
import { uploadVideo } from '../services/videoUpload.js';
import { validateVideoFile } from '../services/videoValidation.js';

const MAX_RECORD_SECONDS = 120;
const RECORDER_TYPES = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

const ESTADO_PASO = {
  dentro_de_referencia: { texto: 'En rango', color: '#4ADE80' },
  dentro_del_error_del_metodo: { texto: 'Dentro del error', color: '#FBBF24' },
  dentro_de_la_variabilidad_entre_pasos: { texto: 'No confirmada por los pasos', color: '#FBBF24' },
  alteracion: { texto: 'Alteración', color: '#FF5A1F' },
  no_comparable: { texto: 'No comparable', color: '#8A93A0' },
  insuficiente: { texto: 'Pocos pasos', color: '#8A93A0' }
};
const fmtNum = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');

/** Estadística por paso medida en el video, con su referencia publicada y el motivo si no se compara. */
function EstadisticaPorPaso({ cinematica }) {
  const vars = cinematica.variables || {};
  const comp = cinematica.comparacion || {};
  const avisos = [
    cinematica.motivo,
    cinematica.es_sprint && !cinematica.es_sprint.es_sprint ? cinematica.es_sprint.motivo : null,
    cinematica.regularidad && !cinematica.regularidad.regular ? (cinematica.regularidad.motivos || []).join(' ') : null,
    cinematica.apoyo_estable && !cinematica.apoyo_estable.estable ? cinematica.apoyo_estable.motivo : null
  ].filter(Boolean);
  const filas = Object.entries(comp);
  return (
    <div style={{ background: '#15171A', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '18px', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <strong style={{ fontSize: '13px', color: '#4D9BFF', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Estadística por paso</strong>
        <span style={{ fontSize: '11px', color: '#A1A8B3' }}>
          {cinematica.conteo_pasos ?? 0} contactos · {fmtNum(cinematica.fs_muestreo, 0)} cuadros/s reales
          {cinematica.es_sprint?.frecuencia_paso_hz ? ` · ${fmtNum(cinematica.es_sprint.frecuencia_paso_hz, 2)} pasos/s` : ''}
        </span>
      </div>
      {avisos.length > 0 && (
        <div role="note" style={{ fontSize: '12px', color: '#FBBF24', background: 'rgba(251, 191, 36, 0.08)', borderRadius: '10px', padding: '8px 10px', marginBottom: '10px', lineHeight: 1.45 }}>
          {avisos.map((a, i) => <p key={i} style={{ margin: i ? '6px 0 0' : 0 }}>{a}</p>)}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {filas.map(([clave, c]) => {
          const v = vars[clave] || {};
          const est = ESTADO_PASO[c.estado] || ESTADO_PASO.no_comparable;
          const ref = c.referencia || {};
          return (
            <div key={clave} style={{ background: 'rgba(0, 0, 0, 0.3)', borderRadius: '10px', padding: '8px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px' }}>
                <span style={{ color: '#F2F4F7', fontWeight: 700 }}>{c.etiqueta}</span>
                <span style={{ color: est.color, fontWeight: 700, whiteSpace: 'nowrap' }}>{est.texto}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11px', color: '#A1A8B3', marginTop: '2px', flexWrap: 'wrap' }}>
                <span>
                  {v.n ? `${fmtNum(v.media_global ?? v.media, clave.endsWith('_s') || clave.endsWith('_hz') ? 2 : 1)}${v.de != null ? ` ± ${fmtNum(v.de, clave.endsWith('_s') || clave.endsWith('_hz') ? 2 : 1)}` : ''} ${c.unidad} · n ${v.n}${v.cv_pct != null ? ` · CV ${fmtNum(v.cv_pct, 0)} %` : ''}` : 'Sin medición'}
                </span>
                <span>Ref. {ref.media} ± {ref.de} {c.unidad}{typeof c.z === 'number' ? ` · z ${c.z > 0 ? '+' : ''}${fmtNum(c.z, 1)}` : ''}</span>
              </div>
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: '11px', color: '#8A93A0', margin: '10px 0 0', lineHeight: 1.45 }}>
        Referencia: velocistas adultos varones a máxima velocidad, video 2D (Miyashiro et al., 2019). Con una cámara no se
        distingue la pierna izquierda de la derecha: la simetría compara pasos alternos (pierna A y B).
      </p>
    </div>
  );
}

export default function LiveCapture() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const streamRef = useRef(null);
  const lastRecordingRef = useRef(null);

  // Estados de cámara y sensores
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' o 'user'
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Inclinación real del dispositivo (null mientras no llegue ninguna lectura del sensor)
  const [orientation, setOrientation] = useState(null);
  const isLevel = orientation ? Math.abs(orientation.roll) < 2.5 : null;

  // Cámara y subida de la grabación a la cola de análisis
  const [cameraError, setCameraError] = useState('');
  const [captureError, setCaptureError] = useState('');
  const [uploadState, setUploadState] = useState({ status: 'idle', percent: 0, message: '' });

  // Atleta seleccionado para la toma desde la base de datos
  const [athletesList, setAthletesList] = useState([]);
  const [athleteLoadError, setAthleteLoadError] = useState('');
  const [selectedAthleteId, setSelectedAthleteId] = useState('');
  const [selectedAthlete, setSelectedAthlete] = useState('Seleccionar atleta');
  const [countdown, setCountdown] = useState(null); // null | 3 | 2 | 1 | '¡YA!'
  const [isUploadingToCv, setIsUploadingToCv] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  useEffect(() => {
    async function fetchAthletes() {
      try {
        const athletes = await api.athletes.getAll();
        setAthletesList(athletes || []);
        if (athletes && athletes.length > 0) {
          setSelectedAthleteId(athletes[0].id);
          setSelectedAthlete(athletes[0].name);
        }
      } catch (e) {
        setAthletesList([]);
        setSelectedAthleteId('');
        setSelectedAthlete('Seleccionar atleta');
        setAthleteLoadError(e.message || 'No se pudieron cargar tus atletas.');
      }
    }
    fetchAthletes();
  }, []);

  const startCountdownAndRecord = () => {
    setCaptureError('');
    if (!selectedAthleteId) {
      setCaptureError('Selecciona un atleta antes de iniciar la captura.');
      return;
    }
    if (!consentOk) {
      setCaptureError('Este atleta no tiene consentimiento registrado. Regístralo en Mis atletas antes de grabar.');
      return;
    }
    if (!cameraActive || !streamRef.current) {
      setCaptureError('Primero activa la cámara.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setCaptureError('Este navegador no puede grabar desde la vista previa. Usa "Grabar o subir carrera" con la cámara nativa.');
      return;
    }

    const audioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext) ? new (window.AudioContext || window.webkitAudioContext)() : null;
    const playBeep = (freq, dur) => {
      if (!audioCtx) return;
      try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.value = freq;
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
        osc.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    };

    setCountdown(3);
    playBeep(440, 0.12);

    let sec = 3;
    const interval = setInterval(() => {
      sec--;
      if (sec > 0) {
        setCountdown(sec);
        playBeep(440, 0.12);
      } else if (sec === 0) {
        setCountdown('¡YA!');
        playBeep(880, 0.3);
        clearInterval(interval);
        setTimeout(() => {
          setCountdown(null);
          startActualMediaRecording();
        }, 600);
      }
    }, 1000);
  };

  const startActualMediaRecording = () => {
    const stream = streamRef.current;
    if (!stream) { setCaptureError('La cámara se apagó antes de empezar. Actívala de nuevo.'); return; }
    try {
      const mime = RECORDER_TYPES.find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const athleteId = selectedAthleteId;
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onerror = () => setCaptureError('La grabación falló. Vuelve a intentarlo.');
      recorder.onstop = () => {
        const type = (recorder.mimeType || recordedChunksRef.current[0]?.type || 'video/webm').split(';')[0];
        const blob = new Blob(recordedChunksRef.current, { type });
        recordedChunksRef.current = [];
        if (!blob.size) { setCaptureError('La grabación quedó vacía. Vuelve a intentarlo.'); return; }
        const file = new File([blob], 'pasada-' + Date.now() + (type.includes('mp4') ? '.mp4' : '.webm'), { type });
        const check = validateVideoFile(file);
        if (!check.ok) { setCaptureError(check.error); return; }
        lastRecordingRef.current = { file, requestId: createRequestId(), athleteId };
        uploadRecording();
      };
      recorder.start(500);
      mediaRecorderRef.current = recorder;
      setUploadState({ status: 'idle', percent: 0, message: '' });
      setIsRecording(true);
    } catch (err) {
      console.warn('Error iniciando MediaRecorder:', err);
      setCaptureError('Este dispositivo no pudo iniciar la grabación. Usa "Grabar o subir carrera" con la cámara nativa.');
    }
  };

  // Sube la última grabación a la misma cola que usa "Grabar o subir carrera".
  // El requestId se conserva al reintentar, así la API no duplica el video.
  const uploadRecording = async () => {
    const pending = lastRecordingRef.current;
    if (!pending) return;
    setUploadState({ status: 'uploading', percent: 0, message: '' });
    try {
      const saved = await uploadVideo({
        query: 'requestId=' + pending.requestId + '&filename=' + encodeURIComponent(pending.file.name) + '&athleteId=' + encodeURIComponent(pending.athleteId),
        file: pending.file,
        onProgress: (sent, total) => setUploadState(prev => ({ ...prev, percent: total ? Math.min(100, Math.round(sent / total * 100)) : 0 }))
      });
      lastRecordingRef.current = null;
      setUploadState({
        status: 'done', percent: 100, sessionId: saved.sessionId,
        message: saved.status === 'completed'
          ? 'Este video ya estaba analizado; no se duplicó.'
          : 'Video guardado y en cola. MediaPipe lo analiza en segundo plano; puedes grabar otra pasada.'
      });
    } catch (err) {
      setUploadState({ status: 'error', percent: 0, message: err.message || 'No se pudo subir el video.' });
    }
  };

  // Modo de operación: 'camera' o 'video_upload'
  const [activeTab, setActiveTab] = useState('camera'); // 'camera' | 'video_upload'
  const [selectedVideoFile, setSelectedVideoFile] = useState(null);
  const [slowMotionFactor, setSlowMotionFactor] = useState('1'); // cámara lenta guardada a 30 cuadros/s (ADR-023)
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [videoProcessingStep, setVideoProcessingStep] = useState('');
  const [realAnalysisData, setRealAnalysisData] = useState(null);
  const [previewFrameIndex, setPreviewFrameIndex] = useState(0);
  const [videoError, setVideoError] = useState(null);
  // Estado real del servicio de visión: 'checking' | 'ok' | 'down'
  const [cvHealth, setCvHealth] = useState('checking');

  useEffect(() => {
    if (activeTab !== 'video_upload') return;
    let alive = true;
    setCvHealth('checking');
    fetch((import.meta.env.VITE_API_BASE || '') + '/api/cv/health', { cache: 'no-store' })
      .then(r => { if (alive) setCvHealth(r.ok ? 'ok' : 'down'); })
      .catch(() => { if (alive) setCvHealth('down'); });
    return () => { alive = false; };
  }, [activeTab]);

  // Guardar = subir el MISMO archivo a la cola de análisis (ADR-020): queda el video para verlo y revisarlo, y la sesión
  // recibe el análisis completo (medición por paso, fallas, plan de corrección y seguimiento, ADR-027). Antes se
  // guardaban solo el IPT y las métricas resumidas, y la sesión quedaba sin hallazgos ni ejercicios.
  // El requestId se conserva para el mismo archivo: un reintento no duplica la sesión.
  const [saveState, setSaveState] = useState({ status: 'idle', percent: 0, message: '' });
  const saveRequestRef = useRef(null);
  const handleSaveRealSession = async () => {
    if (!realAnalysisData || !selectedAthleteId || !selectedVideoFile || saveState.status === 'uploading') return;
    if (saveRequestRef.current?.file !== selectedVideoFile) {
      saveRequestRef.current = { file: selectedVideoFile, id: createRequestId() };
    }
    setSaveState({ status: 'uploading', percent: 0, message: '' });
    try {
      const saved = await uploadVideo({
        query: 'requestId=' + saveRequestRef.current.id + '&filename=' + encodeURIComponent(selectedVideoFile.name)
          + '&athleteId=' + encodeURIComponent(selectedAthleteId) + '&slowMotion=' + encodeURIComponent(slowMotionFactor),
        file: selectedVideoFile,
        onProgress: (sent, total) => setSaveState(prev => ({ ...prev, percent: total ? Math.min(100, Math.round(sent / total * 100)) : 0 }))
      });
      setSaveState({
        status: 'done', percent: 100, sessionId: saved.sessionId,
        message: saved.status === 'completed'
          ? 'Este video ya estaba guardado y analizado; no se duplicó.'
          : 'Video guardado en la ficha del atleta. El análisis completo, con fallas y ejercicios, aparece en Sesiones en unos minutos.'
      });
    } catch (err) {
      setSaveState({ status: 'error', percent: 0, message: err.message || 'No se pudo guardar el video.' });
    }
  };

  const handleProcessVideoUpload = async (useSample = false) => {
    setIsProcessingVideo(true);
    setVideoError(null);
    setVideoProcessingStep('1/1: Enviando el video y esperando el análisis de MediaPipe…');

    try {
      const apiUrl = '/api/cv/process-video';

      const formData = new FormData();
      if (!selectedVideoFile) {
        if (!(useSample && import.meta.env.VITE_ENABLE_DEMO === 'true')) {
          throw new Error('Selecciona un video real del atleta. El video de muestra está deshabilitado.');
        }
        formData.append('use_sample', 'true');
      } else {
        formData.append('file', selectedVideoFile);
        formData.append('use_sample', 'false');
      }
      // Recorrido completo cuadro a cuadro: la medición por paso necesita 60 o más cuadros/s reales (ADR-023).
      formData.append('sample_stride', '1');
      formData.append('scan_full_video', 'true');
      formData.append('max_samples', '4500');
      if (Number(slowMotionFactor) > 1) formData.append('factor_camara_lenta', slowMotionFactor);

      // El servicio de visión se alcanza a través de la API, que exige sesión iniciada.
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + (localStorage.getItem('metahub_token') || '') },
        body: formData
      });

      if (response.ok) {
        const result = await response.json();
        setRealAnalysisData(result);
        setPreviewFrameIndex(0);
        return;
      }
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error || failure.detail || `El servicio de visión respondió con error (HTTP ${response.status}).`);
    } catch (err) {
      // Los datos de ejemplo solo se muestran en modo demostración (ADR-018): nunca como si fueran un análisis real.
      if (import.meta.env.VITE_ENABLE_DEMO === 'true') try {
        console.warn('Modo demostración: se muestran datos de análisis de ejemplo.', err);
        const fallbackResp = await fetch('/sample_analysis_result.json');
        if (fallbackResp.ok) {
          const fallbackData = await fallbackResp.json();
          setRealAnalysisData(fallbackData);
          setPreviewFrameIndex(0);
          return;
        }
      } catch (e2) { }

      setVideoError(err.message || 'No se pudo conectar con el servicio de visión.');
    } finally {
      setIsProcessingVideo(false);
    }
  };

  const handleDownloadRealDataJson = () => {
    if (!realAnalysisData) return;
    const blob = new Blob([JSON.stringify(realAnalysisData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `metahub_mediapipe_real_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Iniciar / detener cámara real
  const startCamera = async () => {
    setCameraError('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('La cámara en vivo requiere HTTPS o localhost. Usa "Grabar o subir carrera" con la cámara nativa del celular.');
      return;
    }
    // iOS solo entrega el giroscopio si se pide permiso durante un toque del usuario.
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        await DeviceOrientationEvent.requestPermission();
      }
    } catch { /* sin permiso: la pantalla indica que no hay lectura de inclinación */ }
    try {
      streamRef.current?.getTracks().forEach(track => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err) {
      streamRef.current = null;
      setCameraActive(false);
      setCameraError(err?.name === 'NotAllowedError' ? 'Permiso de cámara denegado. Habilítalo para este sitio en el navegador.'
        : err?.name === 'NotFoundError' ? 'No se encontró una cámara en este dispositivo.'
        : 'No fue posible abrir la cámara. Puede estar ocupada por otra aplicación.');
    }
  };

  const stopCamera = () => {
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setIsRecording(false);
  };

  // Apagar la cámara al salir de la pantalla o al pasar a la pestaña de subida.
  useEffect(() => () => {
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);
  useEffect(() => { if (activeTab !== 'camera' && cameraActive) stopCamera(); }, [activeTab]);

  // Inclinación del dispositivo (giroscopio). En horizontal la rotación relevante es beta.
  useEffect(() => {
    const handleOrientation = (e) => {
      if (e.beta === null || e.gamma === null) return;
      const angle = (window.screen?.orientation?.angle ?? window.orientation ?? 0);
      const roll = angle === 90 ? -e.beta : (angle === 270 || angle === -90) ? e.beta : e.gamma;
      setOrientation({ pitch: Number(e.beta.toFixed(1)), roll: Number(roll.toFixed(1)) });
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, []);

  // Temporizador de grabación con tope de duración
  useEffect(() => {
    let timer;
    if (isRecording) {
      timer = setInterval(() => setRecordSeconds(prev => prev + 1), 1000);
    } else {
      setRecordSeconds(0);
    }
    return () => clearInterval(timer);
  }, [isRecording]);
  useEffect(() => { if (isRecording && recordSeconds >= MAX_RECORD_SECONDS) handleFinishRecording(); }, [recordSeconds, isRecording]);

  // Guías de encuadre y horizonte sobre la cámara. No se dibuja ningún esqueleto:
  // la detección corporal la hace MediaPipe en el servidor, después de subir el video.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const tone = isLevel === null ? 'rgba(148, 163, 184, 0.6)' : isLevel ? '#34D399' : '#FF6B6B';

      ctx.save();
      ctx.strokeStyle = 'rgba(77, 155, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(w * 0.2, 0); ctx.lineTo(w * 0.2, h);
      ctx.moveTo(w * 0.8, 0); ctx.lineTo(w * 0.8, h);
      ctx.stroke();
      ctx.strokeStyle = isLevel === null ? 'rgba(148, 163, 184, 0.35)' : isLevel ? 'rgba(52, 211, 153, 0.4)' : 'rgba(255, 107, 107, 0.4)';
      ctx.strokeRect(w * 0.22, h * 0.12, w * 0.56, h * 0.76);
      ctx.restore();

      ctx.save();
      const horizonY = h * 0.5;
      const tiltOffset = (orientation?.roll || 0) * 4;
      ctx.strokeStyle = tone;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, horizonY - tiltOffset);
      ctx.lineTo(w * 0.35, horizonY - tiltOffset);
      ctx.moveTo(w * 0.65, horizonY + tiltOffset);
      ctx.lineTo(w * 0.9, horizonY + tiltOffset);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.5, horizonY, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [isLevel, orientation, cameraActive, activeTab]);

    const toggleFacingMode = () => {
      setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
    };
    // Con la cámara encendida, cambiar de cámara la vuelve a abrir.
    useEffect(() => { if (cameraActive && !isRecording) startCamera(); }, [facingMode]);

    const handleFinishRecording = () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop();
      setIsRecording(false);
    };

    const selectedAthleteRow = athletesList.find(a => String(a.id) === String(selectedAthleteId));
    const consentOk = Boolean(selectedAthleteRow?.consent);

    return (
      <Layout>
      {athleteLoadError && <p role="alert">{athleteLoadError}</p>}
        <div className="mh-lab" data-theme="dark">

          {/* Cabecera Superior */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <button
              onClick={() => navigate('/capture')}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                borderRadius: '12px',
                padding: '8px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={16} />
              <span>Volver</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                background: isLevel === null ? 'rgba(148, 163, 184, 0.15)' : isLevel ? 'rgba(52, 211, 153, 0.15)' : 'rgba(255, 107, 107, 0.15)',
                color: isLevel === null ? '#A1A8B3' : isLevel ? '#34D399' : '#FF6B6B',
                border: `1px solid ${isLevel === null ? 'rgba(148, 163, 184, 0.3)' : isLevel ? 'rgba(52, 211, 153, 0.3)' : 'rgba(255, 107, 107, 0.3)'}`,
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: '800',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <Compass size={14} />
                <span>{isLevel === null ? 'SIN LECTURA DE INCLINACIÓN' : isLevel ? 'CELULAR NIVELADO ✓' : `AJUSTAR INCLINACIÓN (${orientation.roll}°)`}</span>
              </span>

              <span style={{
                background: 'rgba(77, 155, 255, 0.15)',
                color: '#4D9BFF',
                border: '1px solid rgba(77, 155, 255, 0.3)',
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: '800',
                fontFamily: 'monospace'
              }}>
                {isRecording ? `● GRABANDO ${recordSeconds}s / ${MAX_RECORD_SECONDS}s` : cameraActive ? 'CÁMARA ACTIVA' : 'CÁMARA APAGADA'}
              </span>
            </div>
          </div>

          {/* SELECTOR DE MODO: CÁMARA EN VIVO vs SUBIR VIDEO REAL (MEDIAPIPE) */}
          <div style={{
            display: 'flex',
            background: '#15171A',
            padding: '6px',
            borderRadius: '16px',
            gap: '8px',
            marginBottom: '16px',
            border: '1px solid rgba(255, 255, 255, 0.08)'
          }}>
            <button
              onClick={() => setActiveTab('camera')}
              style={{
                flex: 1,
                minHeight: '42px', padding: '6px 10px', lineHeight: 1.2,
                background: activeTab === 'camera' ? '#FF5A1F' : 'transparent',
                color: activeTab === 'camera' ? '#050607' : '#A1A8B3',
                border: 'none',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: activeTab === 'camera' ? 'none' : 'none',
              }}
            >
              <Camera size={18} />
              <span>Cámara</span>
            </button>

            <button
              onClick={() => setActiveTab('video_upload')}
              style={{
                flex: 1,
                minHeight: '42px', padding: '6px 10px', lineHeight: 1.2,
                background: activeTab === 'video_upload' ? '#FF5A1F' : 'transparent',
                color: activeTab === 'video_upload' ? '#050607' : '#A1A8B3',
                border: 'none',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: activeTab === 'video_upload' ? 'none' : 'none',
              }}
            >
              <FileVideo size={18} />
              <span>Subir video</span>
            </button>
          </div>

          {activeTab === 'camera' ? (
            <>
              {/* CONTENEDOR DEL VISOR DE CÁMARA & CALIBRADOR (VIEWFINDER) */}
              <div style={{
                position: 'relative',
                width: '100%',
                height: '520px',
                background: '#000000',
                borderRadius: '24px',
                overflow: 'hidden',
                border: '1px solid rgba(77, 155, 255, 0.3)',
                boxShadow: 'none',
                marginBottom: '16px'
              }}>

                {/* Feed de Video Real */}
                <video
                  ref={videoRef}
                  playsInline
                  autoPlay
                  muted
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover'
                  }}
                />

                {/* Canvas de Procesamiento Articular y Calibración en Vivo */}
                <canvas
                  ref={canvasRef}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    zIndex: 10
                  }}
                />

                {/* OVERLAY DE CUENTA REGRESIVA (3, 2, 1, ¡YA!) */}
                <AnimatePresence>{countdown !== null && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.75)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 50,
                    backdropFilter: 'blur(10px)'
                  }}>
                    <span style={{ fontSize: '14px', fontWeight: '800', color: '#4D9BFF', textTransform: 'uppercase', letterSpacing: '2px', marginBottom: '8px' }}>
                      INICIANDO CAPTURA EN PISTA
                    </span>
                    <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={String(countdown)}
                      initial={{ opacity: 0, scale: 0.55 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.35 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                      style={{ display: 'inline-block', fontSize: '88px', fontWeight: '900', color: countdown === '¡YA!' ? '#FF5A1F' : '#ffffff', fontFamily: "'Barlow Condensed', sans-serif", }}>
                      {countdown}
                    </motion.span>
                    </AnimatePresence>
                    <span style={{ fontSize: '13px', color: '#D5DAE1', marginTop: '12px' }}>
                      Atleta a registrar: <strong style={{ color: '#FF5A1F' }}>{selectedAthlete}</strong>
                    </span>
                  </motion.div>
                )}</AnimatePresence>

                {/* Overlay de Estado en Vivo (Top Inside) */}
                <div style={{
                  position: 'absolute',
                  top: '16px',
                  left: '16px',
                  right: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  zIndex: 20
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <select
                      value={selectedAthleteId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedAthleteId(id);
                        const ath = athletesList.find(a => String(a.id) === String(id));
                        if (ath) setSelectedAthlete(ath.name);
                      }}
                      style={{
                        background: '#0C0D0F',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        color: 'white',
                        padding: '6px 12px',
                        borderRadius: '10px',
                        fontSize: '12px',
                        fontWeight: '700',
                        backdropFilter: 'blur(8px)',
                        outline: 'none'
                      }}
                    >
                      {athletesList.length > 0 ? (
                        athletesList.map(a => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.category || 'Atleta'})
                          </option>
                        ))
                      ) : (
                        <option value="">Sin atletas registrados</option>
                      )}
                    </select>

                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={toggleFacingMode}
                      title="Cambiar Cámara (Frontal / Trasera)"
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: '#0C0D0F',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        backdropFilter: 'blur(8px)'
                      }}
                    >
                      <SwitchCamera size={18} />
                    </button>
                  </div>
                </div>

                {/* CÁMARA APAGADA: activarla con un toque (también pide el giroscopio en iOS) */}
                {!cameraActive && (
                  <div style={{ position: 'absolute', inset: 0, zIndex: 15, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '24px', textAlign: 'center', color: '#D5DAE1' }}>
                    <Camera size={40} color="#4D9BFF" />
                    <strong style={{ color: 'white', fontSize: '15px' }}>Encuadra la pasada con la cámara del dispositivo</strong>
                    <span style={{ fontSize: '12px', maxWidth: '420px', lineHeight: 1.5 }}>
                      Al detener la grabación, el video se guarda en la ficha del atleta y MediaPipe lo analiza en el servidor.
                    </span>
                    <button type="button" onClick={startCamera} className="primary-button" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Camera size={17} /> Activar cámara
                    </button>
                    {cameraError && <p role="alert" style={{ margin: 0, fontSize: '12px' }}>{cameraError}</p>}
                  </div>
                )}

                {/* ESTADO REAL DE LA SUBIDA DE LA ÚLTIMA GRABACIÓN */}
                {(captureError || uploadState.status !== 'idle') && (
                  <div role="status" aria-live="polite" style={{
                    position: 'absolute', bottom: '80px', left: '16px', right: '16px', zIndex: 20,
                    background: '#0C0D0F', backdropFilter: 'blur(16px)',
                    border: `1px solid ${captureError || uploadState.status === 'error' ? 'rgba(255, 107, 107, 0.5)' : 'rgba(255, 90, 31, 0.35)'}`,
                    borderRadius: '16px', padding: '12px 16px', color: '#e2e8f0', fontSize: '12px', display: 'grid', gap: '8px'
                  }}>
                    {captureError && <span style={{ color: '#FF8A8A' }}>{captureError}</span>}
                    {uploadState.status === 'uploading' && <>
                      <span><UploadCloud size={14} style={{ verticalAlign: '-2px' }} /> Subiendo la grabación… {uploadState.percent}%</span>
                      <div className="mh-upload-bar" role="progressbar" aria-label="Progreso de la subida" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadState.percent}>
                        <motion.span className="mh-upload-bar-fill" initial={{ scaleX: 0 }} animate={{ scaleX: uploadState.percent / 100 }} transition={{ duration: 0.25, ease: 'easeOut' }} />
                      </div>
                    </>}
                    {uploadState.status === 'done' && <span style={{ color: '#6ee7b7' }}>
                      <CheckCircle2 size={14} style={{ verticalAlign: '-2px' }} /> {uploadState.message}{uploadState.sessionId ? ` Sesión #${uploadState.sessionId}.` : ''}{' '}
                      <button type="button" onClick={() => navigate('/capture')} style={{ background: 'none', border: 'none', color: '#4D9BFF', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>Ver el avance del análisis</button>
                    </span>}
                    {uploadState.status === 'error' && <span style={{ color: '#FF8A8A', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      {uploadState.message}
                      <button type="button" onClick={uploadRecording} className="secondary-button" style={{ padding: '4px 10px', fontSize: '11px' }}>
                        <RefreshCw size={13} /> Reintentar subida
                      </button>
                    </span>}
                  </div>
                )}

                {/* BARRA INFERIOR DE DISPARO Y GRABACIÓN */}
                <div style={{
                  position: 'absolute',
                  bottom: '16px',
                  left: '16px',
                  right: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '16px',
                  zIndex: 20
                }}>
                  {!isRecording ? (
                    <button
                      onClick={startCountdownAndRecord}
                      disabled={countdown !== null || !cameraActive || uploadState.status === 'uploading'}
                      style={{
                        height: '52px',
                        padding: '0 28px',
                        background: countdown !== null || !cameraActive || uploadState.status === 'uploading' ? '#475569' : '#FF5A1F',
                        color: 'white',
                        border: 'none',
                        borderRadius: '26px',
                        fontSize: '13px',
                        fontWeight: '800',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        boxShadow: 'none',
                        cursor: countdown !== null || !cameraActive || uploadState.status === 'uploading' ? 'not-allowed' : 'pointer'
                      }}
                    >
                      <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: 'white' }}></div>
                      <span>{countdown !== null ? `INICIANDO EN ${countdown}...` : uploadState.status === 'uploading' ? 'SUBIENDO GRABACIÓN…' : 'INICIAR CAPTURA DE PASADA (3s)'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleFinishRecording}
                      style={{
                        height: '52px',
                        padding: '0 28px',
                        background: '#FF5A1F',
                        color: '#050607',
                        border: 'none',
                        borderRadius: '26px',
                        fontSize: '13px',
                        fontWeight: '800',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        boxShadow: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <StopCircle size={20} />
                      <span>DETENER Y ENVIAR AL ANÁLISIS ({recordSeconds}s)</span>
                    </button>
                  )}
                </div>

              </div>

              {/* Ficha explicativa del Calibrador y Guía de Terreno */}
              <div style={{
                background: '#15171A',
                backdropFilter: 'blur(14px)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '18px',
                padding: '16px 20px',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '16px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#FF5A1F', marginBottom: '4px' }}>
                    <Compass size={16} />
                    <strong style={{ fontSize: '12px' }}>1. Nivelación de Horizonte</strong>
                  </div>
                  <p style={{ fontSize: '11px', color: '#A1A8B3', margin: 0, lineHeight: 1.4 }}>
                    El giroscopio del celular indica si la cámara está nivelada. Ubícala perpendicular al carril para evitar distorsión de perspectiva en la cinemática 2D.
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#4D9BFF', marginBottom: '4px' }}>
                    <Layers size={16} />
                    <strong style={{ fontSize: '12px' }}>2. Distancia Focal Óptima</strong>
                  </div>
                  <p style={{ fontSize: '11px', color: '#A1A8B3', margin: 0, lineHeight: 1.4 }}>
                    Ubica el trípode o tu posición a 4 metros de la recta de carrera para encuadrar la zancada completa de despegue y recobro.
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#FBBF24', marginBottom: '4px' }}>
                    <Sparkles size={16} />
                    <strong style={{ fontSize: '12px' }}>3. Análisis en el servidor</strong>
                  </div>
                  <p style={{ fontSize: '11px', color: '#A1A8B3', margin: 0, lineHeight: 1.4 }}>
                    Al detener, el video entra a la cola y MediaPipe calcula los ángulos de rodilla (cadera-rodilla-tobillo) con <code>atan2</code>. Durante la grabación no se muestran ángulos.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Banner de Estado del Microservicio Python */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(77, 155, 255, 0.1)',
                border: '1px solid rgba(77, 155, 255, 0.25)',
                borderRadius: '16px',
                padding: '12px 18px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    background: cvHealth === 'ok' ? '#34D399' : cvHealth === 'checking' ? '#A1A8B3' : '#FF6B6B',
                    boxShadow: cvHealth === 'ok' ? 'none' : 'none'
                  }}></span>
                  <div>
                    <strong style={{ fontSize: '13px', color: '#4D9BFF', display: 'block' }}>Servicio de visión (MediaPipe)</strong>
                    <span style={{ fontSize: '11px', color: '#A1A8B3' }}>FastAPI + OpenCV + BlazePose, a través de la API</span>
                  </div>
                </div>
                <span style={{
                  background: cvHealth === 'ok' ? 'rgba(52, 211, 153, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                  color: cvHealth === 'ok' ? '#34D399' : cvHealth === 'checking' ? '#A1A8B3' : '#FF6B6B',
                  border: `1px solid ${cvHealth === 'ok' ? 'rgba(52, 211, 153, 0.3)' : 'rgba(148, 163, 184, 0.3)'}`,
                  padding: '4px 10px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontWeight: '800'
                }}>{cvHealth === 'ok' ? 'DISPONIBLE ✓' : cvHealth === 'checking' ? 'COMPROBANDO…' : 'NO DISPONIBLE'}</span>
              </div>

              {/* Dropzone / Carga de Video */}
              <div style={{
                background: '#15171A',
                border: '2px dashed rgba(77, 155, 255, 0.35)',
                borderRadius: '20px',
                padding: '24px',
                textAlign: 'center'
              }}>
                <div style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '16px',
                  background: 'rgba(77, 155, 255, 0.15)',
                  border: '1px solid rgba(77, 155, 255, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '12px',
                  color: '#4D9BFF'
                }}>
                  <UploadCloud size={28} />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: '16px', color: 'white' }}>Cargar Video de Carrera de Velocidad</h3>
                <p style={{ margin: '0 auto 16px', fontSize: '12px', color: '#A1A8B3', maxWidth: '460px', lineHeight: 1.4 }}>
                  Sube un video lateral del atleta (.mp4, .webm o .mov). Lo analizas aquí y, si sirve, lo guardas con su análisis completo en la ficha del atleta.
                </p>

                <input
                  type="file"
                  id="realVideoInputReact"
                  accept="video/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setSelectedVideoFile(e.target.files[0]);
                      // El resultado anterior es de otro archivo: no debe guardarse junto al nuevo.
                      setRealAnalysisData(null);
                      setSaveState({ status: 'idle', percent: 0, message: '' });
                    }
                  }}
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '380px', margin: '0 auto' }}>
                  <button
                    onClick={() => document.getElementById('realVideoInputReact').click()}
                    style={{
                      height: '42px',
                      background: 'rgba(255, 255, 255, 0.08)',
                      border: '1px solid rgba(255, 255, 255, 0.18)',
                      color: 'white',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    <FolderOpen size={16} />
                    <span>{selectedVideoFile ? `Archivo: ${selectedVideoFile.name}` : 'Seleccionar Video de tu Dispositivo'}</span>
                  </button>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#A1A8B3', textAlign: 'left' }}>
                    Velocidad del video
                    <select
                      value={slowMotionFactor}
                      onChange={e => { setSlowMotionFactor(e.target.value); setRealAnalysisData(null); setSaveState({ status: 'idle', percent: 0, message: '' }); }}
                      style={{ height: '40px', borderRadius: '12px', background: '#15171A', color: 'white', border: '1px solid rgba(255, 255, 255, 0.18)', padding: '0 10px', fontSize: '12px' }}
                    >
                      <option value="1">Normal (video grabado a velocidad real)</option>
                      <option value="2">Cámara lenta ×2 (60 c/s)</option>
                      <option value="4">Cámara lenta ×4 (120 fps · iPhone «Cámara lenta»)</option>
                      <option value="8">Cámara lenta ×8 (240 c/s)</option>
                    </select>
                    <small style={{ color: '#A1A8B3', lineHeight: 1.4 }}>¿Lo grabaste en «Cámara lenta»? Elige el factor: en iPhone es ×4 con 120 fps y ×8 con 240 fps. Con «Normal» en un video lento no hay IPT.</small>
                  </label>

                  {selectedVideoFile && (
                    <button
                      onClick={() => handleProcessVideoUpload(false)}
                      disabled={isProcessingVideo}
                      style={{
                        height: '44px',
                        background: '#FF5A1F',
                        color: '#050607',
                        border: 'none',
                        borderRadius: '12px',
                        fontSize: '13px',
                        fontWeight: '800',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        boxShadow: 'none'
                      }}
                    >
                      <Play size={16} />
                      <span>Procesar Video Seleccionado con MediaPipe</span>
                    </button>
                  )}

                  {/* Video de muestra: solo en desarrollo (VITE_ENABLE_DEMO=true), nunca en operación real (ADR-018) */}
                  {import.meta.env.VITE_ENABLE_DEMO === 'true' && (
                  <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '2px 0' }}>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }}></div>
                    <span style={{ fontSize: '10px', color: '#8B939E', fontWeight: '800', textTransform: 'uppercase' }}>o prueba al instante</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.1)' }}></div>
                  </div>

                  <button
                    onClick={() => handleProcessVideoUpload(true)}
                    disabled={isProcessingVideo}
                    style={{
                      height: '44px',
                      background: '#FF5A1F',
                      color: '#050607',
                      border: 'none',
                      borderRadius: '12px',
                      fontSize: '13px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: 'none'
                    }}
                  >
                    <Zap size={16} />
                    <span>Analizar Video Real de Velocista (1-Click)</span>
                  </button>
                  </>
                  )}
                </div>
              </div>

              {/* Spinner de Carga */}
              <AnimatePresence>{isProcessingVideo && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} style={{
                  background: '#15171A',
                  border: '1px solid rgba(255, 90, 31, 0.4)',
                  borderRadius: '18px',
                  padding: '20px',
                  textAlign: 'center'
                }}>
                  <div style={{ color: 'white', marginBottom: '10px' }}>
                    <SteppedProgress text={videoProcessingStep} label="Avance del análisis del video" />
                  </div>
                  <p style={{ fontSize: '11px', color: '#A1A8B3', margin: 0, textAlign: 'left' }}>
                    Extrayendo fotogramas con OpenCV y detectando 33 puntos anatómicos en cada cuadro con BlazePose.
                  </p>
                </motion.div>
              )}</AnimatePresence>

              {/* Error si ocurre */}
              {videoError && (
                <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -5, 4, -2, 0] }} transition={{ duration: 0.3, x: { duration: 0.32 } }} style={{
                  background: 'rgba(255, 107, 107, 0.15)',
                  border: '1px solid #FF6B6B',
                  borderRadius: '14px',
                  padding: '12px 16px',
                  fontSize: '12px',
                  color: '#FF6B6B'
                }}>
                  {videoError}
                </motion.div>
              )}

              {/* CONTENEDOR DE RESULTADOS REALES */}
              {realAnalysisData && (
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Cuadro Resumen de Detección */}
                  <div style={{
                    background: '#15171A',
                    border: '1px solid rgba(255, 90, 31, 0.3)',
                    borderRadius: '18px',
                    padding: '16px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <div>
                        <span style={{ fontSize: '10px', fontWeight: '800', color: '#FF5A1F', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                          RESULTADOS MEDIAPIPE REALES
                        </span>
                        <h4 style={{ margin: '2px 0 0', fontSize: '15px', color: 'white' }}>{realAnalysisData.video_info.filename}</h4>
                      </div>
                      <button
                        onClick={handleDownloadRealDataJson}
                        style={{
                          background: 'rgba(77, 155, 255, 0.15)',
                          border: '1px solid rgba(77, 155, 255, 0.3)',
                          color: '#4D9BFF',
                          borderRadius: '10px',
                          padding: '6px 12px',
                          fontSize: '11px',
                          fontWeight: '800',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <Download size={14} />
                        <span>Descargar JSON</span>
                      </button>
                    </div>

                    {/* KPIs Reales */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', textAlign: 'center' }}>
                      <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px', padding: '10px 4px' }}>
                        <span style={{ fontSize: '10px', color: '#A1A8B3', display: 'block' }}>CUADROS CON POSE</span>
                        <strong style={{ fontSize: '16px', color: '#4D9BFF', fontFamily: 'monospace' }}>
                          {realAnalysisData.video_info.frames_with_pose} / {realAnalysisData.video_info.analyzed_frames}
                        </strong>
                      </div>
                      <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px', padding: '10px 4px' }}>
                        <span style={{ fontSize: '10px', color: '#A1A8B3', display: 'block' }}>PICO EXTENSIÓN</span>
                        <strong style={{ fontSize: '16px', color: '#FF5A1F', fontFamily: 'monospace' }}>
                          {fmtNum(realAnalysisData.summary_metrics?.peak_knee_extension, 1)}°
                        </strong>
                      </div>
                      <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px', padding: '10px 4px' }}>
                        <span style={{ fontSize: '10px', color: '#A1A8B3', display: 'block' }}>RITMO DE PASO</span>
                        <strong style={{ fontSize: '16px', color: '#FBBF24', fontFamily: 'monospace' }}>
                          {fmtNum(realAnalysisData.cinematica_eventos?.es_sprint?.frecuencia_paso_hz, 2)} /s
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* SELLO DE AUTORÍA Y METODOLOGÍA UCT */}
                  <div style={{
                    background: '#202328',
                    border: '1px solid rgba(77, 155, 255, 0.3)',
                    borderRadius: '16px',
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div>
                      <span style={{ fontSize: '10px', fontWeight: '800', color: '#FF5A1F', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        Metodología UCT · Modelo en 3 Fases
                      </span>
                      <h4 style={{ margin: '2px 0 0', fontSize: '14px', color: 'white', fontWeight: '800' }}>
                        Modelo Cinemático Arellano & Henríquez
                      </h4>
                      <span style={{ fontSize: '11px', color: '#A1A8B3' }}>
                        Tesis de Grado UCT · Profesor Guía: Dr. Marcos Lévano
                      </span>
                    </div>
                    <span style={{
                      background: 'rgba(77, 155, 255, 0.15)',
                      color: '#4D9BFF',
                      border: '1px solid rgba(77, 155, 255, 0.3)',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '10px',
                      fontWeight: '800'
                    }}>
                      EN VALIDACIÓN
                    </span>
                  </div>

                  {/* ÍNDICE PROPIETARIO DE PERFECCIONAMIENTO TÉCNICO (IPT) */}
                  {realAnalysisData.ipt_evaluation && (
                    <div style={{
                      background: '#15171A',
                      border: '1px solid rgba(255, 90, 31, 0.35)',
                      borderRadius: '18px',
                      padding: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                        <div>
                          <span style={{ fontSize: '10px', fontWeight: '800', color: '#4D9BFF', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                            ÍNDICE PROPIETARIO METAHUB
                          </span>
                          <h3 style={{ margin: '2px 0 0', fontSize: '16px', color: 'white', fontWeight: '800' }}>
                            Índice de Perfeccionamiento Técnico (IPT)
                          </h3>
                        </div>
                        <div style={{
                          background: `${realAnalysisData.ipt_evaluation.color || '#FF5A1F'}22`,
                          border: `1px solid ${realAnalysisData.ipt_evaluation.color || '#FF5A1F'}`,
                          color: realAnalysisData.ipt_evaluation.color || '#FF5A1F',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          fontWeight: '800',
                          textTransform: 'uppercase'
                        }}>
                          {realAnalysisData.ipt_evaluation.badge}
                        </div>
                      </div>

                      {/* Score y Diagnóstico */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '16px',
                        background: 'rgba(0, 0, 0, 0.35)',
                        borderRadius: '14px',
                        padding: '14px',
                        marginBottom: '12px'
                      }}>
                        <div style={{ textAlign: 'center', minWidth: '90px' }}>
                          <span style={{ fontSize: '36px', fontWeight: '900', color: realAnalysisData.ipt_evaluation.color || '#FF5A1F', fontFamily: 'monospace', lineHeight: 1 }}>
                            {Number.isFinite(realAnalysisData.ipt_evaluation.ipt_score) ? realAnalysisData.ipt_evaluation.ipt_score.toFixed(1).replace('.', ',') : "—"}
                            {Array.isArray(realAnalysisData.ipt_evaluation.ic95) && (
                              <small style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#A1A8B3' }}>
                                IC 95 %: {String(realAnalysisData.ipt_evaluation.ic95[0]).replace('.', ',')}–{String(realAnalysisData.ipt_evaluation.ic95[1]).replace('.', ',')}
                              </small>
                            )}
                          </span>
                          <span style={{ display: 'block', fontSize: '10px', color: '#8B939E', fontWeight: '700' }}>/ 100 PTS</span>
                        </div>
                        <div style={{ flex: 1, borderLeft: '1px solid rgba(255, 255, 255, 0.1)', paddingLeft: '14px' }}>
                          <strong style={{ fontSize: '13px', color: 'white', display: 'block', marginBottom: '4px' }}>
                            {realAnalysisData.ipt_evaluation.categoria}
                          </strong>
                          <p style={{ margin: 0, fontSize: '11px', color: '#D5DAE1', lineHeight: 1.4 }}>
                            {realAnalysisData.ipt_evaluation.diagnostico}
                          </p>
                        </div>
                      </div>

                      {/* Fórmula Formal de la Tesis */}
                      <div style={{
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                        borderRadius: '10px',
                        padding: '8px 12px',
                        fontSize: '11px',
                        color: '#A1A8B3',
                        fontFamily: 'monospace',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}>
                        <span>IPT = (0.40·S₁) + (0.35·S₂) + (0.25·Simetría)</span>
                        <span style={{ color: '#FBBF24', fontWeight: '700' }}>Experimental · sin validación externa</span>
                      </div>
                    </div>
                  )}

                  {/* DESGLOSE POR SECTOR: cada variable comparada con la referencia publicada (ADR-023) */}
                  {realAnalysisData.ipt_evaluation?.desglose_sectores && (
                    <div style={{
                      background: '#15171A',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '18px',
                      padding: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '13px', color: '#4D9BFF', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                          Sectores frente a la referencia
                        </strong>
                        <span style={{ fontSize: '11px', color: '#A1A8B3' }}>
                          {realAnalysisData.ipt_evaluation.provisional ? 'IPT provisional' : 'Todos los sectores evaluados'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {Object.entries(realAnalysisData.ipt_evaluation.desglose_sectores).map(([clave, sector]) => (
                          <div key={clave} style={{ background: 'rgba(0, 0, 0, 0.3)', borderRadius: '12px', padding: '10px 14px', borderLeft: `3px solid ${sector.score == null ? '#5B6370' : '#4D9BFF'}` }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: '12px', fontWeight: '800', color: '#F2F4F7' }}>
                                {String(sector.nombre || clave).toUpperCase()} ({sector.ponderacion || '0%'})
                              </span>
                              <strong style={{ fontSize: '13px', color: '#F2F4F7', fontFamily: 'monospace' }}>
                                {sector.score == null ? 'Sin datos' : `${sector.score} pts`}
                              </strong>
                            </div>
                            {(sector.variables || []).map(v => (
                              <div key={v.variable} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11px', color: '#A1A8B3', marginBottom: '4px' }}>
                                <span>{v.etiqueta}: <strong style={{ color: 'white' }}>
                                  {v.izquierda != null ? `izq. ${v.izquierda} / der. ${v.derecha}` : v.valor}
                                </strong></span>
                                <span>{v.referencia ? `Ref. ${v.referencia} · ` : ''}z {Number(v.z) > 0 ? '+' : ''}{v.z}</span>
                              </div>
                            ))}
                            {sector.score == null && (
                              <div style={{ fontSize: '11px', color: '#A1A8B3', marginBottom: '4px' }}>
                                No se pudo comparar con la referencia en este video.
                              </div>
                            )}
                            <div style={{ width: '100%', height: '6px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: '100%', height: '100%', background: '#4D9BFF', transform: `scaleX(${Math.max(0, Math.min(100, Number(sector.score) || 0)) / 100})`, transformOrigin: 'left center', transition: 'transform 0.6s ease' }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ESTADÍSTICA POR PASO: lo medido en el video y su comparación con la referencia (ADR-023) */}
                  {realAnalysisData.cinematica_eventos && (
                    <EstadisticaPorPaso cinematica={realAnalysisData.cinematica_eventos} />
                  )}

                  {/* PLAN DE TRABAJO: solo si el análisis encontró variables fuera de la referencia (misma regla que
                      Ejercicios del entrenador y el Portal del atleta, ADR-023) */}
                  {realAnalysisData.ipt_evaluation?.prescripcion_completa && realAnalysisData.recomendaciones?.disponible && (
                    <div style={{
                      background: '#202328',
                      border: '1px solid rgba(255, 107, 107, 0.35)',
                      borderRadius: '16px',
                      padding: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Target size={16} color="#FF6B6B" />
                          <strong style={{ fontSize: '13px', color: '#FF6B6B', textTransform: 'uppercase' }}>
                            Plan de corrección según el error medido
                          </strong>
                        </div>
                        <span style={{
                          background: 'rgba(255, 107, 107, 0.2)',
                          color: '#FF6B6B',
                          border: '1px solid #FF6B6B',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '10px',
                          fontWeight: '800'
                        }}>
                          {realAnalysisData.ipt_evaluation.prescripcion_completa.sector}
                        </span>
                      </div>

                      {/* Causa Raíz Biomecánica */}
                      {realAnalysisData.ipt_evaluation.prescripcion_completa?.causa_biomecanica && (
                        <p style={{
                          fontSize: '11px',
                          color: '#D5DAE1',
                          margin: '0 0 10px',
                          lineHeight: 1.4,
                          background: 'rgba(0, 0, 0, 0.25)',
                          padding: '8px 12px',
                          borderRadius: '8px'
                        }}>
                          {realAnalysisData.ipt_evaluation.prescripcion_completa.causa_biomecanica}
                        </p>
                      )}

                      {/* Clave Motora (Cue Verbal) */}
                      {realAnalysisData.ipt_evaluation.prescripcion_completa?.cue_verbal && (
                        <div style={{
                          background: 'rgba(77, 155, 255, 0.1)',
                          border: '1px solid rgba(77, 155, 255, 0.25)',
                          borderRadius: '10px',
                          padding: '8px 12px',
                          marginBottom: '10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px'
                        }}>
                          <span style={{ fontSize: '16px' }}></span>
                          <div>
                            <span style={{ fontSize: '9px', color: '#4D9BFF', fontWeight: '800', display: 'block', textTransform: 'uppercase' }}>
                              CLAVE MOTORA (CUE VERBAL DEL ENTRENADOR)
                            </span>
                            <strong style={{ fontSize: '12px', color: '#FF5A1F', display: 'block' }}>
                              {realAnalysisData.ipt_evaluation.prescripcion_completa.cue_verbal}
                            </strong>
                          </div>
                        </div>
                      )}

                      {/* Lista de Ejercicios Progresivos */}
                      {realAnalysisData.ipt_evaluation.prescripcion_completa?.ejercicios && (
                        <div style={{ marginBottom: '10px' }}>
                          <span style={{ fontSize: '10px', color: '#A1A8B3', fontWeight: '800', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                            Ejercicios correctivos (progresión)
                          </span>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {realAnalysisData.ipt_evaluation.prescripcion_completa.ejercicios.map((ex, idx) => (
                              <div key={idx} style={{ background: 'rgba(0, 0, 0, 0.3)', borderRadius: '10px', padding: '8px 12px', borderLeft: '3px solid #4D9BFF' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                                  <span style={{ fontSize: '10px', color: '#4D9BFF', fontWeight: '800', textTransform: 'uppercase' }}>{ex.fase}</span>
                                  {ex.catalogo_id && <span style={{ fontSize: '9px', background: 'rgba(255, 90, 31, 0.15)', color: '#FF5A1F', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>{ex.catalogo_id}</span>}
                                </div>
                                <strong style={{ fontSize: '12px', color: 'white', display: 'block' }}>{ex.nombre}</strong>
                                <span style={{ fontSize: '10px', color: '#FBBF24', display: 'block' }}>Dosis: {ex.protocolo}</span>
                                <span style={{ fontSize: '10px', color: '#A1A8B3', display: 'block' }}>Foco: {ex.foco}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Error a Evitar */}
                      {realAnalysisData.ipt_evaluation.prescripcion_completa?.error_evitar && (
                        <div style={{ background: 'rgba(251, 191, 36, 0.1)', borderLeft: '3px solid #FBBF24', borderRadius: '8px', padding: '8px 12px', fontSize: '10.5px', color: '#FBBF24' }}>
                          <strong>Qué debe evitar el atleta:</strong> <span style={{ color: '#D5DAE1' }}>{realAnalysisData.ipt_evaluation.prescripcion_completa.error_evitar}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* VISOR DE FOTOGRAMAS REALES CON ESQUELETO DIBUJADO */}
                  {realAnalysisData.preview_frames && realAnalysisData.preview_frames.length > 0 && (
                    <div style={{
                      background: '#040711',
                      border: '1px solid rgba(77, 155, 255, 0.3)',
                      borderRadius: '20px',
                      overflow: 'hidden'
                    }}>
                      <div style={{
                        padding: '10px 16px',
                        background: '#15171A',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
                      }}>
                        <span style={{ fontSize: '12px', fontWeight: '800', color: '#4D9BFF', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Eye size={16} />
                          <span>Cuadro Real con Esqueleto MediaPipe</span>
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {(() => {
                            const cur = realAnalysisData.preview_frames[previewFrameIndex];
                            const full = cur && realAnalysisData.processed_frames?.find(f => f.frame_index === cur.frame_index);
                            const sec = full?.metrics?.phase_sector;
                            if (!sec) return null;
                            return (
                              <span style={{
                                background: `${sec.color}22`,
                                color: sec.color,
                                border: `1px solid ${sec.color}`,
                                padding: '2px 8px',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: '800'
                              }}>
                                {sec.tag}
                              </span>
                            );
                          })()}
                          <span style={{
                            background: 'rgba(255, 90, 31, 0.15)',
                            color: '#FF5A1F',
                            border: '1px solid rgba(255, 90, 31, 0.3)',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: '800',
                            fontFamily: 'monospace'
                          }}>
                            t = {realAnalysisData.preview_frames[previewFrameIndex]?.time_sec}s (Frame #{realAnalysisData.preview_frames[previewFrameIndex]?.frame_index})
                          </span>
                        </div>
                      </div>

                      {/* Imagen Real con Esqueleto */}
                      <div style={{ position: 'relative', width: '100%', height: '320px', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img
                          src={realAnalysisData.preview_frames[previewFrameIndex]?.image_base64}
                          alt="MediaPipe Real Skeleton"
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </div>

                      {/* Selector / Slider de Cuadros */}
                      <div style={{ padding: '12px 18px', background: '#0C0D0F', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#A1A8B3', marginBottom: '6px' }}>
                          <span>Deslizar entre fotogramas procesados:</span>
                          <strong style={{ color: '#FF5A1F' }}>{previewFrameIndex + 1} de {realAnalysisData.preview_frames.length}</strong>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={realAnalysisData.preview_frames.length - 1}
                          value={previewFrameIndex}
                          onChange={(e) => setPreviewFrameIndex(parseInt(e.target.value))}
                          style={{ width: '100%', accentColor: '#FF5A1F', cursor: 'pointer' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* FICHA DE COORDENADAS ARTICULARES REALES (LANDMARKS) */}
                  <div style={{
                    background: '#15171A',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '18px',
                    padding: '16px'
                  }}>
                    <strong style={{ fontSize: '12px', color: '#4D9BFF', display: 'block', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                      Puntos Anatómicos Reales (MediaPipe Landmarks)
                    </strong>

                    {(() => {
                      const currentPreview = realAnalysisData.preview_frames && realAnalysisData.preview_frames[previewFrameIndex];
                      const fullFrame = currentPreview && realAnalysisData.processed_frames && realAnalysisData.processed_frames.find(f => f.frame_index === currentPreview.frame_index);
                      const kp = fullFrame?.keypoints;
                      const m = fullFrame?.metrics;

                      return (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '11px', fontFamily: 'monospace' }}>
                          <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '8px 12px', borderRadius: '10px', borderLeft: '3px solid #4D9BFF' }}>
                            <span style={{ color: '#A1A8B3', display: 'block' }}>Cadera Izquierda (23):</span>
                            <strong style={{ color: 'white' }}>X: {kp?.left_hip?.[0] ?? '—'} · Y: {kp?.left_hip?.[1] ?? '—'}</strong>
                          </div>
                          <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '8px 12px', borderRadius: '10px', borderLeft: '3px solid #FF5A1F' }}>
                            <span style={{ color: '#A1A8B3', display: 'block' }}>Rodilla Izquierda (25):</span>
                            <strong style={{ color: 'white' }}>X: {kp?.left_knee?.[0] ?? '—'} · Y: {kp?.left_knee?.[1] ?? '—'}</strong>
                          </div>
                          <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '8px 12px', borderRadius: '10px', borderLeft: '3px solid #FBBF24' }}>
                            <span style={{ color: '#A1A8B3', display: 'block' }}>Tobillo Izquierdo (27):</span>
                            <strong style={{ color: 'white' }}>X: {kp?.left_ankle?.[0] ?? '—'} · Y: {kp?.left_ankle?.[1] ?? '—'}</strong>
                          </div>
                          <div style={{ background: 'rgba(0, 0, 0, 0.3)', padding: '8px 12px', borderRadius: '10px', borderLeft: '3px solid #FF6B6B' }}>
                            <span style={{ color: '#A1A8B3', display: 'block' }}>Ángulo Vectorial Rodilla:</span>
                            <strong style={{ color: '#FF5A1F' }}>{m?.left_knee_angle != null ? `${m.left_knee_angle}°` : '—'} (Sim: {m?.symmetry_score != null ? `${m.symmetry_score}%` : '—'})</strong>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* COMPARACIÓN CON LA REFERENCIA (reglas del servicio de visión, no IA) */}
                  <div style={{
                    background: 'rgba(255, 90, 31, 0.08)',
                    border: '1px solid rgba(255, 90, 31, 0.25)',
                    borderRadius: '16px',
                    padding: '16px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <Bot size={20} color="#FF5A1F" />
                      <strong style={{ fontSize: '13px', color: '#FF5A1F', textTransform: 'uppercase' }}>
                        Comparación de cada variable con la referencia
                      </strong>
                    </div>
                    <div style={{ fontSize: '12px', color: '#D5DAE1', lineHeight: 1.5 }}>
                      {realAnalysisData.ai_evaluations?.praises?.map((p, i) => (
                        <div key={i} style={{ color: '#FF5A1F', marginBottom: '6px' }}>
                          <strong>{p.badge}:</strong> {p.message}
                        </div>
                      ))}
                      {realAnalysisData.ai_evaluations?.anomalies?.map((a, i) => (
                        <div key={i} style={{ color: a.color, marginBottom: '6px' }}>
                          <strong>{a.badge}:</strong> {a.message} <br />
                          <span style={{ color: '#FBBF24' }}>Consejo: {a.advice}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* GUARDAR SESIÓN AL ATLETA SELECCIONADO */}
                  <div style={{
                    background: '#15171A',
                    border: '1px solid rgba(255, 90, 31, 0.4)',
                    borderRadius: '18px',
                    padding: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px',
                    boxShadow: 'none'
                  }}>
                    <div>
                      <span style={{ fontSize: '10px', color: '#FF5A1F', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        GUARDAR EN FICHA DEL ATLETA
                      </span>
                      <h4 style={{ margin: '3px 0', fontSize: '16px', color: 'white', fontWeight: '800' }}>
                        Vincular evaluación a: {selectedAthlete}
                      </h4>
                      <span style={{ fontSize: '12px', color: '#A1A8B3' }}>
                        IPT: <strong style={{ color: '#FF5A1F' }}>{realAnalysisData.ipt_evaluation?.ipt_score ?? 'sin IPT'}</strong> · Detección: <strong>{realAnalysisData.video_info?.detection_rate_pct}%</strong> · Factor de cámara lenta ×{slowMotionFactor}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', maxWidth: '100%' }}>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={handleSaveRealSession}
                        disabled={!selectedVideoFile || saveState.status === 'uploading' || saveState.status === 'done'}
                      >
                        <CheckCircle2 size={18} aria-hidden="true" />
                        <span>{saveState.status === 'uploading' ? `Guardando… ${saveState.percent} %`
                          : saveState.status === 'done' ? 'Guardado' : 'Guardar video y sesión'}</span>
                      </button>
                      {!selectedVideoFile && <small style={{ color: '#A1A8B3' }}>Solo se guarda un video real del atleta.</small>}
                      {saveState.message && (
                        <small role={saveState.status === 'error' ? 'alert' : 'status'}
                          style={{ color: saveState.status === 'error' ? 'var(--mh-bad)' : 'var(--mh-ok)', maxWidth: 320, textAlign: 'right' }}>
                          {saveState.message}
                          {saveState.status === 'done' && <> <button type="button" className="mh-link" onClick={() => navigate('/sessions')}>Ir a Sesiones</button></>}
                        </small>
                      )}
                    </div>
                  </div>

                </motion.div>
              )}
            </div>
          )}

        </div>
      </Layout>
    );
  }
