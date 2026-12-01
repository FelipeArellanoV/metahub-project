// Plan del equipo (ADR-030): las fallas del último análisis de cada atleta agrupadas por objetivo de corrección,
// con los ejercicios del catálogo y su dosis por banda de edad. El entrenador elige a quién asignarlo.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, UserCheck, Users } from 'lucide-react';
import { clubRequest } from '../services/roster.js';
import { saveCollaboration } from '../services/collaboration.js';
import { planDelEquipo } from '../services/planEquipo.js';
import { dosisPara } from '../services/catalogoEjercicios.js';
import { textoZona } from '../services/cargaSesion.js';
import { createRequestId } from '../services/requestId.js';

const f1 = v => (typeof v === 'number' ? v.toLocaleString('es-CL', { maximumFractionDigits: 1, signDisplay: 'always' }) : '—');

function Objetivo({ g, onAsignar, ocupado }) {
  // Por defecto se asigna a todos, salvo a quien declaró una molestia en esa sesión (seguridad primero).
  const [elegidos, setElegidos] = useState(() => new Set(g.atletas.filter(a => !a.molestia).map(a => a.id)));
  const alternar = id => setElegidos(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const seleccion = g.atletas.filter(a => elegidos.has(a.id));
  return <li className="pe-objetivo">
    <div className="pe-objetivo-head">
      <strong>{g.nombre}</strong>
      <span className="mh-chip warn">{g.atletas.length} {g.atletas.length === 1 ? 'atleta' : 'atletas'}</span>
    </div>
    {g.queCorregir && <p>{g.queCorregir}</p>}
    <fieldset className="pe-atletas">
      <legend>Atletas con esta falla (z de su falla más alejada)</legend>
      {g.atletas.map(a => <label key={a.id} className={a.molestia ? 'is-molestia' : ''}>
        <input type="checkbox" checked={elegidos.has(a.id)} onChange={() => alternar(a.id)} />
        <span>{a.name}{a.banda ? ' · ' + a.banda : ''} · z {f1(a.z)}{a.severidad === 'alta' ? ' · prioritario' : ''}
          {a.molestia && <em> · molestia: {textoZona(a.molestia).toLowerCase()}</em>}</span>
      </label>)}
    </fieldset>
    <ol className="pe-ejercicios">
      {g.ejercicios.map(e => <li key={e.id}>
        <strong>{e.name}</strong> <small>{e.difficultyLabel}</small>
        <ul>{e.dosisPorBanda.map(d => <li key={String(d.banda)}><small>{d.banda || 'Sin banda'}: {d.dosis}</small></li>)}</ul>
      </li>)}
    </ol>
    <button type="button" className="secondary-button" disabled={ocupado || !seleccion.length} onClick={() => onAsignar(g, seleccion)}>
      <UserCheck size={16} aria-hidden="true" />Asignar a {seleccion.length} {seleccion.length === 1 ? 'atleta' : 'atletas'}
    </button>
  </li>;
}

export default function PlanEquipo() {
  const [filas, setFilas] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const enviando = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    clubRequest('/roster/equipo/fallas', 'GET', undefined, abort.signal)
      .then(d => setFilas(d.athletes || []))
      .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'No se pudo cargar el equipo.'); });
    return () => abort.abort();
  }, []);

  const plan = useMemo(() => (filas ? planDelEquipo(filas) : null), [filas]);

  // Una tarea por atleta y ejercicio, con la dosis de su banda. Se informa exactamente cuántas se guardaron.
  const asignar = async (g, atletas) => {
    if (enviando.current) return;
    enviando.current = true; setOcupado(true); setAviso(null);
    let ok = 0, total = 0, ultimoError = '';
    for (const a of atletas) {
      for (const e of g.ejercicios) {
        total += 1;
        try {
          await saveCollaboration('tasks', null, {
            athleteId: a.id, title: e.name, requestId: createRequestId(),
            details: [dosisPara(e, a.banda), e.cues && 'Consigna: ' + e.cues, 'Plan del equipo: ' + g.nombre].filter(Boolean).join(' · ')
          });
          ok += 1;
        } catch (err) { ultimoError = err.message || 'Error de conexión'; }
      }
    }
    setAviso(ok === total
      ? { tono: 'ok', texto: `Se asignaron ${ok} ejercicios a ${atletas.length} ${atletas.length === 1 ? 'atleta' : 'atletas'}. Los verán en Seguimiento.` }
      : { tono: 'bad', texto: `Se asignaron ${ok} de ${total} ejercicios. ${ultimoError}` });
    enviando.current = false; setOcupado(false);
  };

  if (error) return <p className="mh-notice bad" role="alert"><AlertTriangle size={18} aria-hidden="true" /><span>{error}</span></p>;
  if (!plan) return <p className="mh-empty-line">Cargando las fallas del equipo…</p>;

  return <div className="pe">
    <p className="mh-block-note">Fallas reconocidas en el último análisis de cada atleta a tu cargo, agrupadas por lo que hay que corregir. Primero, lo que comparte más gente.</p>
    {aviso && <p className={'mh-notice ' + aviso.tono} role="status">{aviso.tono === 'ok' ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}<span>{aviso.texto}</span></p>}
    {plan.conMolestia.length > 0 && <p className="mh-notice bad"><AlertTriangle size={18} aria-hidden="true" />
      <span><strong>Molestias declaradas:</strong> {plan.conMolestia.map(m => `${m.name} (${textoZona(m.molestia).toLowerCase()})`).join(' · ')}. Quedan fuera de la asignación salvo que los marques.</span></p>}
    {plan.objetivos.length
      ? <ol className="pe-objetivos">{plan.objetivos.map(g => <Objetivo key={g.objetivo} g={g} onAsignar={asignar} ocupado={ocupado} />)}</ol>
      : <p className="da-empty"><Users size={16} aria-hidden="true" /> Ningún atleta tiene fallas corregibles en su último análisis.</p>}
    <dl className="pe-resto">
      {plan.sinFallas.length > 0 && <><dt>Sin fallas corregibles</dt><dd>{plan.sinFallas.map(a => a.name).join(', ')}</dd></>}
      {plan.noEvaluables.length > 0 && <><dt>Último video no evaluable (repetir la toma)</dt><dd>{plan.noEvaluables.map(a => a.name).join(', ')}</dd></>}
      {plan.sinAnalisis.length > 0 && <><dt>Sin análisis todavía</dt><dd>{plan.sinAnalisis.map(a => a.name).join(', ')}</dd></>}
    </dl>
  </div>;
}
