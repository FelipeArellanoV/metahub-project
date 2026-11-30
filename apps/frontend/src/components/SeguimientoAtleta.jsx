// Seguimiento del atleta (ADR-030): carga percibida de la sesión y línea base personal.
import { useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Flag } from 'lucide-react';
import { ESCALA_RPE, ZONAS_MOLESTIA, guardarCarga, lecturaCarga, textoRpe, textoZona } from '../services/cargaSesion.js';
import { comparacionConLineaBase } from '../services/lineaBase.js';

const fecha = d => (d ? new Date(d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const f1 = v => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—');

/** Resumen breve de la carga para una lista de sesiones. */
export function ChipCarga({ carga }) {
  if (!carga) return null;
  const molestia = carga.molestia && carga.molestia !== 'ninguna';
  return <span className={'mh-chip ' + (molestia ? 'bad' : carga.rpe >= 7 ? 'warn' : 'muted')}>
    RPE {carga.rpe}/10{molestia ? ' · molestia' : ''}
  </span>;
}

/** Avisos de la carga junto al análisis: la molestia primero (seguridad), luego el contexto de fatiga. */
export function AvisosCarga({ carga }) {
  const avisos = lecturaCarga(carga);
  if (!avisos.length) return null;
  return <ul className="sa-avisos">
    {avisos.map(a => <li key={a.tono} className={'mh-notice ' + (a.tono === 'bad' ? 'bad' : 'warn')}>
      <AlertTriangle size={16} aria-hidden="true" /><span>{a.texto}</span>
    </li>)}
  </ul>;
}

/**
 * Registro de la carga de una sesión: RPE CR-10 de la sesión completa (unos 30 minutos después) y molestia.
 * `editable` = el entrenador responsable o el propio atleta. Sin permiso se muestra solo lo registrado.
 */
export function RegistroCarga({ sessionId, carga, editable, onSaved, titulo = 'Carga de la sesión' }) {
  const [rpe, setRpe] = useState(carga ? String(carga.rpe) : '');
  const [molestia, setMolestia] = useState(carga?.molestia || 'ninguna');
  const [nota, setNota] = useState(carga?.nota || '');
  const [estado, setEstado] = useState({ status: 'idle', mensaje: '' });
  const idBase = 'carga-' + sessionId;

  if (!editable) {
    return carga ? <div className="sa-carga">
      <h4>{titulo}</h4>
      <p>Esfuerzo {carga.rpe}/10 ({textoRpe(carga.rpe).toLowerCase()}) · {textoZona(carga.molestia)}{carga.nota ? ' · ' + carga.nota : ''}</p>
      <AvisosCarga carga={carga} />
    </div> : null;
  }

  const enviar = async e => {
    e.preventDefault();
    if (rpe === '') { setEstado({ status: 'error', mensaje: 'Elige el esfuerzo de la sesión.' }); return; }
    setEstado({ status: 'saving', mensaje: '' });
    try {
      const guardada = await guardarCarga(sessionId, { rpe: Number(rpe), molestia, nota });
      setEstado({ status: 'ok', mensaje: 'Carga guardada.' });
      onSaved?.(guardada);
    } catch (err) {
      setEstado({ status: 'error', mensaje: err.message });
    }
  };

  return <form className="sa-carga" onSubmit={enviar}>
    <h4>{titulo}</h4>
    <p className="da-note">¿Qué tan dura fue la sesión completa? Responder unos 30 minutos después de terminar (escala CR-10, Foster et al., 2001).</p>
    <div className="sa-carga-campos">
      <label htmlFor={idBase + '-rpe'}>Esfuerzo
        <select id={idBase + '-rpe'} value={rpe} onChange={e => setRpe(e.target.value)} required>
          <option value="">Elegir…</option>
          {ESCALA_RPE.map(e => <option key={e.valor} value={e.valor}>{e.valor} · {e.texto}</option>)}
        </select>
      </label>
      <label htmlFor={idBase + '-molestia'}>Molestia
        <select id={idBase + '-molestia'} value={molestia} onChange={e => setMolestia(e.target.value)}>
          {ZONAS_MOLESTIA.map(z => <option key={z.valor} value={z.valor}>{z.texto}</option>)}
        </select>
      </label>
      <label htmlFor={idBase + '-nota'} className="sa-carga-nota">Nota (opcional)
        <input id={idBase + '-nota'} value={nota} maxLength={140} onChange={e => setNota(e.target.value)} placeholder="Ej.: dormí poco, venía de un partido" />
      </label>
    </div>
    <div className="sa-carga-acciones">
      <button type="submit" className="secondary-button" disabled={estado.status === 'saving'}>
        <Activity size={16} aria-hidden="true" />{estado.status === 'saving' ? 'Guardando…' : carga ? 'Actualizar carga' : 'Guardar carga'}
      </button>
      {estado.mensaje && <small role={estado.status === 'error' ? 'alert' : 'status'} className={estado.status === 'error' ? 'sa-error' : 'sa-ok'}>
        {estado.status === 'ok' && <CheckCircle2 size={14} aria-hidden="true" />} {estado.mensaje}
      </small>}
    </div>
    <AvisosCarga carga={carga} />
  </form>;
}

/**
 * Línea base personal: la sesión más reciente frente a la primera evaluación v3 del atleta (o la que se elija).
 * `simple` = vista del atleta, en lenguaje llano y solo con los cambios reales.
 */
export function LineaBase({ sessions, simple = false }) {
  const [baseId, setBaseId] = useState(null);
  const c = comparacionConLineaBase(sessions, baseId);
  if (!c) {
    return <p className="da-empty">La línea base necesita al menos dos análisis evaluables (con IPT v3 y variables comparadas con la referencia); los videos de trote o con apoyos irregulares no cuentan. Con el próximo video aparecerá la comparación con la primera evaluación.</p>;
  }
  // Primero los cambios reales (IC sin superposición); el resto queda plegado para no esconderlos entre filas sin cambio.
  const reales = c.variables.filter(v => v.real === true);
  const resto = c.variables.filter(v => v.real !== true);
  const filas = reales;
  const fila = v => <li key={v.variable}>
    <span className="sa-base-var">{v.etiqueta}</span>
    <span className="sa-base-val">{f1(v.antes)}{v.unidad} → {f1(v.despues)}{v.unidad}</span>
    {v.lectura && <small className={'sa-base-lectura is-' + v.lectura.tono}>{v.lectura.texto}</small>}
  </li>;
  return <div className="sa-base">
    {!simple && c.opciones.length > 1 && <label className="sa-base-select">Comparar con
      <select value={String(c.base.id)} onChange={e => setBaseId(e.target.value)}>
        {c.opciones.map((o, i) => <option key={o.id} value={o.id}>Sesión #{o.id} · {fecha(o.fecha)}{i === 0 ? ' (primera)' : ''}</option>)}
      </select>
    </label>}
    {!simple && <p className="sa-base-lead">
      <Flag size={16} aria-hidden="true" />
      Línea base: sesión #{c.base.id} ({fecha(c.base.fecha)}) → sesión #{c.actual.id} ({fecha(c.actual.fecha)})
    </p>}
    {c.ipt && <div className="da-tiles">
      <div className="da-tile"><span className="da-tile-label">IPT línea base</span><span className="da-tile-value">{f1(c.ipt.base)}</span></div>
      <div className="da-tile"><span className="da-tile-label">IPT ahora</span><span className="da-tile-value">{f1(c.ipt.actual)}</span>
        <small>{c.ipt.criterio === 'mejora_real' ? 'Mejora real' : c.ipt.criterio === 'baja_real' ? 'Baja real' : c.ipt.criterio === 'sin_ic' ? 'Sin intervalo para confirmarlo' : 'Dentro de la variabilidad'}</small></div>
      <div className="da-tile"><span className="da-tile-label">Variables que mejoran</span><span className="da-tile-value">{c.resumen.mejoran}</span>
        <small>{c.resumen.empeoran} empeoran · {c.resumen.sinCambioReal} sin cambio real</small></div>
    </div>}
    {filas.length ? <ul className="sa-base-lista">{filas.map(fila)}</ul>
      : <p className="da-empty">{simple ? 'Todavía ningún cambio supera la variación entre tus pasos. Sigue practicando y vuelve a grabar.'
        : c.variables.length ? 'Ningún cambio supera todavía la variación entre pasos.' : 'Ninguna variable comparable en ambas sesiones.'}</p>}
    {!simple && resto.length > 0 && <details className="mh-collapsible">
      <summary>Ver {resto.length} {resto.length === 1 ? 'variable' : 'variables'} sin cambio real</summary>
      <ul className="sa-base-lista">{resto.map(fila)}</ul>
    </details>}
    <p className="da-note">Un cambio es real si los intervalos de confianza de los pasos no se superponen. La línea base compara al atleta consigo mismo: no depende de que la referencia sea de velocistas adultos.</p>
  </div>;
}
