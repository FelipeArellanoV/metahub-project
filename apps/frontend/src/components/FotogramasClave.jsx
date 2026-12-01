// Fotogramas clave (ADR-031): el cuerpo real del atleta en el contacto, el despegue y el recobro de un paso típico,
// con la pierna medida resaltada y la medida del análisis. Se carga a pedido: descarga el video de la sesión.
import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { BODY_CONNECTIONS, isVisible, poseAt } from '../services/poseGeometry.js';
import { PIERNAS, fotogramasDeAnalisis, piernaDeApoyo } from '../services/fotogramasClave.js';

const BASE = import.meta.env.VITE_API_BASE || '';
const headers = () => ({ Authorization: 'Bearer ' + (localStorage.getItem('metahub_token') || '') });
const f1 = v => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—');

/** Lleva el video a `tiempo` y espera el cuadro. */
function irA(video, tiempo) {
  return new Promise(resolve => {
    const listo = () => { video.removeEventListener('seeked', listo); resolve(); };
    video.addEventListener('seeked', listo);
    video.currentTime = Math.max(0, Math.min(video.duration || tiempo, tiempo));
  });
}

/** Dibuja el cuadro, el esqueleto tenue y la pierna medida con el ángulo de la rodilla. */
function dibujar(canvas, video, puntos, pierna, etiqueta) {
  const w = video.videoWidth, h = video.videoHeight;
  const ancho = Math.min(720, w), alto = Math.round(ancho * h / w);
  canvas.width = ancho; canvas.height = alto;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, ancho, alto);
  if (!puntos) return;
  const xy = p => [p[0] * ancho, p[1] * alto];
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = Math.max(2, ancho / 260);
  for (const [a, b] of BODY_CONNECTIONS) {
    if (a < 11 || !isVisible(puntos[a]) || !isVisible(puntos[b])) continue;
    ctx.beginPath(); ctx.moveTo(...xy(puntos[a])); ctx.lineTo(...xy(puntos[b])); ctx.stroke();
  }
  const L = PIERNAS[pierna];
  if (!L || ![L.cadera, L.rodilla, L.tobillo].every(i => isVisible(puntos[i]))) return;
  const [c, r, t] = [xy(puntos[L.cadera]), xy(puntos[L.rodilla]), xy(puntos[L.tobillo])];
  ctx.strokeStyle = '#FF5A1F'; ctx.lineWidth = Math.max(4, ancho / 120);
  ctx.beginPath(); ctx.moveTo(...c); ctx.lineTo(...r); ctx.lineTo(...t); ctx.stroke();
  // Arco del ángulo interior en la rodilla.
  const a1 = Math.atan2(c[1] - r[1], c[0] - r[0]), a2 = Math.atan2(t[1] - r[1], t[0] - r[0]);
  let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  ctx.lineWidth = Math.max(2, ancho / 300);
  ctx.beginPath(); ctx.arc(r[0], r[1], ancho / 18, a1, a1 + d, d < 0); ctx.stroke();
  // Etiqueta con la medida del análisis.
  ctx.font = `600 ${Math.max(13, Math.round(ancho / 34))}px system-ui, sans-serif`;
  const tx = Math.min(ancho - ctx.measureText(etiqueta).width - 10, r[0] + ancho / 16), ty = r[1] - ancho / 30;
  ctx.fillStyle = 'rgba(5,6,7,0.75)';
  ctx.fillRect(tx - 6, ty - Math.max(13, ancho / 34) - 4, ctx.measureText(etiqueta).width + 12, Math.max(13, ancho / 34) + 12);
  ctx.fillStyle = '#ffffff'; ctx.fillText(etiqueta, tx, ty);
}

