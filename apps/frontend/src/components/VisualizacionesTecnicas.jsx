// Visualizaciones técnicas de una sesión (ADR-034): mapa del cuerpo, secuencia del paso y estela del pie y la cadera.
// Se calculan con el análisis y la trayectoria de pose de ESTA sesión; lo que falta se dice, no se inventa.
import { useEffect, useMemo, useState } from 'react';
import { BODY_CONNECTIONS } from '../services/poseGeometry.js';
import { ESTADO_SIMPLE, cuadrosDelPaso, fraseSimple, zonaPrioritaria, zonasCuerpo } from '../services/visualizaciones.js';
import PoseVideo from './PoseVideo.jsx';

const BASE = import.meta.env.VITE_API_BASE || '';
const headers = () => ({ Authorization: 'Bearer ' + (localStorage.getItem('metahub_token') || '') });
const f1 = v => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—');
const zTexto = z => (typeof z === 'number' ? (z > 0 ? '+' : z < 0 ? '−' : '') + Math.abs(z).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' DE' : '');

const COLOR = { falla: '#FF5A1F', dudosa: '#F5B83D', ok: '#3DDC97', no_comparable: '#5B6168' };
const TEXTO = { falla: 'Falla', dudosa: 'Fuera de 2 DE, sin confirmar', ok: 'Dentro de la referencia', no_comparable: 'No comparable' };
const TONO = { falla: 'bad', dudosa: 'warn', ok: 'ok', no_comparable: 'muted' };

/**
 * Silueta esquemática de perfil (en el contacto) con cada zona coloreada según el análisis del alumno.
 * `simple`: para el alumno, frases sin DE ni grados; los números quedan en «Ver los números».
 */
export function MapaCuerpo({ analysis, simple = false }) {
  const zonas = useMemo(() => zonasCuerpo(analysis), [analysis]);
  const [sel, setSel] = useState(null);
  if (!zonas) return <p className="da-empty">Este análisis no trae la comparación con la referencia.</p>;
  const actual = zonas[sel || zonaPrioritaria(zonas)];
  const c = z => COLOR[zonas[z].estado];
  const toca = z => ({ role: 'button', tabIndex: 0, 'aria-label': zonas[z].nombre + ': ' + TEXTO[zonas[z].estado],
    onClick: () => setSel(z), onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(z); } },
    style: { cursor: 'pointer', outline: 'none' } });
  return <div className="vt-mapa">
    <svg viewBox="0 0 350 450" className="vt-silueta" role="group" aria-label="Mapa del cuerpo">
      <line x1="0" y1="446" x2="350" y2="446" stroke="#2A2D31" strokeWidth="2" />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points="119.6,96 92,165 134,196" stroke="#4A4F56" strokeWidth="16" />
        <line x1="110" y1="245" x2="119.6" y2="96" stroke="#4A4F56" strokeWidth="30" />
      </g>
      <circle cx="124.4" cy="48" r="24" fill="#4A4F56" />
      <g {...toca('muslo')}>
        <line x1="110" y1="245" x2="170.2" y2="338" stroke={c('muslo')} strokeWidth="24" strokeLinecap="round" opacity={actual.zona === 'muslo' ? 1 : 0.8} />
        <line x1="110" y1="245" x2="117.7" y2="355" stroke={c('muslo')} strokeWidth="20" strokeLinecap="round" opacity="0.55" />
      </g>
      <g {...toca('rodilla')}>
        <line x1="170.2" y1="338" x2="200.5" y2="424" stroke={c('rodilla')} strokeWidth="20" strokeLinecap="round" opacity={actual.zona === 'rodilla' ? 1 : 0.8} />
        <line x1="117.7" y1="355" x2="8.7" y2="372" stroke={c('rodilla')} strokeWidth="18" strokeLinecap="round" opacity="0.55" />
        <circle cx="170.2" cy="338" r="11" fill="#0E0F11" stroke={c('rodilla')} strokeWidth="5" />
      </g>
      <g {...toca('pie')}>
        <line x1="200.5" y1="424" x2="236" y2="434" stroke={c('pie')} strokeWidth="16" strokeLinecap="round" />
        {zonas.pie.estado === 'falla' && <circle cx="214" cy="430" r="26" fill="none" stroke={c('pie')} strokeWidth="3" opacity="0.5" />}
        <circle cx="214" cy="430" r="10" fill={c('pie')} />
      </g>
      <text x="160" y="112" fill="#8B9199" fontSize="13" fontWeight="600">Tronco y brazos</text>
      <text x="160" y="129" fill="#8B9199" fontSize="12">sin referencia publicada</text>
    </svg>
    <div className="vt-zonas" role="group" aria-label="Zonas">
      {['pie', 'rodilla', 'muslo', 'ritmo'].map(z => <button key={z} type="button" aria-pressed={actual.zona === z}
        className={'vt-zona' + (actual.zona === z ? ' is-on' : '')} onClick={() => setSel(z)}>
        <span className="vt-punto" style={{ background: COLOR[zonas[z].estado] }} aria-hidden="true" />
        {zonas[z].nombre}{simple ? ' · ' + ESTADO_SIMPLE[zonas[z].estado]
          : zonas[z].zMax != null && zonas[z].estado !== 'no_comparable' ? ' · ' + zTexto(zonas[z].zMax) : ''}
      </button>)}
    </div>
    <div className="vt-detalle" aria-live="polite">
      <strong>{actual.nombre}</strong>
      {!actual.variables.length && <p>Esta zona no se midió en el análisis.</p>}
      {simple && actual.variables.length > 0 && <ResumenSimple zona={actual} />}
      {simple ? <details className="vt-numeros"><summary>Ver los números</summary><ListaVariables zona={actual} /></details>
        : <ListaVariables zona={actual} />}
    </div>
    <p className="da-note">{simple ? 'La figura es un esquema: los colores salen de tu último video comparado con velocistas.'
      : 'La silueta es un esquema: los colores salen de las medidas de esta sesión frente a la referencia de velocistas adultos.'}</p>
  </div>;
}

