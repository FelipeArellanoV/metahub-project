// Calendario con plan de entrenamiento (ADR-035).
// Entrenador: arma el plan (ejercicios × días de la semana × semanas, con video de control) y ve el cumplimiento.
// Alumno: ve qué le toca cada día y marca lo que hizo. Todo se guarda en el servidor; nada se marca "local".
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Layout, PageHeader } from '../components/UI.jsx';
import CalendarioPlan, { Cumplimiento } from '../components/CalendarioPlan.jsx';
import { api } from '../services/api.js';
import { CATALOGO_EJERCICIOS, bandaDeEdad, dosisPara } from '../services/catalogoEjercicios.js';
import { ultimaSesionConAnalisis } from '../services/analisisSesion.js';
import { DIAS, contarActividades, fechaCorta, hoyLocal, lunesDe, planApi, planSugerido, planVigente, sumarDias } from '../services/planEntrenamiento.js';
import { useCambios } from '../services/tiempoReal.js';

function currentUser() {
  try { return JSON.parse(localStorage.getItem('metahub_user') || '{}'); }
  catch { return {}; }
}
const ESTADO_PLAN = { activo: 'En curso', por_empezar: 'Por empezar', terminado: 'Terminado', cancelado: 'Cancelado' };
const CONTROLES = [
  { v: 'final', t: 'Al final del plan' },
  { v: 'mitad_y_final', t: 'A la mitad y al final' },
  { v: 'ninguno', t: 'Sin video de control' }
];