export default function FotogramasClave({ sessionId, analysis }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState({ cargando: false, error: '' });
  const [lista, setLista] = useState([]);
  const video = useRef(null);
  const lienzos = useRef([]);

  const [track, setTrack] = useState(null);

  // 1) Carga el video y la trayectoria, y elige los instantes.
  useEffect(() => {
    if (!abierto) return undefined;
    const abort = new AbortController();
    let url = '';
    (async () => {
      setEstado({ cargando: true, error: '' }); setLista([]); setTrack(null);
      try {
        const [rv, rp] = await Promise.all([
          fetch(BASE + '/api/videos/' + sessionId, { headers: headers(), signal: abort.signal, cache: 'no-store' }),
          fetch(BASE + '/api/videos/' + sessionId + '/pose', { headers: headers(), signal: abort.signal, cache: 'no-store' })
        ]);
        if (!rv.ok) throw new Error((await rv.json().catch(() => ({}))).error || 'Esta sesión no conserva el video original.');
        if (!rp.ok) throw new Error((await rp.json().catch(() => ({}))).error || 'Esta sesión no tiene la trayectoria corporal.');
        const pista = await rp.json();
        const fotos = fotogramasDeAnalisis(analysis, pista, pista.factor_camara_lenta || 1);
        if (!fotos.length) throw new Error('El análisis no tiene pasos medidos para mostrar.');
        url = URL.createObjectURL(await rv.blob());
        const v = video.current;
        v.src = url;
        await new Promise((ok, mal) => { v.onloadeddata = ok; v.onerror = () => mal(new Error('El navegador no puede reproducir este video.')); });
        if (abort.signal.aborted) return;
        setTrack(pista); setLista(fotos);
      } catch (err) {
        if (err.name !== 'AbortError') setEstado({ cargando: false, error: err.message });
      }
    })();
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [abierto, sessionId, analysis]);

  // 2) Con los lienzos ya en pantalla, lleva el video a cada instante y dibuja.
  useEffect(() => {
    if (!track || !lista.length) return undefined;
    let vigente = true;
    (async () => {
      const v = video.current;
      for (let i = 0; i < lista.length && vigente; i++) {
        const f = lista[i];
        await irA(v, f.tiempo);
        const puntos = poseAt(track, f.tiempo);
        const pierna = f.pierna || (puntos ? piernaDeApoyo(puntos) : null);
        if (vigente && lienzos.current[i]) dibujar(lienzos.current[i], v, puntos, pierna, `${f1(f.valorPaso)}${f.unidad}`);
      }
      if (vigente) setEstado({ cargando: false, error: '' });
    })();
    return () => { vigente = false; };
  }, [track, lista]);

  if (!analysis?.cinematica_eventos?.pasos?.length) return null;
  if (!abierto) {
    return <button type="button" className="secondary-button" onClick={() => setAbierto(true)}>
      <Camera size={16} aria-hidden="true" />Ver fotogramas clave
    </button>;
  }
  return <section className="fc" aria-label="Fotogramas clave">
    <video ref={video} muted playsInline preload="auto" className="fc-video" aria-hidden="true" />
    {estado.cargando && <p className="mh-empty-line" role="status">Buscando los instantes del paso en el video…</p>}
    {estado.error && <p className="da-empty" role="alert">{estado.error}</p>}
    <ol className="fc-lista">
      {lista.map((f, i) => <li key={f.fase}>
        <figure>
          <canvas ref={el => { lienzos.current[i] = el; }} role="img"
            aria-label={`${f.fase}: ${f.etiqueta} ${f1(f.valorPaso)}${f.unidad} en el paso ${f.paso}`} />
          <figcaption>
            <strong>{f.fase} · paso {f.paso}</strong>
            <span>{f.etiqueta}: {f1(f.valorPaso)}{f.unidad} en este paso · media del atleta {f1(f.mediaAtleta)}{f.unidad}</span>
            {f.referencia && <small>Referencia {f1(f.referencia.media)} ± {f1(f.referencia.de)}{f.unidad}</small>}
            {f.estado && <span className={'mh-chip ' + f.estado.tono}>{f.estado.texto}</span>}
            {f.motivo && <small>{f.motivo}</small>}
          </figcaption>
        </figure>
      </li>)}
    </ol>
    {lista.length > 0 && <p className="da-note">Paso típico: el de valor más cercano a la media del atleta. La pierna medida va en naranja; la cifra es la del análisis. Imagen 2D: la perspectiva puede deformar el ángulo a la vista.</p>}
  </section>;
}
