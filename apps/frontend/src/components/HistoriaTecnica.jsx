// Historia técnica (ADR-031): el recorrido de cada falla del atleta, de la detección a la corrección.
import { useEffect, useState } from 'react';
import { loadCollaboration } from '../services/collaboration.js';
import { TEXTO_SITUACION, historiaTecnica } from '../services/historiaTecnica.js';

const fecha = d => (d ? new Date(d).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }) : '—');
const z1 = v => (typeof v === 'number' ? v.toLocaleString('es-CL', { maximumFractionDigits: 1, signDisplay: 'always' }) : '');
const CLASE = {
  falla: 'Falla', dudosa: 'Fuera de 2 DE sin confirmar', ok: 'Dentro de la referencia',
  no_comparable: 'No comparable en esa sesión', sin_dato: 'Sin dato'
};

/**
 * @param sessions sesiones del atleta con su análisis
 * @param athleteId atleta (entrenador); sin él se leen las tareas del propio atleta (portal)
 * @param simple   vista del atleta, en lenguaje llano
 */
export default function HistoriaTecnica({ sessions, athleteId = null, simple = false }) {
  const [tareas, setTareas] = useState([]);
  useEffect(() => {
    const abort = new AbortController();
    loadCollaboration(athleteId, abort.signal).then(d => setTareas(d.tasks || [])).catch(() => setTareas([]));
    return () => abort.abort();
  }, [athleteId]);

  const historia = historiaTecnica(sessions, tareas);
  if (!historia.length) {
    return <p className="da-empty">{simple ? 'Todavía no hay fallas registradas en tus análisis.' : 'Ninguna falla registrada en los análisis con IPT v3 de este atleta.'}</p>;
  }
  return <div className="ht">
    <ul className="ht-lista">
      {historia.map(h => {
        const sit = TEXTO_SITUACION[h.situacion];
        return <li key={h.variable} className="ht-falla">
          <div className="ht-head">
            <strong>{h.etiqueta}</strong>
            <span className={'mh-chip ' + sit.tono}>{sit.texto}</span>
          </div>
          <ol className="ht-linea" aria-label={'Recorrido de ' + h.etiqueta}>
            {h.puntos.map(p => <li key={p.sesionId} className={'ht-punto is-' + p.clase}
              title={`${fecha(p.fecha)}: ${CLASE[p.clase]}${p.z != null ? ' (z ' + z1(p.z) + ')' : ''}`}>
              <span className="ht-marca" aria-hidden="true" />
              <small>{fecha(p.fecha)}</small>
              <span className="mh-visually-hidden">{CLASE[p.clase]}{p.z != null ? ', z ' + z1(p.z) : ''}</span>
              {!simple && p.z != null && <small className="ht-z">z {z1(p.z)}</small>}
            </li>)}
          </ol>
          <p className="ht-detalle">
            {h.detectada && <>{simple ? 'La detectamos el ' : 'Detectada el '}{fecha(h.detectada)}. </>}
            {h.nombreObjetivo && <>{simple ? 'Para corregirla: ' : 'Corrección: '}{h.nombreObjetivo.toLowerCase()}. </>}
            {h.objetivo && (h.ejercicios.total
              ? <>{h.ejercicios.total} {h.ejercicios.total === 1 ? 'ejercicio asignado' : 'ejercicios asignados'}, {h.ejercicios.completados} {h.ejercicios.completados === 1 ? 'completado' : 'completados'}.</>
              : <>{simple ? 'Aún no tienes ejercicios asignados para esto.' : 'Sin ejercicios asignados para esta corrección.'}</>)}
          </p>
        </li>;
      })}
    </ul>
    <p className="ht-leyenda" aria-hidden="true">
      <span><i className="is-falla" />Falla</span><span><i className="is-dudosa" />Sin confirmar</span>
      <span><i className="is-ok" />Dentro de la referencia</span><span><i className="is-no_comparable" />No comparable</span>
    </p>
    {!simple && <p className="da-note">"Corregida" exige que la variable vuelva a estar dentro de la referencia en la última sesión. Una falla confirmada con un z algo menor sigue como "persiste": esa baja puede ser variación.</p>}
  </div>;
}
