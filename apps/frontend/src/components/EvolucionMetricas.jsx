import {useId,useState} from 'react';
import {METRICAS_EVOLUCION,serieMetrica} from '../services/evolucionMetricas.js';

const fecha = v => new Date(v).toLocaleDateString('es-CL', {day:'2-digit',month:'short',year:'numeric'});
const numero = v => v.toLocaleString('es-CL', {maximumFractionDigits:1});

export default function EvolucionMetricas({sessions}) {
 const [clave,setClave]=useState(METRICAS_EVOLUCION[0].clave), id=useId();
 const metrica=METRICAS_EVOLUCION.find(m=>m.clave===clave), puntos=serieMetrica(sessions,clave);
 const valores=puntos.map(p=>p.valor), min=puntos.length?Math.floor((Math.min(...valores)-5)/5)*5:0;
 const max=puntos.length?Math.ceil((Math.max(...valores)+5)/5)*5:10;
 const x=i=>puntos.length===1?300:45+i*510/(puntos.length-1), y=v=>170-(v-min)/(max-min)*140;
 const linea=puntos.map((p,i)=>`${i?'L':'M'} ${x(i)} ${y(p.valor)}`).join(' ');
 return <section className="panel-card metrica-evolucion" aria-labelledby={id+'-titulo'}>
  <div className="ipt-panel-head"><div><span className="eyebrow">SEGUIMIENTO LONGITUDINAL</span><h2 id={id+'-titulo'}>Evolución de la técnica</h2>
   <p>Revisa cómo cambian los ángulos medidos en tus sesiones.</p></div></div>
  <label className="form-field metrica-selector"><span>Métrica</span><select value={clave} onChange={e=>setClave(e.target.value)}>{METRICAS_EVOLUCION.map(m=><option key={m.clave} value={m.clave}>{m.nombre}</option>)}</select></label>
  {!puntos.length?<p className="ipt-chart-empty">Aún no hay mediciones de esta variable en sesiones con análisis v3.</p>:<>
   <div className="metrica-grafico"><svg viewBox="0 0 600 205" role="img" aria-label={`${metrica.nombre}: ${puntos.length} mediciones en grados. Los valores y fechas aparecen en la tabla siguiente.`}>
    {[0,.5,1].map(t=>{const v=min+(max-min)*t;return <g key={t}><line className="ipt-grid" x1="45" x2="555" y1={y(v)} y2={y(v)}/><text className="ipt-axis" x="38" y={y(v)} textAnchor="end" dy=".32em">{numero(v)}°</text></g>})}
    {puntos.length>1&&<path className="ipt-line" d={linea}/>}
    {puntos.map((p,i)=><circle key={p.id} className="ipt-dot" cx={x(i)} cy={y(p.valor)} r="5"><title>{fecha(p.fecha)}: {numero(p.valor)}°</title></circle>)}
    <text className="ipt-axis" x="45" y="195">{fecha(puntos[0].fecha)}</text>
    {puntos.length>1&&<text className="ipt-axis" x="555" y="195" textAnchor="end">{fecha(puntos.at(-1).fecha)}</text>}
   </svg></div>
   <details className="metrica-detalle"><summary>Ver valores por sesión ({puntos.length})</summary><div className="metrica-tabla"><table><thead><tr><th>Fecha</th><th>Sesión</th><th>Ángulo</th></tr></thead><tbody>{puntos.map(p=><tr key={p.id}><td>{fecha(p.fecha)}</td><td>#{p.id}</td><td>{numero(p.valor)}°</td></tr>)}</tbody></table></div></details>
  </>}
  <p className="ipt-note">Se muestran medias por paso del método v3. Las diferencias son descriptivas y deben revisarse considerando las condiciones de captura.</p>
 </section>;
}
