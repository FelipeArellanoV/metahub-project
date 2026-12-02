import {useCallback,useEffect,useRef,useState} from 'react';
import FotogramasClave from '../components/FotogramasClave.jsx';
import {useSearchParams} from 'react-router-dom';
import {Layout,PageHeader} from '../components/UI.jsx';
import {ClipboardCheck,ChevronDown} from 'lucide-react';
import {SkeletonList,cardVariants,listItemVariants,motion} from '../components/Motion.jsx';
import FeatureBanner from '../components/FeatureBanner.jsx';
import {clubRequest} from '../services/roster.js';
import {Link} from 'react-router-dom';
import {DetalleSesion,PorQue} from '../components/DetalleAnalisis.jsx';
import {RespaldoEvidencia,AsistenteTecnico} from '../components/Evidencia.jsx';
import VisualizacionesTecnicas from '../components/VisualizacionesTecnicas.jsx';
import { useCambios } from '../services/tiempoReal.js';
const labels={pending:'Pendiente de revisión',reviewed:'Revisada',requires_new_video:'Solicita nueva captura'};
const NIVEL_CORTO={completo:'Análisis completo',tecnico:'Análisis técnico',basico:'Análisis básico',descriptivo:'Descriptivo',no_analizable:'No analizable'};
const date=v=>new Date(v).toLocaleString('es-CL',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
function ReviewCard({session,tasks,canEdit,onReload,athleteId,coach,abiertaInicial=false}){
 const [abierta,setAbierta]=useState(abiertaInicial);
 const [pestana,setPestana]=useState('revision');
 const [status,setStatus]=useState(session.reviewStatus),[notes,setNotes]=useState(session.observations);
 const [title,setTitle]=useState(''),[details,setDetails]=useState(''),[due,setDue]=useState('');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [draftVersion,setDraftVersion]=useState(session.reviewVersion);
 const dirty=useRef(false);
 const receipts=useRef(new Map()),working=useRef(false);
 useEffect(()=>{
  if(!dirty.current){setStatus(session.reviewStatus);setNotes(session.observations);setDraftVersion(session.reviewVersion);}
 },[session.id,session.reviewVersion,session.reviewStatus,session.observations]);
 async function save(isTask){
  if(working.current)return false;working.current=true;setBusy(true);setError('');setNotice('');
  try{
   const body=isTask?{title,details,...(due?{dueAt:new Date(due).toISOString()}:{})}:
    {status,observations:notes,version:draftVersion};
   const signature=JSON.stringify({isTask,body});
   if(!receipts.current.has(signature))receipts.current.set(signature,crypto.randomUUID());
   await clubRequest('/reviews/'+session.id+(isTask?'/tasks':''),isTask?'POST':'PUT',{...body,requestId:receipts.current.get(signature)});
   receipts.current.delete(signature);
   if(!isTask)dirty.current=false;
   setNotice(isTask?'Ejercicio vinculado y guardado.':'Revisión guardada y visible para el alumno.');
   if(isTask){setTitle('');setDetails('');setDue('');}
   await onReload();return true;
  }catch(e){setError(e.message);return false;}finally{working.current=false;setBusy(false);}
 }
 const exercises=session.analysis?.prescripcion_completa?.ejercicios||[];
 const nivel=session.analysis?.nivel_analisis?.nivel;
 const completados=tasks.filter(t=>t.done).length;
 const PESTANAS=[['revision',coach&&canEdit?'Revisión':'Observación'],...(session.analysis?[['analisis','Análisis'],['evidencia','Evidencia']]:[]),['ejercicios','Ejercicios'+(tasks.length?' ('+tasks.length+')':'')]];
 const idBase='rev-'+session.id;
 return <motion.article className={'panel-card feature-review-card rv-card'+(abierta?' abierta':'')} layout="position" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.32}}>
  {/* Cabecera siempre visible: lo esencial de la sesión y un toque para abrirla (ordena la lista, UX 01-12). */}
  <button type="button" className="rv-cabecera" aria-expanded={abierta} aria-controls={idBase+'-cuerpo'} onClick={()=>setAbierta(v=>!v)}>
   <span className="rv-titulo"><h2>Sesión #{session.id}</h2><small>{date(session.sessionDate)}</small></span>
   <span className="rv-pills">
    <span className="feature-pill">{session.iptScore!=null?'IPT '+String(session.iptScore).replace('.',','):nivel?NIVEL_CORTO[nivel]||'Sin IPT':session.analysis?'Sin IPT':'Sin análisis'}</span>
    <span className={'feature-pill '+session.reviewStatus}>{labels[session.reviewStatus]}</span>
    {tasks.length>0&&<span className="feature-pill">{completados}/{tasks.length} ejercicios</span>}
   </span>
   <ChevronDown className="rv-flecha" size={20} aria-hidden="true"/>
  </button>
  {abierta&&<div id={idBase+'-cuerpo'} className="rv-cuerpo">
   <div className="da-tabs rv-tabs" role="tablist" aria-label={'Secciones de la sesión '+session.id}>
    {PESTANAS.map(([k,t])=><button key={k} type="button" role="tab" id={idBase+'-tab-'+k} aria-selected={pestana===k} aria-controls={idBase+'-panel'} onClick={()=>setPestana(k)}>{t}</button>)}
   </div>
   <div role="tabpanel" id={idBase+'-panel'} aria-labelledby={idBase+'-tab-'+pestana} className="rv-panel">
    {error&&<p role="alert" className="pv-error">{error}</p>}{notice&&<p role="status" className="pv-ok">{notice}</p>}

    {pestana==='revision'&&<>
     {session.analysis&&<section className="rv-seccion"><h3>Qué corregir</h3><PorQue analysis={session.analysis}/></section>}
     <section className="rv-seccion"><h3>{canEdit?'Tu revisión':'Observación del entrenador'}</h3>
      {session.reviewedAt&&<p className="rv-nota">Última revisión: {date(session.reviewedAt)}</p>}
      {canEdit?<form onSubmit={e=>{e.preventDefault();save(false);}} className="rv-form">
       <label className="form-field"><span>Estado de revisión</span><select disabled={busy} value={status} onChange={e=>{dirty.current=true;setStatus(e.target.value);}}>
        {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
       </select></label>
       <label className="form-field"><span>Observaciones para el alumno</span><textarea disabled={busy} required={status!=='pending'} maxLength={3000} value={notes} onChange={e=>{dirty.current=true;setNotes(e.target.value);}} className="mh-textarea-tall"/></label>
       {draftVersion!==session.reviewVersion && <p role="alert">La revisión cambió en otra ventana. Tus observaciones sin guardar se conservan; carga la revisión actual antes de volver a guardar.</p>}
       <button disabled={busy} className="primary-button">Guardar revisión</button>
       <button type="button" className="text-button mh-text-action" disabled={busy} onClick={()=>{
        dirty.current=false;setStatus(session.reviewStatus);setNotes(session.observations);setDraftVersion(session.reviewVersion);setError('');
       }}>Cargar revisión actual (descarta el borrador)</button>
      </form>:<p className="mh-prewrap">{session.observations||'Sin observaciones publicadas.'}</p>}
     </section>
    </>}

    {pestana==='analisis'&&session.analysis&&<>
     <section className="rv-seccion"><h3>Resultado del análisis</h3>
      <DetalleSesion analysis={session.analysis} idBase={idBase} porQue={false} sessionId={session.id}/>
     </section>
     <section className="rv-seccion"><h3>Visualizaciones</h3>
      <VisualizacionesTecnicas sessionId={session.id} analysis={session.analysis} conVideo={session.tieneVideo!==false}/>
      <FotogramasClave sessionId={session.id} analysis={session.analysis}/>
     </section>
     <Link className="secondary-button rv-informe" to={'/informe?'+(coach?'athleteId='+athleteId+'&':'')+'sessionId='+session.id}>Informe PDF</Link>
    </>}

    {pestana==='evidencia'&&session.analysis&&<>
     <RespaldoEvidencia analysis={session.analysis}/>
     {canEdit&&coach&&<AsistenteTecnico sessionId={session.id} analysis={session.analysis}/>}
    </>}

    {pestana==='ejercicios'&&<section className="rv-seccion"><h3>Ejercicios vinculados</h3>
     {!tasks.length?<p className="rv-nota">Aún no hay ejercicios vinculados a esta sesión.</p>:<p className="rv-nota">{completados} completados de {tasks.length} asignados.</p>}
     <ul className="feature-linked-tasks">{tasks.map(t=><li key={t.id}><strong>{t.title}</strong> · {t.done?'Completado':'Pendiente'}
      <p className="mh-prewrap">{t.details}</p>{t.dueAt&&<p>Fecha objetivo: {date(t.dueAt)}</p>}</li>)}</ul>
     {canEdit&&<details className="mh-collapsible"><summary>Vincular un ejercicio a esta sesión</summary><form onSubmit={e=>{e.preventDefault();save(true);}} className="rv-form">
      {Array.isArray(exercises)&&exercises.length>0&&<label className="form-field"><span>Tomar como base una sugerencia del análisis</span>
       <select disabled={busy} defaultValue="" onChange={e=>{
        if(!e.target.value)return;
        const d=exercises[Number(e.target.value)];if(!d)return;
        setTitle(String(d.nombre||'Ejercicio').slice(0,160));
        setDetails([d.protocolo,d.foco].filter(Boolean).join(' · ').slice(0,2000));
       }}><option value="">Seleccionar sugerencia</option>{exercises.map((d,i)=><option key={i} value={i}>{d.nombre||'Ejercicio '+(i+1)}</option>)}</select></label>}
      <p className="rv-nota">Revisa y ajusta la dosificación antes de asignar.</p>
      <label className="form-field"><span>Ejercicio</span><input disabled={busy} required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="form-field"><span>Indicaciones, series y descansos</span><textarea disabled={busy} required maxLength={2000} value={details} onChange={e=>setDetails(e.target.value)}/></label>
      <label className="form-field"><span>Fecha objetivo (opcional, hora local)</span><input disabled={busy} type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/></label>
      <button disabled={busy} className="primary-button">Asignar ejercicio vinculado</button>
     </form></details>}
    </section>}
   </div>
  </div>}
 </motion.article>;
}
export default function SessionReviews(){
 let coach=false;try{coach=JSON.parse(localStorage.getItem('metahub_user')||'{}').role==='entrenador';}catch{}
 const [query,setQuery]=useSearchParams(),[athletes,setAthletes]=useState([]),[id,setId]=useState(query.get('athleteId')||'');
 const [data,setData]=useState(null),[error,setError]=useState(''),[filter,setFilter]=useState('all');
 const generation=useRef(0);
 const selectedSession=query.get('sessionId');
 useEffect(()=>{
  if(!coach)return;
  const abort=new AbortController();
  clubRequest('/roster','GET',undefined,abort.signal).then(r=>{
   setAthletes(r.athletes);setId(v=>r.athletes.some(a=>String(a.id)===v)?v:r.athletes[0]?String(r.athletes[0].id):'');
  }).catch(e=>{if(e.name!=='AbortError')setError(e.message);});
  return()=>abort.abort();
 },[coach]);
 const reload=useCallback(async()=>{
  if(coach&&!id)return;const current=++generation.current;
  try{
   const result=await clubRequest('/reviews'+(coach?'?athleteId='+encodeURIComponent(id):''));
   if(current===generation.current){setData(result);setError('');}
  }catch(e){if(current===generation.current){setData(null);setError(e.message);}}
 },[coach,id]);
 useEffect(()=>{
  setData(null);reload();const timer=setInterval(()=>{if(!document.hidden)reload();},15000);
  return()=>{clearInterval(timer);generation.current++;};
 },[reload]);
 // Tiempo real (ADR-040): un análisis, una revisión, un ejercicio o la carga del atleta aparecen al instante.
 useCambios(['revision','analisis','subida','colaboracion','carga'],()=>reload());
 const visible=data?.sessions.filter(s=>(filter==='all'||s.reviewStatus===filter)&&(!selectedSession||String(s.id)===selectedSession))||[];
 return <Layout><div className="feature-page feature-reviews"><PageHeader eyebrow="ANÁLISIS" title={coach?'Revisiones':'Revisiones y plan'}
 description="Observaciones del entrenador y ejercicios vinculados a cada evaluación."
 action={<button className="secondary-button" type="button" onClick={reload}>Actualizar</button>}/>
 <FeatureBanner icon={ClipboardCheck} title={coach?'Una revisión que se convierte en progreso':'Tu entrenador acompaña cada sesión'}
  description="Observaciones claras y ejercicios conectados con cada evaluación."
  stats={[{label:'Sesiones',value:data?data.sessions.length:'—'},{label:'Revisadas',value:data?data.sessions.filter(s=>s.reviewStatus==='reviewed').length:'—'},{label:'Ejercicios',value:data?data.tasks.length:'—'}]}/>
 {/* Barra única: atleta y filtro (UX 01-12). Los totales ya están en el encabezado. */}
 <div className="rv-filtros">
 {coach&&<label className="form-field"><span>Atleta</span><select value={id} onChange={e=>{generation.current++;setData(null);setId(e.target.value);setQuery({athleteId:e.target.value});}}>
 <option value="">Seleccionar atleta</option>{athletes.map(a=><option key={a.id} value={a.id}>{a.name}{a.canEdit?' · A mi cargo':' · Club: solo lectura'}</option>)}</select></label>}
 {data&&<label className="form-field"><span>Mostrar</span><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas las sesiones</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
 </div>
 {error&&<p role="alert">{error}</p>}
 {!data&&!error&&(!coach||id)&&<div className="panel-card" style={{margin:'20px 0'}}><SkeletonList rows={2} label="Cargando revisiones…"/></div>}
 {data&&<>
 {coach&&!data.athlete.canEdit&&<p className="rv-nota">Solo lectura: el entrenador responsable realiza las revisiones y asignaciones.</p>}
 <div className="rv-lista">
 {!visible.length&&<p>No hay sesiones para este filtro.</p>}
 {visible.map(s=><ReviewCard key={s.id} session={s} tasks={data.tasks.filter(t=>t.sessionId===s.id)} canEdit={data.athlete.canEdit} onReload={reload} athleteId={data.athlete.id} coach={coach}
  abiertaInicial={s.id===(visible.find(x=>x.reviewStatus==='pending')||visible[0])?.id}/>)}
 </div></>}
 </div></Layout>;
}
