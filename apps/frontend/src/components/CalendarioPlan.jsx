// Calendario del plan de entrenamiento (ADR-035): semana y mes, detalle del día y marcado por el alumno.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Video } from 'lucide-react';
import { DIAS, estadoDia, hoyLocal, planApi, planVigente, fechaCorta, fechaLarga, mesDe, mesSiguiente, nombreMes, porFecha, semanaDe, sumarDias } from '../services/planEntrenamiento.js';
import { useCambios } from '../services/tiempoReal.js';

const ESTADO_TEXTO = { hecho: 'Hecho', parcial: 'A medias', pendiente: 'Pendiente', no_cumplido: 'No registrado', futuro: 'Programado', libre: 'Sin actividades' };

/** Lista de actividades de un día con su casilla (solo el alumno marca, y solo hasta hoy). */
export function ActividadesDia({ actividades, fecha, hoy, puedeMarcar, ocupado, onMarcar }) {
  if (!actividades?.length) return <p className="mh-empty-line">Día libre: no hay actividades del plan.</p>;
  const futuro = fecha > hoy;
  return <ul className="mh-hoy-lista mh-cal-lista">
    {actividades.map(a => <li key={a.id} className={a.done ? 'is-done' : ''}>
      <label>
        <input type="checkbox" checked={a.done} disabled={!puedeMarcar || futuro || ocupado === a.id}
          aria-label={(a.done ? 'Desmarcar ' : 'Marcar como hecho: ') + a.title}
          onChange={() => onMarcar?.(a, !a.done)} />
        <span>
          <strong>{a.tipo === 'video_control' && <Video size={14} aria-hidden="true" className="mh-cal-ico" />}{a.title}</strong>
          {a.dose && <small className="mh-cal-dosis">{a.dose}</small>}
          {a.details && <small>{a.details}</small>}
          {a.tipo === 'video_control' && puedeMarcar && !a.done && !futuro && <Link className="mh-cal-link" to="/upload">Subir el video ahora</Link>}
        </span>
      </label>
    </li>)}
    {futuro && puedeMarcar && <li className="mh-cal-nota">Podrás marcarlo desde ese día.</li>}
  </ul>;
}

function Celda({ fecha, actividades, hoy, elegida, fuera, onElegir, compacta }) {
  const estado = estadoDia(actividades, fecha, hoy);
  const n = actividades?.length || 0;
  const hechas = actividades?.filter(a => a.done).length || 0;
  const video = actividades?.some(a => a.tipo === 'video_control');
  const etiqueta = fechaLarga(fecha) + ': ' + (n ? `${hechas} de ${n} hechas, ${ESTADO_TEXTO[estado].toLowerCase()}` : 'sin actividades') + (video ? ', video de control' : '');
  return <button type="button" onClick={() => onElegir(fecha)} aria-pressed={elegida} aria-label={etiqueta}
    className={['mh-cal-dia', 'is-' + estado, fecha === hoy && 'is-hoy', elegida && 'is-elegida', fuera && 'is-fuera', compacta && 'is-compacta'].filter(Boolean).join(' ')}>
    <span className="mh-cal-num">{Number(fecha.slice(8))}</span>
    {n > 0 && <span className="mh-cal-punto" aria-hidden="true">{video ? <Video size={11} /> : null}</span>}
  </button>;
}

/** Calendario con vista de semana y de mes. `planes` viene de GET /api/plan. */
export default function CalendarioPlan({ planes, hoy, puedeMarcar = false, ocupado = null, onMarcar, vistaInicial = 'semana' }) {
  const mapa = useMemo(() => porFecha(planes), [planes]);
  const [vista, setVista] = useState(vistaInicial);
  const [elegida, setElegida] = useState(hoy);
  const [mes, setMes] = useState(hoy);
  const semana = semanaDe(elegida);
  const enSemana = semana.flatMap(f => mapa.get(f) || []);
  const hechasSemana = enSemana.filter(a => a.done).length;

  return <div className="mh-cal">
    <div className="mh-cal-barra">
      <div className="mh-seg" role="group" aria-label="Vista del calendario">
        <button type="button" aria-pressed={vista === 'semana'} onClick={() => setVista('semana')}>Semana</button>
        <button type="button" aria-pressed={vista === 'mes'} onClick={() => { setVista('mes'); setMes(elegida); }}>Mes</button>
      </div>
      {elegida !== hoy && <button type="button" className="mh-cal-hoy-btn" onClick={() => { setElegida(hoy); setMes(hoy); }}>Ir a hoy</button>}
    </div>

    {vista === 'semana' ? <div className="mh-cal-semana">
      <div className="mh-cal-nav">
        <button type="button" className="mh-cal-flecha" aria-label="Semana anterior" onClick={() => setElegida(sumarDias(elegida, -7))}><ChevronLeft size={20} /></button>
        <span>{fechaCorta(semana[0])} – {fechaCorta(semana[6])}{enSemana.length > 0 && <small> · {hechasSemana} de {enSemana.length} hechas</small>}</span>
        <button type="button" className="mh-cal-flecha" aria-label="Semana siguiente" onClick={() => setElegida(sumarDias(elegida, 7))}><ChevronRight size={20} /></button>
      </div>
      <div className="mh-cal-grid">
        {DIAS.map(d => <span key={d.n} className="mh-cal-cab" aria-hidden="true">{d.corto}</span>)}
        {semana.map(f => <Celda key={f} fecha={f} actividades={mapa.get(f)} hoy={hoy} elegida={f === elegida} onElegir={setElegida} />)}
      </div>
    </div> : <div className="mh-cal-mes">
      <div className="mh-cal-nav">
        <button type="button" className="mh-cal-flecha" aria-label="Mes anterior" onClick={() => setMes(mesSiguiente(mes, -1))}><ChevronLeft size={20} /></button>
        <span className="mh-cal-mes-nombre">{nombreMes(mes)}</span>
        <button type="button" className="mh-cal-flecha" aria-label="Mes siguiente" onClick={() => setMes(mesSiguiente(mes, 1))}><ChevronRight size={20} /></button>
      </div>
      <div className="mh-cal-grid">
        {DIAS.map(d => <span key={d.n} className="mh-cal-cab" aria-hidden="true">{d.corto}</span>)}
        {mesDe(mes).flat().map(c => <Celda key={c.fecha} fecha={c.fecha} fuera={c.fuera} compacta actividades={mapa.get(c.fecha)} hoy={hoy}
          elegida={c.fecha === elegida} onElegir={setElegida} />)}
      </div>
    </div>}

    <ul className="mh-cal-leyenda" aria-label="Leyenda">
      <li><span className="mh-cal-mini is-hecho" />Hecho</li>
      <li><span className="mh-cal-mini is-parcial" />A medias</li>
      <li><span className="mh-cal-mini is-no_cumplido" />No registrado</li>
      <li><span className="mh-cal-mini is-futuro" />Programado</li>
    </ul>

    <div className="mh-cal-detalle" aria-live="polite">
      <h3 className="mh-cal-titulo-dia">{elegida === hoy ? 'Hoy · ' : ''}{fechaLarga(elegida)}</h3>
      <ActividadesDia actividades={mapa.get(elegida)} fecha={elegida} hoy={hoy} puedeMarcar={puedeMarcar} ocupado={ocupado} onMarcar={onMarcar} />
    </div>
  </div>;
}