/** Lo que el alumno necesita saber de una zona, en una o dos frases y con qué corregir. */
function ResumenSimple({ zona }) {
  const frases = zona.variables.map(v => ({ v, f: fraseSimple(v) })).filter(x => x.f);
  const fix = zona.variables.find(v => v.correccion)?.correccion;
  if (!frases.length) {
    return <p>{zona.estado === 'ok' ? 'Esta zona está bien en tu último video.' : 'Esta zona no se pudo medir en tu último video.'}</p>;
  }
  return <div className="vt-simple">
    <ul>{frases.map(({ v, f }) => <li key={v.variable}><span className={'vt-punto'} style={{ background: COLOR[v.estado] }} aria-hidden="true" />{f}</li>)}</ul>
    {fix && <p className="vt-fix"><b>Qué hacer:</b> {fix.queCorregir}</p>}
  </div>;
}

/** Detalle técnico de las variables de una zona. */
function ListaVariables({ zona }) {
  const actual = zona;
  return <>
      <ul>{actual.variables.map(v => <li key={v.variable}>
        <span className="vt-var">{v.etiqueta}: <b>{f1(v.valor)}{v.unidad}</b>
          {v.referencia && <small> · ref. {f1(v.referencia.media)} ± {f1(v.referencia.de)}{v.unidad}</small>}</span>
        <span className={'mh-chip ' + TONO[v.estado]}>{TEXTO[v.estado]}{v.z != null && v.estado !== 'no_comparable' ? ' · ' + zTexto(v.z) : ''}</span>
        {v.correccion && <small className="vt-fix"><b>Qué corregir:</b> {v.correccion.queCorregir}</small>}
        {v.sinCorreccion && <small>{v.sinCorreccion}</small>}
        {v.estado === 'no_comparable' && v.motivo && <small>{v.motivo}</small>}
      </li>)}</ul>
  </>;
}

