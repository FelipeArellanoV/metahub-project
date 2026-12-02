// Respaldo bibliográfico y asistente técnico (ADR-033).
import {useEffect,useState} from 'react';
import {BookOpen,Sparkles,ShieldCheck,AlertTriangle,Database,Scale} from 'lucide-react';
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

// Preguntas frecuentes (ADR-042): mismas claves que api-backend/src/services/preguntasFrecuentes.js.
export const PREGUNTAS_FRECUENTES = [
 ['prioridad','¿Qué corrijo primero y por qué?'],['importa','¿Estas fallas importan para el rendimiento?'],
 ['ejercicios','¿Los ejercicios propuestos funcionan?'],['velocidad','¿Qué entrenamiento mejora más la velocidad?'],
 ['indicaciones','¿Cómo le doy las indicaciones al atleta?'],['escolar','¿Sirve la referencia para un escolar?'],
 ['asimetria','¿Debo corregir la diferencia entre piernas?'],['lesion','¿Hay riesgo de lesión?'],
 ['medicion','¿Por qué no se pudo medir todo?'],['confianza','¿Cuánto confío en este resultado?'],
 ['repetir','¿Cuándo grabo el próximo video?']
];
const ORIGEN={
 analisis:{icono:Database,etiqueta:'Dato de este análisis',tono:'muted'},
 criterio:{icono:Scale,etiqueta:'Criterio de VeloPist (sin estudio)',tono:'warn'}
};
const TONO_NIVEL={A:'ok',B:'ok',C:'warn',D:'warn',en_contra:'bad'};

/** Respuesta a una pregunta frecuente: cada párrafo con su origen y la evidencia con nivel y referencias con DOI. */
function RespuestaFrecuente({r}){
 const numero=new Map(r.referencias.map((x,i)=>[x.id,i+1]));
 return <div className="ev-respuesta ev-frecuente" role="status">
  <p><strong>{r.pregunta}</strong></p>
  {r.parrafos.map((p,i)=>{
   const o=ORIGEN[p.origen];const Icono=o?.icono;
   return <div key={i} className={'ev-parrafo '+p.origen}>
    <span className={'mh-chip '+(o?o.tono:TONO_NIVEL[p.nivel]||'muted')}>{Icono&&<Icono size={12} aria-hidden="true"/>}{o?o.etiqueta:p.nivel_texto}</span>
    <p>{p.texto}{p.citas?.length>0&&<sup className="ev-ref">[{p.citas.map(c=>numero.get(c)).join(', ')}]</sup>}</p>
   </div>;})}
  {r.referencias.length>0&&<details open><summary>Referencias ({r.referencias.length})</summary>
   <ol className="ev-citas">{r.referencias.map(c=><li key={c.id}>{c.cita}{c.doi&&<> <a href={'https://doi.org/'+c.doi} target="_blank" rel="noreferrer">doi:{c.doi}</a></>}</li>)}</ol>
  </details>}
  <p className="ev-verificacion"><ShieldCheck size={14} aria-hidden="true"/> Respuesta armada por reglas, sin IA, solo con este análisis y la base de evidencia {r.version_evidencia}. {r.validacion_bibliografica}{r.descartados?` Se descartaron ${r.descartados} afirmaciones sin respaldo.`:''}</p>
 </div>;
}

/** Asistente técnico: explica el análisis y responde preguntas, citando solo la base de evidencia. */
export function AsistenteTecnico({sessionId,analysis}){
 const [pregunta,setPregunta]=useState('');
 const [estado,setEstado]=useState({cargando:false,error:'',r:null});
 const [frecuente,setFrecuente]=useState({cargando:null,error:'',r:null});
 const [conIA,setConIA]=useState(false);
 useEffect(()=>{let vivo=true;fetch('/api/privacidad').then(r=>r.ok?r.json():null).then(d=>{if(vivo)setConIA(Boolean(d?.asistenteIA));}).catch(()=>{});return()=>{vivo=false;};},[]);
 async function preguntarFrecuente(id){
  setFrecuente({cargando:id,error:'',r:null});
  try{setFrecuente({cargando:null,error:'',r:await api.sessions.asistenteFrecuente(sessionId,id)});}
  catch(e){setFrecuente({cargando:null,error:e.message,r:null});}
 }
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
  <p className="ev-nota">Responde sobre este análisis usando solo la base de evidencia de VeloPist: 20 referencias verificadas en Crossref, cada una con su DOI. Es una propuesta: tú decides qué asignar.</p>
  <div className="ev-frecuentes" role="group" aria-label="Preguntas frecuentes">
   {PREGUNTAS_FRECUENTES.map(([id,t])=><button key={id} type="button" className={'ev-chip'+(frecuente.r&&frecuente.r.pregunta===t?' activo':'')}
    aria-pressed={Boolean(frecuente.r&&frecuente.r.pregunta===t)} disabled={Boolean(frecuente.cargando)} onClick={()=>preguntarFrecuente(id)}>{frecuente.cargando===id?'Buscando…':t}</button>)}
  </div>
  {frecuente.error&&<p role="alert" className="da-empty">{frecuente.error}</p>}
  {frecuente.r&&<RespuestaFrecuente r={frecuente.r}/>}
  <div className="ev-acciones">
   <button type="button" className="secondary-button" disabled={estado.cargando} onClick={()=>consultar(false)}>Explicar todas las fallas y el plan</button>
  </div>
  {conIA&&<form onSubmit={e=>{e.preventDefault();if(pregunta.trim())consultar(true);}}>
   <label className="form-field"><span>Otra pregunta, redactada con Claude (sin nombres ni datos personales)</span>
    <textarea maxLength={500} value={pregunta} onChange={e=>setPregunta(e.target.value)} disabled={estado.cargando}/></label>
   <button className="secondary-button" disabled={estado.cargando||!pregunta.trim()}>Preguntar</button>
  </form>}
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
