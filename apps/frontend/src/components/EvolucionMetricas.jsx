import {useId,useMemo,useState} from 'react';
import {
 METRICAS_EVOLUCION, compararMetricas, exportarMetricasCsv, historialMetricas, puntosMetrica
} from '../services/evolucionMetricas.js';

const fecha = v => new Date(v).toLocaleDateString('es-CL', {day:'2-digit',month:'short',year:'numeric'});
const numero = v => v.toLocaleString('es-CL', {maximumFractionDigits:1});
const grados = v => v == null ? 'Sin medición' : numero(v) + '°';

function descargarCsv(historial) {
 const url = URL.createObjectURL(new Blob(['\uFEFF', exportarMetricasCsv(historial)], {type:'text/csv;charset=utf-8'}));
 const link = document.createElement('a');
 link.href = url;
 link.download = 'metahub-evolucion-tecnica.csv';
 document.body.appendChild(link);
 link.click();
 link.remove();
 window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ComparacionMetricas({historial}) {
 const [seleccionA, setSeleccionA] = useState('');
 const [seleccionB, setSeleccionB] = useState('');
 if (historial.length < 2) return <p className="ipt-note">Se necesitan dos sesiones con mediciones para comparar.</p>;

 const buscarSesion = id => historial.find(s => String(s.id) === id);
 const sesionA = buscarSesion(seleccionA) ?? historial.at(-2);
 const sesionB = buscarSesion(seleccionB) ?? historial.at(-1);
 const comparacion = compararMetricas(sesionA, sesionB);
 const opciones = historial.map(s => (
  <option key={s.id} value={String(s.id)}>{fecha(s.fecha)} · #{s.id}</option>
 ));

 return <div className="metrica-comparacion">
  <h3>Comparar sesiones</h3>
  <div className="metrica-comparacion-selectores">
   <label className="form-field"><span>Sesión A</span><select value={String(sesionA.id)} onChange={e => setSeleccionA(e.target.value)}>{opciones}</select></label>
   <label className="form-field"><span>Sesión B</span><select value={String(sesionB.id)} onChange={e => setSeleccionB(e.target.value)}>{opciones}</select></label>
  </div>
  {comparacion.length ? (
   <div className="metrica-tabla"><table aria-label="Comparación de medias por sesión">
    <thead><tr><th scope="col">Métrica</th><th scope="col">Sesión A</th><th scope="col">Sesión B</th><th scope="col">Cambio (B − A)</th></tr></thead>
    <tbody>{comparacion.map(({clave, nombre, a, b, diferencia}) => (
     <tr key={clave}><th scope="row">{nombre}</th><td>{grados(a)}</td><td>{grados(b)}</td>
      <td>{diferencia == null ? 'Sin comparación' : (diferencia > 0 ? '+' : '') + grados(diferencia)}</td></tr>
    ))}</tbody>
   </table></div>
  ) : <p role="status">Selecciona dos sesiones distintas.</p>}
 </div>;
}

export default function EvolucionMetricas({sessions}) {
 const [clave,setClave]=useState(METRICAS_EVOLUCION[0].clave), id=useId();
 const historial = useMemo(() => historialMetricas(sessions), [sessions]);
 const metrica=METRICAS_EVOLUCION.find(m=>m.clave===clave), puntos=puntosMetrica(historial,clave);
 const valores=puntos.map(p=>p.valor), min=puntos.length?Math.floor((Math.min(...valores)-5)/5)*5:0;
 const max=puntos.length?Math.ceil((Math.max(...valores)+5)/5)*5:10;
 const inicio=Date.parse(puntos[0]?.fecha), fin=Date.parse(puntos.at(-1)?.fecha);
 const x=p=>inicio===fin?300:45+(Date.parse(p.fecha)-inicio)*510/(fin-inicio), y=v=>170-(v-min)/(max-min)*140;
 const linea=puntos.map((p,i)=>`${i?'L':'M'} ${x(p)} ${y(p.valor)}`).join(' ');
 return <section className="panel-card metrica-evolucion" aria-labelledby={id+'-titulo'}>
  <div className="ipt-panel-head"><div><span className="eyebrow">SEGUIMIENTO LONGITUDINAL</span><h2 id={id+'-titulo'}>Evolución de la técnica</h2>
   <p>Revisa cómo cambian los ángulos medidos entre sesiones.</p></div>
   {historial.length > 0 && <button type="button" className="secondary-button" onClick={() => descargarCsv(historial)}>Descargar métricas (CSV)</button>}
  </div>
  <label className="form-field metrica-selector"><span>Métrica</span><select value={clave} onChange={e=>setClave(e.target.value)}>{METRICAS_EVOLUCION.map(m=><option key={m.clave} value={m.clave}>{m.nombre}</option>)}</select></label>
  {!puntos.length?<p className="ipt-chart-empty">Aún no hay mediciones de esta variable en sesiones con análisis v3.</p>:<>
   <div className="metrica-grafico"><svg viewBox="0 0 600 205" role="img" aria-label={`${metrica.nombre}: ${puntos.length} mediciones en grados. Los valores y fechas aparecen en la tabla siguiente.`}>
    {[0,.5,1].map(t=>{const v=min+(max-min)*t;return <g key={t}><line className="ipt-grid" x1="45" x2="555" y1={y(v)} y2={y(v)}/><text className="ipt-axis" x="38" y={y(v)} textAnchor="end" dy=".32em">{numero(v)}°</text></g>})}
    {puntos.length>1&&<path className="ipt-line" d={linea}/>}
    {puntos.map(p=><circle key={p.id} className="ipt-dot" cx={x(p)} cy={y(p.valor)} r="5"><title>{fecha(p.fecha)}: {numero(p.valor)}°</title></circle>)}
    <text className="ipt-axis" x={x(puntos[0])} y="195" textAnchor={inicio===fin?'middle':'start'}>{fecha(puntos[0].fecha)}</text>
    {inicio!==fin&&<text className="ipt-axis" x="555" y="195" textAnchor="end">{fecha(puntos.at(-1).fecha)}</text>}
   </svg></div>
   <details className="metrica-detalle"><summary>Ver valores por sesión ({puntos.length})</summary><div className="metrica-tabla"><table><thead><tr><th>Fecha</th><th>Sesión</th><th>Ángulo</th></tr></thead><tbody>{puntos.map(p=><tr key={p.id}><td>{fecha(p.fecha)}</td><td>#{p.id}</td><td>{numero(p.valor)}°</td></tr>)}</tbody></table></div></details>
  </>}
  {historial.length > 0 && <ComparacionMetricas historial={historial}/>}
  <p className="ipt-note">Se muestran medias por paso del método v3. Las diferencias son descriptivas y deben revisarse considerando las condiciones de captura.</p>
 </section>;
}