/** Carga el plan del alumno (propio o elegido por el entrenador) y lo vuelve a pedir cada 20 s. */
function usePlan(athleteId, enabled) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const cargar = useCallback(async () => {
    if (!enabled) return;
    const n = ++seq.current;
    try {
      const r = await planApi.listar(athleteId);
      if (n === seq.current) { setData(r); setError(''); }
    } catch (err) {
      if (n === seq.current) setError(err.message);
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [athleteId, enabled]);
  useEffect(() => {
    setData(null); setLoading(enabled);
    cargar();
    const t = setInterval(() => { if (!document.hidden) cargar(); }, 20000);
    return () => clearInterval(t);
  }, [cargar, enabled]);
  // Tiempo real (ADR-040): lo que el alumno marca aparece al instante en el calendario del entrenador.
  useCambios(['plan'], () => cargar(), { athleteId: athleteId || null, activo: Boolean(enabled) });
  return { data, error, loading, cargar, setData };
}

function DiasSemana({ value, onChange, nombre }) {
  return <div className="mh-cal-dias" role="group" aria-label={'Días de ' + nombre}>
    {DIAS.map(d => <button key={d.n} type="button" aria-pressed={value.includes(d.n)} aria-label={d.nombre}
      onClick={() => onChange(value.includes(d.n) ? value.filter(x => x !== d.n) : [...value, d.n].sort())}>{d.corto}</button>)}
  </div>;
}

/** Formulario del entrenador. El plan sugerido sale del último análisis; el entrenador lo revisa antes de crearlo. */
function EditorPlan({ athlete, hoy, onCreado, onCerrar }) {
  const [sesion, setSesion] = useState(undefined);
  const [ejercicios, setEjercicios] = useState([]);
  const [inicio, setInicio] = useState(() => (hoyLocal() === lunesDe(hoyLocal()) ? hoyLocal() : sumarDias(lunesDe(hoyLocal()), 7)));
  const [semanas, setSemanas] = useState(4);
  const [controles, setControles] = useState('final');
  const [titulo, setTitulo] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [agregar, setAgregar] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const requestId = useRef(crypto.randomUUID());

  useEffect(() => {
    let vivo = true;
    api.sessions.getByAthlete(athlete.id).then(rows => { if (vivo) setSesion(ultimaSesionConAnalisis(rows) || null); })
      .catch(() => { if (vivo) setSesion(null); });
    return () => { vivo = false; };
  }, [athlete.id]);

  const rec = sesion?.analysis?.recomendaciones;
  const banda = rec?.banda_edad?.etiqueta || bandaDeEdad(athlete.age);
  const sugerido = useMemo(() => planSugerido(rec?.disponible ? rec.hallazgos : [], banda), [rec, banda]);
  const total = contarActividades(ejercicios, semanas, controles);

  function usarSugerido() {
    setEjercicios(sugerido.map(e => ({ ...e })));
    const fallas = [...new Set(sugerido.flatMap(e => e.respondeA))];
    setTitulo('Plan de corrección · ' + semanas + ' semanas');
    setObjetivo(fallas.length ? ('Corregir: ' + fallas.join('; ')).slice(0, 300) : '');
  }
  function agregarDelCatalogo(id) {
    const d = CATALOGO_EJERCICIOS.find(x => x.id === id);
    if (!d || ejercicios.length >= 8) return;
    setEjercicios([...ejercicios, { drillId: d.id, title: d.name, dose: dosisPara(d, banda),
      details: [d.cues && 'Consigna: ' + d.cues].filter(Boolean).join(' '), days: [1, 4], respondeA: [] }]);
    setAgregar('');
  }
  const cambiar = (i, campos) => setEjercicios(ejercicios.map((e, k) => (k === i ? { ...e, ...campos } : e)));

  async function crear(ev) {
    ev.preventDefault();
    if (enviando) return;
    setError('');
    if (!ejercicios.length) return setError('Agrega al menos un ejercicio.');
    const sinDias = ejercicios.find(e => !e.days.length);
    if (sinDias) return setError('Elige al menos un día para «' + sinDias.title + '».');
    setEnviando(true);
    try {
      await planApi.crear({
        athleteId: athlete.id, requestId: requestId.current, startsOn: inicio, weeks: semanas, videoControl: controles,
        title: titulo.trim() || 'Plan de ' + semanas + ' semanas', goal: objetivo.trim(),
        sourceSessionId: sesion && sugerido.length && ejercicios.some(e => sugerido.some(s => s.drillId === e.drillId)) ? sesion.id : null,
        exercises: ejercicios.map(({ respondeA, ...e }) => e)
      });
      requestId.current = crypto.randomUUID();
      onCreado();
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return <form className="mh-cal-editor panel-card" onSubmit={crear} aria-labelledby="mh-editor-titulo">
    <div className="mh-block-head">
      <h2 id="mh-editor-titulo" className="mh-block-title">Nuevo plan para {athlete.name}</h2>
      {onCerrar && <button type="button" className="mh-cal-flecha" aria-label="Cerrar" onClick={onCerrar}><X size={18} /></button>}
    </div>

    <div className="mh-cal-sugerido">
      {sesion === undefined ? <p className="mh-block-note" role="status">Buscando el último análisis…</p>
        : sugerido.length ? <>
          <p className="mh-block-note">El último análisis ({fechaCorta(String(sesion.sessionDate || sesion.createdAt).slice(0, 10))}) sugiere {sugerido.length} ejercicio{sugerido.length > 1 ? 's' : ''}
            {banda ? ` con la dosis de ${banda}` : ''}. Revisa días y dosis antes de crear el plan.</p>
          <button type="button" className="secondary-button" onClick={usarSugerido}><Sparkles size={16} aria-hidden="true" />Usar plan sugerido</button>
        </> : <p className="mh-block-note">{sesion ? 'El último análisis no tiene fallas con un ejercicio asociado.' : 'Este alumno aún no tiene un video analizado.'} Arma el plan desde el catálogo.</p>}
    </div>

    {ejercicios.length > 0 && <ol className="mh-cal-ejercicios">
      {ejercicios.map((e, i) => <li key={i}>
        <div className="mh-cal-ej-cab">
          <strong>{e.title}</strong>
          <button type="button" className="mh-cal-flecha" aria-label={'Quitar ' + e.title} onClick={() => setEjercicios(ejercicios.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
        </div>
        {e.respondeA?.length > 0 && <small className="mh-block-note">Corrige: {e.respondeA.join(', ')}</small>}
        <DiasSemana value={e.days} nombre={e.title} onChange={days => cambiar(i, { days })} />
        <label className="mh-field"><span>Dosis</span>
          <input value={e.dose} maxLength={300} onChange={ev => cambiar(i, { dose: ev.target.value })} /></label>
      </li>)}
    </ol>}

    {ejercicios.length < 8 && <label className="mh-field"><span>Agregar del catálogo</span>
      <select value={agregar} onChange={ev => agregarDelCatalogo(ev.target.value)}>
        <option value="">Elige un ejercicio…</option>
        {CATALOGO_EJERCICIOS.filter(d => !ejercicios.some(e => e.drillId === d.id)).map(d => <option key={d.id} value={d.id}>{d.id} · {d.name}</option>)}
      </select></label>}

    <div className="mh-cal-campos">
      <label className="mh-field"><span>Empieza el</span>
        <input type="date" value={inicio} min={sumarDias(hoy, -7)} onChange={ev => setInicio(ev.target.value)} required /></label>
      <label className="mh-field"><span>Semanas</span>
        <select value={semanas} onChange={ev => setSemanas(Number(ev.target.value))}>
          {Array.from({ length: 12 }, (_, k) => k + 1).map(n => <option key={n} value={n}>{n}</option>)}
        </select></label>
    </div>
    <label className="mh-field"><span>Video de control</span>
      <select value={controles} onChange={ev => setControles(ev.target.value)}>
        {CONTROLES.map(c => <option key={c.v} value={c.v}>{c.t}</option>)}
      </select></label>
    <label className="mh-field"><span>Nombre del plan</span>
      <input value={titulo} maxLength={160} placeholder={'Plan de ' + semanas + ' semanas'} onChange={ev => setTitulo(ev.target.value)} /></label>
    <label className="mh-field"><span>Objetivo (lo ve el alumno)</span>
      <input value={objetivo} maxLength={300} placeholder="Ej.: pisar más cerca de la cadera" onChange={ev => setObjetivo(ev.target.value)} /></label>

    {error && <p role="alert" className="mh-notice bad"><span>{error}</span></p>}
    <button type="submit" className="primary-button" disabled={enviando || !ejercicios.length}>
      <CalendarDays size={16} aria-hidden="true" />{enviando ? 'Creando…' : `Crear plan (${total} actividades)`}
    </button>
    <p className="mh-block-note">La frecuencia y la dosis las decide el profesor: el catálogo da un punto de partida por edad, no una prescripción validada (ADR-033).</p>
  </form>;
}

function ResumenPlan({ plan, puedeCancelar, onCancelar }) {
  return <div className="mh-cal-resumen panel-card">
    <div className="mh-block-head">
      <h2 className="mh-block-title">{plan.title}</h2>
      <span className={'mh-chip ' + (plan.estado === 'activo' ? 'ok' : 'warn')}>{ESTADO_PLAN[plan.estado]}</span>
    </div>
    <p className="mh-block-note">{fechaCorta(plan.startsOn)} – {fechaCorta(plan.endsOn)} · {plan.weeks} semana{plan.weeks > 1 ? 's' : ''}</p>
    {plan.goal && <p className="mh-cal-meta"><strong>Meta:</strong> {plan.goal}</p>}
    <Cumplimiento c={plan.cumplimiento} />
    {puedeCancelar && <button type="button" className="btn-outline-sm" onClick={onCancelar}>Cancelar este plan</button>}
  </div>;
}

export default function Calendario() {
  const coach = currentUser().role === 'entrenador';
  const [params, setParams] = useSearchParams();
  const [alumnos, setAlumnos] = useState([]);
  const [listaError, setListaError] = useState('');
  const athleteId = coach ? params.get('athlete') || '' : null;
  const { data, error, loading, cargar, setData } = usePlan(athleteId || null, !coach || Boolean(athleteId));
  const [editor, setEditor] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!coach) return;
    let vivo = true;
    api.athletes.getAll().then(rows => {
      if (!vivo) return;
      setAlumnos(rows);
      if (!params.get('athlete') && rows[0]) setParams({ athlete: String(rows[0].id) }, { replace: true });
    }).catch(err => { if (vivo) setListaError(err.message); });
    return () => { vivo = false; };
  }, [coach]);
  useEffect(() => { setEditor(false); setAviso(''); }, [athleteId]);

  const hoy = data?.hoy || hoyLocal();
  const planes = data?.planes || [];
  const vigente = planVigente(planes);
  const anteriores = planes.filter(p => p !== vigente);
  const alumno = coach ? alumnos.find(a => String(a.id) === String(athleteId)) : null;

  async function marcar(actividad, done) {
    setOcupado(actividad.id);
    setAviso('');
    try {
      const { record } = await planApi.marcar(actividad.id, done, actividad.version);
      // Se refleja lo que respondió el servidor, sin esperar al próximo sondeo.
      setData(d => d && { ...d, planes: d.planes.map(p => ({ ...p, items: p.items.map(i => (i.id === record.id ? record : i)) })) });
      cargar();
    } catch (err) {
      setAviso(err.message);
      cargar();
    } finally {
      setOcupado(null);
    }
  }
  async function cancelar() {
    if (!vigente || !window.confirm('¿Cancelar «' + vigente.title + '»? Lo ya marcado por el alumno se conserva.')) return;
    try { await planApi.cancelar(vigente.id); setAviso('Plan cancelado.'); cargar(); }
    catch (err) { setAviso(err.message); }
  }

  return <Layout>
    <PageHeader eyebrow={coach ? 'ENTRENAMIENTO' : 'MI PLAN'} title="Calendario"
      description={coach ? 'Programa los ejercicios por día y semana, y revisa qué cumplió cada alumno.'
        : 'Lo que te toca cada día. Marca cada ejercicio cuando lo hagas.'} />

    {coach && <label className="mh-field mh-cal-alumno"><span>Alumno</span>
      <select value={athleteId} onChange={ev => setParams({ athlete: ev.target.value })} disabled={!alumnos.length}>
        {!alumnos.length && <option value="">{listaError || 'Cargando alumnos…'}</option>}
        {alumnos.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>}

    {error && <p role="alert" className="mh-notice bad"><span>{error}</span></p>}
    {aviso && <p role="status" className="mh-notice warn"><span>{aviso}</span></p>}
    {loading && <p className="mh-empty-line" role="status">Cargando el plan…</p>}

    {!loading && data && <div className="mh-cal-pagina">
      {vigente ? <ResumenPlan plan={vigente} puedeCancelar={data.permisos?.crear} onCancelar={cancelar} />
        : !editor && <div className="mh-empty-line mh-cal-vacio">
          {coach ? <>
            <p>{alumno?.name || 'Este alumno'} no tiene un plan en curso.</p>
            {data.permisos?.crear ? <button type="button" className="primary-button" onClick={() => setEditor(true)}><Plus size={16} aria-hidden="true" />Crear plan de entrenamiento</button>
              : <p className="mh-block-note">Solo el entrenador responsable puede crearle un plan.</p>}
          </> : <>
            <p>Tu profesor todavía no te asigna un plan con calendario.</p>
            <p className="mh-block-note">Mientras tanto, revisa los ejercicios sugeridos en tu <Link to="/portal">inicio</Link>.</p>
          </>}
        </div>}

      {editor && alumno && <EditorPlan athlete={alumno} hoy={hoy} onCerrar={() => setEditor(false)}
        onCreado={() => { setEditor(false); setAviso(''); cargar(); }} />}

      {(vigente || anteriores.some(p => p.estado === 'terminado')) && <section className="mh-block" aria-labelledby="mh-cal-titulo">
        <div className="mh-block-head"><h2 id="mh-cal-titulo" className="mh-block-title">{coach ? 'Calendario del alumno' : 'Tu calendario'}</h2></div>
        {coach && <p className="mh-block-note">Vista de solo lectura: el alumno marca lo que hizo desde su cuenta.</p>}
        <CalendarioPlan planes={planes} hoy={hoy} puedeMarcar={data.permisos?.marcar} ocupado={ocupado} onMarcar={marcar}
          vistaInicial={coach ? 'mes' : 'semana'} />
      </section>}

      {anteriores.length > 0 && <details className="mh-cal-historial">
        <summary>Planes anteriores ({anteriores.length})</summary>
        <ul>{anteriores.map(p => <li key={p.id}>
          <strong>{p.title}</strong>
          <span>{fechaCorta(p.startsOn)} – {fechaCorta(p.endsOn)} · {ESTADO_PLAN[p.estado]}
            {p.cumplimiento?.porcentaje != null ? ` · ${p.cumplimiento.porcentaje} % cumplido` : ''}</span>
        </li>)}</ul>
      </details>}
    </div>}
  </Layout>;
}