/** Cuadros del paso superpuestos en una sola imagen, del contacto al contacto siguiente. */
function SecuenciaPaso({ sessionId, analysis }) {
  const [estado, setEstado] = useState({ cargando: true, error: '', datos: null, track: null });
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      try {
        const r = await fetch(BASE + '/api/videos/' + sessionId + '/pose', { headers: headers(), signal: abort.signal, cache: 'no-store' });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Esta sesión no tiene la trayectoria corporal.');
        const track = await r.json();
        const datos = cuadrosDelPaso(analysis, track, Number(track.factor_camara_lenta) || 1);
        if (!datos) throw new Error('El análisis no tiene dos contactos seguidos medidos para armar la secuencia.');
        setEstado({ cargando: false, error: '', datos, track });
      } catch (e) { if (e.name !== 'AbortError') setEstado({ cargando: false, error: e.message, datos: null, track: null }); }
    })();
    return () => abort.abort();
  }, [sessionId, analysis]);
  if (estado.cargando) return <p className="mh-empty-line" role="status">Armando la secuencia del paso…</p>;
  if (estado.error) return <p className="da-empty" role="alert">{estado.error}</p>;
  const { datos, track } = estado;
  const w = track.width || 1, h = track.height || 1;
  const vis = p => Array.isArray(p) && p[2] >= 0.4 && p[3] >= 0.4;
  const pts = datos.cuadros.flatMap(c => c.landmarks.filter((p, i) => i >= 11 && vis(p)).map(p => [p[0] * w, p[1] * h]));
  if (!pts.length) return <p className="da-empty">En este paso el cuerpo no se detectó con confianza.</p>;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const alto = Math.max(...ys) - Math.min(...ys);
  const m = alto * 0.25;
  const vb = [Math.min(...xs) - m, Math.min(...ys) - m * 1.6, Math.max(...xs) - Math.min(...xs) + 2 * m, alto + m * 2.4];
  const grosor = Math.max(2, alto / 80);
  const color = r => (r === 'contacto' ? '#FF5A1F' : r === 'despegue' ? '#F5B83D' : '#F4F5F6');
  const medidaTexto = md => md.valor == null ? 'sin medida' : `${md.etiqueta}: ${f1(md.valor)}${md.unidad}${md.referencia ? ` · ref. ${f1(md.referencia.media)} ± ${f1(md.referencia.de)}${md.unidad}` : ''}`;
  return <div className="vt-secuencia">
    <svg viewBox={vb.join(' ')} className="vt-crono" role="img"
      aria-label={`${datos.cuadros.length} posiciones del paso ${datos.paso} superpuestas, con el contacto en naranjo y el despegue en ámbar`}>
      {datos.cuadros.map((c, k) => {
        const p = c.landmarks, col = color(c.rol), op = c.rol ? 1 : 0.4;
        return <g key={k} stroke={col} strokeWidth={grosor} strokeLinecap="round" opacity={op} fill="none">
          {BODY_CONNECTIONS.filter(([a, b]) => a >= 11 && b >= 11 && vis(p[a]) && vis(p[b])).map(([a, b]) =>
            <line key={a + '-' + b} x1={p[a][0] * w} y1={p[a][1] * h} x2={p[b][0] * w} y2={p[b][1] * h} />)}
          {vis(p[0]) && <circle cx={p[0][0] * w} cy={p[0][1] * h} r={alto / 24} fill={col} stroke="none" />}
        </g>;
      })}
    </svg>
    <div className="vt-leyenda"><span style={{ color: '#FF7A45' }}>● Contacto</span><span style={{ color: '#F5B83D' }}>● Despegue</span><span>Recobro y vuelo</span></div>
    <ul className="vt-medidas">
      <li className={'is-' + datos.contacto.estado}><strong>Contacto · paso {datos.paso}</strong><span>{medidaTexto(datos.contacto)}</span>
        <span className={'mh-chip ' + TONO[datos.contacto.estado]}>{TEXTO[datos.contacto.estado]}</span></li>
      <li className={'is-' + datos.despegue.estado}><strong>Despegue · paso {datos.paso}</strong><span>{medidaTexto(datos.despegue)}</span>
        <span className={'mh-chip ' + TONO[datos.despegue.estado]}>{TEXTO[datos.despegue.estado]}</span></li>
    </ul>
    <p className="da-note">Paso típico de esta sesión: el de pie al contacto más cercano a la media del alumno. Figuras dibujadas con los puntos detectados en el video; con cámara fija, la separación entre figuras es el avance real.</p>
  </div>;
}

/** Video con la estela del pie y la cadera. */
function Estela({ sessionId }) {
  const [opc, setOpc] = useState({ pie: true, cadera: true });
  return <div className="vt-estela">
    <PoseVideo sessionId={sessionId} title="Dónde cae el pie" estela={opc} />
    <div className="vt-toggles">
      <label><input type="checkbox" checked={opc.pie} onChange={e => setOpc(o => ({ ...o, pie: e.target.checked }))} /> Estela del pie</label>
      <label><input type="checkbox" checked={opc.cadera} onChange={e => setOpc(o => ({ ...o, cadera: e.target.checked }))} /> Estela de la cadera</label>
    </div>
    <p className="da-note">Naranjo: recorrido de cada pie en los últimos 0,6 s; blanco: la cadera. Pausa en un apoyo para ver cuánto cae el pie por delante de la cadera.</p>
  </div>;
}

const PESTANAS = [['mapa', 'Mapa del cuerpo'], ['secuencia', 'Secuencia del paso'], ['estela', 'Estela']];

export default function VisualizacionesTecnicas({ sessionId, analysis, conVideo = true }) {
  const [tab, setTab] = useState(null);
  if (!analysis?.comparacion_referencia && !analysis?.cinematica_eventos) return null;
  const id = 'vt-' + sessionId;
  return <section className="vt" aria-label="Visualizaciones técnicas">
    <div className="da-tabs" role="tablist" aria-label="Visualizaciones técnicas">
      {PESTANAS.filter(([k]) => conVideo || k === 'mapa').map(([k, t]) => <button key={k} type="button" role="tab" id={id + '-' + k}
        aria-selected={tab === k} aria-controls={id + '-panel'} onClick={() => setTab(tab === k ? null : k)}>{t}</button>)}
    </div>
    {tab && <div role="tabpanel" id={id + '-panel'} aria-labelledby={id + '-' + tab}>
      {tab === 'mapa' && <MapaCuerpo analysis={analysis} />}
      {tab === 'secuencia' && <SecuenciaPaso sessionId={sessionId} analysis={analysis} />}
      {tab === 'estela' && <Estela sessionId={sessionId} />}
    </div>}
  </section>;
}