/** Barra de cumplimiento del plan: hechas sobre las que ya tocaban. */
export function Cumplimiento({ c }) {
  if (!c) return null;
  if (c.porcentaje == null) return <p className="mh-block-note">El plan todavía no empieza: el cumplimiento se cuenta desde el primer día.</p>;
  return <div className="mh-hoy-avance">
    <strong>{c.hechas} de {c.hastaHoy} actividades hechas hasta hoy ·{' '}{c.porcentaje}{' '}%</strong>
    <div className="mh-xp" role="progressbar" aria-label="Cumplimiento del plan" aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.porcentaje}>
      <span className="mh-xp-fill" style={{ transform: `scaleX(${c.porcentaje / 100})` }} />
    </div>
    <small className="mh-block-note">{c.programadas} actividades en total{c.adelantadas ? ` · ${c.adelantadas} adelantadas` : ''}.</small>
  </div>;
}

/**
 * Franja "Tu semana" del inicio del alumno: los 7 días con su estado y lo de hoy para marcar. Sin plan vigente no
 * muestra nada (el inicio sigue con los ejercicios sueltos de siempre).
 */
export function SemanaPlan() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const cargar = useCallback(() => planApi.listar().then(r => { setData(r); setError(''); }).catch(e => setError(e.message)), []);
  useEffect(() => {
    cargar();
    const t = setInterval(() => { if (!document.hidden) cargar(); }, 20000);
    return () => clearInterval(t);
  }, [cargar]);
  // Tiempo real (ADR-040): un plan nuevo o cancelado por el entrenador aparece al instante.
  useCambios(['plan'], () => cargar());
  const plan = planVigente(data?.planes);
  const hoy = data?.hoy || hoyLocal();
  const mapa = useMemo(() => porFecha(plan ? [plan] : []), [plan]);
  if (error && !data) return <p className="mh-empty-line" role="alert">{error}</p>;
  if (!plan) return null;
  async function marcar(a, done) {
    setOcupado(a.id);
    try { await planApi.marcar(a.id, done, a.version); } catch (e) { setError(e.message); }
    finally { setOcupado(null); cargar(); }
  }
  const deHoy = mapa.get(hoy) || [];
  return <div className="mh-cal-portal">
    <div className="mh-cal-grid" aria-label="Tu semana">
      {DIAS.map(d => <span key={d.n} className="mh-cal-cab" aria-hidden="true">{d.corto}</span>)}
      {semanaDe(hoy).map(f => {
        const acts = mapa.get(f);
        const est = estadoDia(acts, f, hoy);
        return <Link key={f} to="/calendar" className={['mh-cal-dia', 'is-' + est, f === hoy && 'is-hoy'].filter(Boolean).join(' ')}
          aria-label={fechaLarga(f) + ': ' + (acts?.length ? ESTADO_TEXTO[est].toLowerCase() : 'sin actividades')}>
          <span className="mh-cal-num">{Number(f.slice(8))}</span>
          {acts?.length > 0 && <span className="mh-cal-punto" aria-hidden="true" />}
        </Link>;
      })}
    </div>
    {plan.goal && <p className="mh-cal-meta"><strong>Meta:</strong> {plan.goal}</p>}
    <Cumplimiento c={plan.cumplimiento} />
    <h3 className="mh-cal-titulo-dia">Hoy</h3>
    {error && <p role="alert" className="mh-notice bad"><span>{error}</span></p>}
    {deHoy.length ? <ActividadesDia actividades={deHoy} fecha={hoy} hoy={hoy} puedeMarcar ocupado={ocupado} onMarcar={marcar} />
      : <p className="mh-empty-line">Hoy no tienes ejercicios del plan. ¡Descansa o repasa la técnica!</p>}
    <Link className="secondary-button mh-cal-ver" to="/calendar">Ver calendario completo</Link>
  </div>;
}
