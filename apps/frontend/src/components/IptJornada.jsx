// IPT de la jornada (ADR-050): las pasadas válidas de un mismo día, combinadas con un modelo de dos niveles.
import { useEffect, useState } from 'react';
import { clubRequest } from '../services/roster.js';
import { fechaJornada, resumenJornada } from '../services/jornada.js';

const ipt1 = v => v.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function IptJornada({ athleteId }) {
  const [estado, setEstado] = useState({ cargando: true, jornadas: [], error: null });
  useEffect(() => {
    if (!athleteId) return undefined;
    const abort = new AbortController();
    setEstado({ cargando: true, jornadas: [], error: null });
    clubRequest('/videos/jornadas?athleteId=' + encodeURIComponent(athleteId), 'GET', undefined, abort.signal)
      .then(d => setEstado({ cargando: false, jornadas: (d.jornadas || []).map(resumenJornada), error: null }))
      .catch(e => { if (e.name !== 'AbortError') setEstado({ cargando: false, jornadas: [], error: e.message }); });
    return () => abort.abort();
  }, [athleteId]);

  if (estado.cargando) return <p className="da-empty" role="status">Calculando jornadas…</p>;
  if (estado.error) return <p className="da-empty">{estado.error}</p>;
  if (!estado.jornadas.length) {
    return <p className="da-empty">Aún no hay días con 2 o más pasadas analizadas. Graba 3 pasadas por jornada, con la cámara en el mismo lugar.</p>;
  }
  return <ul className="ht-lista jr-lista">
    {estado.jornadas.map(j => <li key={j.dia} className="ht-falla jr-dia">
      <div className="ht-head">
        <strong>{fechaJornada(j.dia)}</strong>
        {j.ipt != null
          ? <span className="mh-chip ok">IPT {ipt1(j.ipt)}</span>
          : <span className="mh-chip muted">Sin IPT</span>}
      </div>
      {j.disponible
        ? <p className="ht-detalle">
            {j.pasadas} pasadas · {j.pasos} pasos · <strong>{j.comparables} de {j.evaluables}</strong> variables comparables.
            {j.ipt == null && j.motivo ? ' ' + j.motivo : ''}
          </p>
        : <p className="ht-detalle">{j.motivo}</p>}
      {j.fallas.length > 0 && <ul className="jr-fallas">
        {j.fallas.map(f => <li key={f.variable}>
          <span className="mh-chip bad">Falla</span> {f.etiqueta}
          {f.de ? <small> · fuera de la referencia en {f.mismaDireccion ?? f.enPasadas} de {f.de} pasadas{f.enPasadas < f.de ? ` (confirmada por sí sola en ${f.enPasadas}; la jornada suma sus pasos)` : ''}</small> : null}
        </li>)}
      </ul>}
      {j.disponible && !j.fallas.length && j.ipt != null && <p className="ht-detalle">Sin fallas confirmadas en la jornada.</p>}
      {j.ejercicios.length > 0 && <p className="ht-detalle">Corrección sugerida: {j.objetivo ? j.objetivo.toLowerCase() + '. ' : ''}Ejercicios: {j.ejercicios.join(', ')}. El entrenador revisa antes de asignarlos.</p>}
      {j.excluidas.length > 0 && <details className="jr-excluidas"><summary>{j.excluidas.length} {j.excluidas.length === 1 ? 'pasada no incluida' : 'pasadas no incluidas'}</summary>
        <ul>{j.excluidas.map(e => <li key={e.session_id}>Sesión {e.session_id}: {e.motivo}</li>)}</ul>
      </details>}
    </li>)}
  </ul>;
}
