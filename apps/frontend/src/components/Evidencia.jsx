// Respaldo bibliográfico y asistente técnico (ADR-033).
import {useState} from 'react';
import {BookOpen,Sparkles,ShieldCheck,AlertTriangle} from 'lucide-react';
import {respaldoDe,bibliografiaDe,citaCorta} from '../services/evidencia.js';
import api from '../services/api.js';

function Citas({citas}){
 if(!citas?.length)return null;
 return <ol className="ev-citas">{citas.map(c=><li key={c.id}>{c.cita}{c.doi&&<> <a href={'https://doi.org/'+c.doi} target="_blank" rel="noreferrer">doi:{c.doi}</a></>}</li>)}</ol>;
}

function Bloque({titulo,b}){
 if(!b)return null;
 return <div className="ev-bloque">
  <div className="ev-cabecera"><strong>{titulo}</strong><span className={'mh-chip '+b.tono}>{b.etiqueta}</span></div>
  <p>{b.texto}</p>
  <details><summary>Referencias ({b.citas.length})</summary><Citas citas={b.citas}/></details>
 </div>;
}

/** Respaldo de la prescripción principal: ¿la falla importa? ¿los ejercicios funcionan? */
export function RespaldoEvidencia({analysis}){
 const r=respaldoDe(analysis);
 if(!r)return null;
 return <section className="ev-respaldo" aria-label="Respaldo bibliográfico">
  <h3><BookOpen size={16} aria-hidden="true"/> Respaldo bibliográfico</h3>
  {r.prioridadBaja&&<p className="ev-aviso"><AlertTriangle size={15} aria-hidden="true"/> La evidencia no respalda que esta falla limite el rendimiento: trabajarla después de las demás.</p>}
  <Bloque titulo="¿Importa esta falla?" b={r.relevancia}/>
  <Bloque titulo="¿Los ejercicios la corrigen?" b={r.correccion}/>
  <Bloque titulo="Escolares" b={r.escolares}/>
 </section>;
}

/** Asistente técnico: explica el análisis y responde preguntas, citando solo la base de evidencia. */
export function AsistenteTecnico({sessionId,analysis}){
 const [pregunta,setPregunta]=useState('');
 const [estado,setEstado]=useState({cargando:false,error:'',r:null});
 const biblio=bibliografiaDe(analysis);
 if(!analysis?.recomendaciones)return null;
 async function consultar(conPregunta){
  setEstado({cargando:true,error:'',r:null});
  try{
   const r=await api.sessions.asistente(sessionId,conPregunta?pregunta.trim():'');
   setEstado({cargando:false,error:'',r});
  }catch(e){setEstado({cargando:false,error:e.message,r:null});}
 }
 const ref=ids=>ids?.length?<sup className="ev-ref">{ids.map(id=>citaCorta(biblio.get(id)?.cita)||id).join('; ')}</sup>:null;
 const r=estado.r;
 return <section className="ev-asistente" aria-label="Asistente técnico">
  <h3><Sparkles size={16} aria-hidden="true"/> Asistente técnico</h3>
  <p className="ev-nota">Explica este análisis usando solo la base de evidencia de MetaHub. Es una propuesta: tú decides qué asignar. Las preguntas libres usan Claude y requieren que el servidor tenga la clave de la API.</p>
  <div className="ev-acciones">
   <button type="button" className="secondary-button" disabled={estado.cargando} onClick={()=>consultar(false)}>Explicar fallas y plan</button>
  </div>
  <form onSubmit={e=>{e.preventDefault();if(pregunta.trim())consultar(true);}}>
   <label className="form-field"><span>Pregunta sobre este análisis (sin nombres ni datos personales)</span>
    <textarea maxLength={500} value={pregunta} onChange={e=>setPregunta(e.target.value)} disabled={estado.cargando}/></label>
   <button className="secondary-button" disabled={estado.cargando||!pregunta.trim()}>Preguntar</button>
  </form>
  {estado.cargando&&<p role="status" className="mh-empty-line">Consultando al asistente…</p>}
  {estado.error&&<p role="alert" className="da-empty">{estado.error}</p>}
  {r&&<div className="ev-respuesta" role="status">
   {r.fuera_de_alcance&&<p className="ev-aviso"><AlertTriangle size={15} aria-hidden="true"/> Esta pregunta no se puede responder con este análisis.</p>}
   <p><strong>{r.resumen}</strong></p>
   <ul>{r.explicacion.map((p,i)=><li key={i}>{p.texto}{ref(p.citas)}{!p.citas.length&&r.modelo!=='reglas'&&<span className="mh-chip muted">sin cita</span>}</li>)}</ul>
   {r.plan.length>0&&<><h4>Ejercicios propuestos</h4><ul>{r.plan.map((p,i)=><li key={i}><strong>{p.catalogo_id}</strong> · {p.motivo}{ref(p.citas)}</li>)}</ul></>}
   {r.advertencias.length>0&&<ul className="ev-advertencias">{r.advertencias.map((a,i)=><li key={i}>{a}</li>)}</ul>}
   <p className="ev-verificacion"><ShieldCheck size={14} aria-hidden="true"/> {r.verificacion.fiel
     ?'Todas las citas y ejercicios están en la base de evidencia.'
     :`Se descartaron ${r.verificacion.citas_descartadas.length+r.verificacion.ejercicios_descartados.length} elementos que no estaban en la base.`}
    {' '}{r.modelo==='reglas'?'Explicación armada por reglas desde las fichas de evidencia, sin IA.':`Redactado con Claude (${r.modelo}).`} Base de evidencia {r.version_evidencia||'—'}.</p>
  </div>}
 </section>;
}
