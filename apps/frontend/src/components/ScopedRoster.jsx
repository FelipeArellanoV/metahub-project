import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Layout,PageHeader,StatCard} from './UI.jsx';
import {AlertTriangle,CalendarDays,ChevronDown,ChevronRight,FileText,GitCompare,RefreshCw,ShieldCheck,TrendingUp,User,Users,Video} from 'lucide-react';
import {avisosEquipo,totalesEquipo,ultimoAnalisis} from '../services/resumenEquipo.js';
import SessionVideo from './SessionVideo.jsx';
import {clubRequest} from '../services/roster.js';
import {AnimatePresence} from 'framer-motion';
import {Skeleton,cardVariants,listItemVariants,motion,staggerVariants} from './Motion.jsx';
import {EvolucionIpt,PerfilIpt} from './GraficosIpt.jsx';
import {CalidadToma,DatosSprint,DetalleSesion,PerfilComparado,ResumenAtleta,TablaDiferencias} from './DetalleAnalisis.jsx';
import {calidadToma,datosSprint} from '../services/detalleAnalisis.js';
import PerfilDeportivo from './PerfilDeportivo.jsx';
import {ChipCarga,LineaBase,RegistroCarga} from './SeguimientoAtleta.jsx';
import FotogramasClave from './FotogramasClave.jsx';
import HistoriaTecnica from './HistoriaTecnica.jsx';
import IptJornada from './IptJornada.jsx';
import {Flag} from 'lucide-react';
import {perfilDeAnalisis,serieEvolucion} from '../services/informeIpt.js';
import { useCambios } from '../services/tiempoReal.js';
import {imprimirPagina} from '../services/imprimir.js';
import EliminarSesion from './EliminarSesion.jsx';

const titles={home:'Inicio',compare:'Comparación de sesiones',priority:'Prioridad de apoyo',reports:'Ficha de progreso',sessions:'Sesiones',club:'Atletas del club'};
const date=v=>new Date(v).toLocaleString('es-CL');
/** Esqueleto con la forma del panel: indicadores, selector y ficha. Solo visual. */
function RosterSkeleton({stats}){
 return <div className="mh-roster-skeleton" role="status" aria-busy="true">
  <span className="mh-visually-hidden">Cargando atletas autorizados…</span>
  {stats&&<div className="stats-grid">{[0,1,2,3].map(i=><div className="stat-card mh-skeleton-card" key={i}>
   <Skeleton width={44} height={44} radius={12}/><div className="mh-skeleton-stack"><Skeleton width="60%" height={11}/><Skeleton width="38%" height={22}/><Skeleton width="70%" height={10}/></div>
  </div>)}</div>}
  <div className="toolbar-card mh-skeleton-stack"><Skeleton width={130} height={12}/><Skeleton height={44} radius={12}/></div>
  <ProfileSkeleton/>
 </div>;
}
function ProfileSkeleton({label}){
 return <div className="panel-card mh-skeleton-stack" role={label?'status':undefined} aria-busy={label?true:undefined}>
  {label&&<span className="mh-visually-hidden">{label}</span>}
  <div className="mh-skeleton-identity"><Skeleton width={56} height={56} radius={16}/><div className="mh-skeleton-stack" style={{flex:1}}><Skeleton width="30%" height={10}/><Skeleton width="55%" height={20}/><Skeleton width="40%" height={11}/></div></div>
  <div className="mh-skeleton-facts">{[0,1,2,3].map(i=><div className="mh-skeleton-stack" key={i}><Skeleton width="70%" height={10}/><Skeleton width="50%" height={14}/></div>)}</div>
 </div>;
}
const fmt1=v=>Number(v).toFixed(1).replace('.', ',');
const fechaCorta=v=>new Date(v).toLocaleDateString('es-CL',{day:'numeric',month:'short'});
const CONFIANZA={alta:['ok','Confianza alta'],media:['warn','Confianza media'],baja:['warn','Confianza baja']};
/** Tarjeta protagonista: IPT del último análisis del atleta elegido y sus mediciones guardadas. */
function UltimoAnalisis({ficha,resumen}){
 if(!ficha)return <ProfileSkeleton label="Cargando último análisis…"/>;
 if(!resumen)return <motion.section variants={cardVariants} className="mh-hero mh-hero-empty">
  <span className="mh-kicker">Último análisis</span>
  <h2>{ficha.athlete.name} aún no tiene sesiones analizadas</h2>
  {ficha.athlete.canEdit&&<Link className="primary-button" to="/capture"><Video size={18}/>Grabar una pasada</Link>}
 </motion.section>;
 const conf=CONFIANZA[resumen.confianza];
 const sector=resumen.sectorPrioritario?.replace(/^Sector \d+:\s*/,'');
 return <motion.section variants={cardVariants} className="mh-hero" aria-label={'Último análisis de '+ficha.athlete.name}>
  <div className="mh-hero-head">
   <span className="mh-kicker">Último análisis</span>
   <span className="mh-hero-date">{fechaCorta(resumen.session.sessionDate)} · Sesión #{resumen.session.id}</span>
  </div>
  <div className="mh-hero-main">
   <div>
    <span className="mh-hero-score">{resumen.ipt==null?'—':fmt1(resumen.ipt)}</span>
    <span className="mh-hero-label">IPT · {ficha.athlete.name}</span>
    {resumen.ic95&&<p className="mh-hero-note">IC 95 %: {fmt1(resumen.ic95[0])}–{fmt1(resumen.ic95[1])}</p>}
    {resumen.motivoSinIpt&&<p className="mh-hero-note">{resumen.motivoSinIpt}</p>}
   </div>
   <div className="mh-hero-tags">
    {resumen.deltaIpt!=null&&<span className={'mh-chip '+(resumen.deltaIpt>=0?'ok':'bad')}>{resumen.deltaIpt>0?'+':''}{fmt1(resumen.deltaIpt)}</span>}
    {conf&&<span className={'mh-chip '+conf[0]}>{conf[1]}</span>}
   </div>
  </div>
  <dl className="mh-hero-metrics">
   <div><dt>Rodilla en recobro</dt><dd>{resumen.flexionRodilla==null?'—':fmt1(resumen.flexionRodilla)+'°'}</dd></div>
   <div><dt>Simetría pasos</dt><dd className={resumen.simetria!=null&&resumen.simetria<60?'is-bad':''}>{resumen.simetria==null?'—':Math.round(resumen.simetria)+' pts'}</dd></div>
   <div><dt>A trabajar</dt><dd className="mh-hero-text">{sector||'—'}</dd></div>
  </dl>
  <div className="mh-hero-links">
   <Link className="mh-hero-link" to={'/reviews?athleteId='+ficha.athlete.id+'&sessionId='+resumen.session.id}>Ver revisión y ejercicios<ChevronRight size={16}/></Link>
   <Link className="mh-hero-link" to={informeUrl(ficha.athlete.id,resumen.session.id)}><FileText size={15}/>Informe PDF</Link>
  </div>
 </motion.section>;
}
/** Lista "Requiere atención": solo avisos calculados con datos guardados. */
function RequiereAtencion({avisos}){
 return <motion.section variants={cardVariants} className="mh-block" aria-labelledby="mh-atencion">
  <h2 id="mh-atencion" className="mh-block-title">Requiere atención</h2>
  {avisos.length===0?<p className="mh-empty-line">Nada pendiente en tu equipo.</p>:
  <ul className="mh-list">
   {avisos.map(aviso=><li key={aviso.tipo+aviso.athleteId}>
    <Link to={aviso.tipo==='consentimiento'?'/athletes':aviso.tipo==='vencidos'?'/collaboration':'/reviews?athleteId='+aviso.athleteId}>
     <span className={'mh-dot '+aviso.tono} aria-hidden="true"/>
     <span className="mh-list-text"><strong>{aviso.nombre}</strong><small>{aviso.texto}</small></span>
     <ChevronRight size={18} aria-hidden="true" className="mh-list-chevron"/>
    </Link>
   </li>)}
  </ul>}
 </motion.section>;
}
const informeUrl=(athleteId,sessionId)=>'/informe?athleteId='+athleteId+(sessionId?'&sessionId='+sessionId:'');
/** Evolución del IPT v3 del atleta elegido (todas las sesiones con IPT v3). */
function PanelEvolucion({ficha}){
 const serie=serieEvolucion(ficha.sessions);
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-evolucion">
  <div className="ipt-panel-head"><div><span className="eyebrow">EVOLUCIÓN</span><h2 id="mh-evolucion">IPT en el tiempo</h2>
   <p>Cada punto es una sesión; la línea vertical, su intervalo de confianza 95 %.</p></div><TrendingUp size={22} className="panel-icon"/></div>
  <EvolucionIpt puntos={serie.puntos} otrasVersiones={serie.otrasVersiones}/>
 </motion.section>;
}
/** Línea base personal (ADR-030): el atleta frente a su propia primera evaluación v3. */
function PanelLineaBase({ficha}){
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-linea-base">
  <div className="ipt-panel-head"><div><span className="eyebrow">SEGUIMIENTO PERSONAL</span><h2 id="mh-linea-base">Frente a su línea base</h2>
   <p>Cada variable de la última sesión comparada con la evaluación inicial del mismo atleta.</p></div><Flag size={22} className="panel-icon"/></div>
  <LineaBase sessions={ficha.sessions}/>
 </motion.section>;
}
/** Historia técnica (ADR-031): cada falla, de la detección a la corrección. */
function PanelHistoria({ficha}){
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-historia">
  <div className="ipt-panel-head"><div><span className="eyebrow">DE LA FALLA A LA CORRECCIÓN</span><h2 id="mh-historia">Historia técnica</h2>
   <p>Cada falla detectada, sesión a sesión, con los ejercicios asignados para corregirla.</p></div><TrendingUp size={22} className="panel-icon"/></div>
  <HistoriaTecnica sessions={ficha.sessions} athleteId={ficha.athlete.id}/>
 </motion.section>;
}
/** IPT de la jornada (ADR-050): todas las pasadas válidas de un día, combinadas. */
function PanelJornada({ficha}){
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-jornada">
  <div className="ipt-panel-head"><div><span className="eyebrow">POR JORNADA</span><h2 id="mh-jornada">IPT de la jornada</h2>
   <p>Todas las pasadas válidas del mismo día, combinadas. Más pasos, más variables evaluables y fallas que deben repetirse entre pasadas. Cada sesión conserva su propio IPT.</p></div><CalendarDays size={22} className="panel-icon"/></div>
  <IptJornada athleteId={ficha.athlete.id}/>
 </motion.section>;
}
/** Perfil por variable del último análisis con IPT v3. */
function PanelPerfil({ficha,resumen}){
 const perfil=resumen?perfilDeAnalisis(resumen.session.analysis):[];
 if(!perfil.length)return null;
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-perfil">
  <div className="ipt-panel-head"><div><span className="eyebrow">ÚLTIMO ANÁLISIS</span><h2 id="mh-perfil">Qué explica el IPT</h2>
   <p>Distancia de cada variable a la referencia, en DE. Arriba, la que más se aleja.</p></div>
   <Link className="secondary-button ipt-report-link" to={informeUrl(ficha.athlete.id,resumen.session.id)}><FileText size={15}/>Informe</Link></div>
  <PerfilIpt perfil={perfil} compacto/>
 </motion.section>;
}
/** Ritmo del sprint y calidad de la toma del último análisis. */
function PanelSprint({resumen}){
 const a=resumen?.session.analysis;
 if(!a||(!datosSprint(a)&&!calidadToma(a)))return null;
 return <motion.section variants={cardVariants} className="panel-card ipt-panel" aria-labelledby="mh-sprint">
  <div className="ipt-panel-head"><div><span className="eyebrow">ÚLTIMO ANÁLISIS</span><h2 id="mh-sprint">Ritmo y calidad de la toma</h2>
   <p>Lo que se midió en el video y cuánto se puede confiar en él.</p></div><Video size={22} className="panel-icon"/></div>
  <DatosSprint analysis={a}/>
  <div className="da-section"><h3>Calidad de la toma</h3><CalidadToma analysis={a} compacto/></div>
 </motion.section>;
}
function readable(value){return typeof value==='string'?value:JSON.stringify(value,null,2);}
export default function ScopedRoster({mode='home',embedded=false,clubOnly=false}) {
 const [athletes,setAthletes]=useState([]);
 const [id,setId]=useState('');
 const [detail,setDetail]=useState(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [sessionA,setA]=useState(''),[sessionB,setB]=useState('');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();setError('');setLoading(true);setDetail(null);setAthletes([]);setId('');
  clubRequest('/roster','GET',undefined,abort.signal).then(data=>{
   const rows=clubOnly?data.athletes.filter(a=>!a.canEdit):data.athletes;
   if(mode==='priority')rows.sort((a,b)=>(a.lastIptScore??101)-(b.lastIptScore??101));
   setAthletes(rows);setId(rows[0]?String(rows[0].id):'');
  }).catch(err=>{if(err.name!=='AbortError')setError(err.message);})
   .finally(()=>{if(!abort.signal.aborted)setLoading(false);});
  return ()=>abort.abort();
 },[revision,clubOnly,mode]);
 useEffect(()=>{
  setDetail(null);setA('');setB('');if(!id)return;
  const abort=new AbortController();setError('');
  clubRequest('/roster/'+encodeURIComponent(id),'GET',undefined,abort.signal).then(data=>{
   setDetail(data);
   setA(data.sessions.length?String(data.sessions[data.sessions.length-1].id):'');
   setB(data.sessions.length?String(data.sessions[0].id):'');
  }).catch(err=>{if(err.name!=='AbortError')setError(err.message);});
  return ()=>abort.abort();
 },[id]);
 // Actualización periódica de la ficha (15 s, pestaña visible), como en las vistas del atleta: un análisis
 // que termina en la cola aparece sin recargar. No cambia las sesiones elegidas para comparar.
 useEffect(()=>{
  if(!id)return undefined;
  const timer=setInterval(()=>{
   if(document.hidden)return;
   clubRequest('/roster/'+encodeURIComponent(id),'GET').then(data=>setDetail(d=>d&&d.athlete.id===data.athlete.id?data:d)).catch(()=>{});
  },15000);
  return ()=>clearInterval(timer);
 },[id]);
 // Tiempo real (ADR-040): la ficha del atleta elegido se actualiza al instante con lo que él o el equipo hagan.
 useCambios(['analisis','subida','revision','plan','carga','colaboracion','consentimiento'],()=>{
  clubRequest('/roster/'+encodeURIComponent(id),'GET').then(data=>setDetail(d=>d&&d.athlete.id===data.athlete.id?data:d)).catch(()=>{});
 },{athleteId:id?Number(id):null,activo:Boolean(id)});
 const current=detail?.athlete.id===Number(id)?detail:null;
 const sessions=current?.sessions||[];
 const first=sessions.find(s=>String(s.id)===sessionA),last=sessions.find(s=>String(s.id)===sessionB);
 const ownCount=athletes.filter(a=>a.canEdit).length;
 const clubCount=athletes.length-ownCount;
 const totalSessions=athletes.reduce((sum,a)=>sum+(a.sessionCount||0),0);
 const latest=sessions.find(s=>s.iptScore!=null);
 const initials=(current?.athlete.name||'').split(' ').filter(Boolean).slice(0,2).map(n=>n[0]).join('').toUpperCase();
 const scoredFirst=first?.iptScore!=null,scoredLast=last?.iptScore!=null;
 const hoy=new Date().toLocaleDateString('es-CL',{weekday:'long',day:'numeric',month:'long'});
 const organizacion=athletes.find(a=>a.canEdit)?.organizationName||'';
 const resumen=current?ultimoAnalisis(current.sessions):null;
 const avisos=mode==='home'?avisosEquipo(athletes,current):[];
 const content=(
  <div className="roster-view">
   {!embedded && mode==='home' && <PageHeader
    eyebrow={hoy}
    title="Tu equipo"
    description={loading?'Cargando tu equipo…':(organizacion?organizacion+' · ':'')+ownCount+(ownCount===1?' atleta a tu cargo':' atletas a tu cargo')}
    action={<button type="button" className="icon-button mh-refresh" aria-label="Actualizar datos" onClick={()=>setRevision(r=>r+1)}><RefreshCw size={18}/></button>}
   />}
   {!embedded && mode!=='home' && <PageHeader
    eyebrow="SEGUIMIENTO LONGITUDINAL"
    title={titles[mode]}
    description="Consulta sesiones y resultados de los atletas a tu cargo o compartidos por tu club."
    action={<button type="button" className="secondary-button" onClick={()=>setRevision(r=>r+1)}><RefreshCw size={16}/>Actualizar</button>}
   />}
   {embedded && <div className="section-heading"><h2>Atletas de mis clubes</h2></div>}
   {error && <motion.div className="roster-message error" role="alert" initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}><AlertTriangle size={20}/>{error}</motion.div>}
   {loading && <RosterSkeleton stats={!embedded}/>}
   {!loading && !error && !athletes.length && <motion.div className="empty-card" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}>
    <Users size={32}/><h3>Aún no hay atletas en esta vista</h3>
    <p>{clubOnly?'No tienes atletas compartidos por otros entrenadores del club.':'Registra tus atletas para comenzar su seguimiento.'}</p>
    {!clubOnly && <Link className="primary-button" to="/athletes">Gestionar atletas</Link>}
   </motion.div>}
   {!loading && !error && athletes.length>0 && <>
    {mode==='home' && <>
     {/* Inicio ordenado (UX 01-12): primero lo del equipo, después el atleta elegido; lo menos diario, plegado. */}
     <section className="mh-home-seccion" aria-labelledby="home-equipo">
      <h2 id="home-equipo" className="mh-home-titulo">Tu equipo hoy</h2>
      {(()=>{const t=totalesEquipo(athletes);return <div className="mh-mini-stats mh-team-stats" aria-label="Resumen del equipo">
       <Link to="/reviews" className={t.revisiones?'is-due':''}><strong>{t.revisiones}</strong><span>Por revisar</span></Link>
       <Link to="/collaboration" className={t.vencidos?'is-late':''}><strong>{t.vencidos}</strong><span>Ejercicios vencidos</span></Link>
       <Link to="/upload"><strong>{t.enCola}</strong><span>Videos en cola</span></Link>
       <div><strong>{ownCount}</strong><span>A mi cargo</span></div>
       <div><strong>{t.activos30d}</strong><span>Analizados en 30 días</span></div>
       <div><strong>{totalSessions}</strong><span>Sesiones</span></div>
      </div>;})()}
      <RequiereAtencion avisos={avisos}/>
     </section>
     <section className="mh-home-seccion" aria-labelledby="home-atleta">
      <h2 id="home-atleta" className="mh-home-titulo">Atleta</h2>
      <label className="mh-athlete-picker"><span>Atleta</span>
       <select value={id} onChange={event=>setId(event.target.value)}>
        {athletes.map(athlete=><option key={athlete.id} value={athlete.id}>{athlete.name}{athlete.canEdit?'':' · club (solo lectura)'}</option>)}
       </select>
      </label>
      <UltimoAnalisis ficha={current} resumen={resumen}/>
      {current&&<PanelPerfil ficha={current} resumen={resumen}/>}
      {current&&<details className="mh-home-mas">
       <summary><span>Más del atleta</span><small>IPT de la jornada, evolución, línea base, historia técnica y ritmo</small></summary>
       <motion.div className="mh-home-charts" variants={staggerVariants(0.06)} initial="initial" animate="animate">
        <PanelJornada ficha={current}/>
        <PanelEvolucion ficha={current}/>
        <PanelLineaBase ficha={current}/>
        <PanelHistoria ficha={current}/>
        <PanelSprint resumen={resumen}/>
       </motion.div>
      </details>}
     </section>
    </>}
    {!embedded && mode!=='home' && <motion.section className="stats-grid" variants={staggerVariants(0.05)} initial="initial" animate="animate">
     <motion.div variants={cardVariants} className="mh-grid-item"><StatCard icon={Users} label="A mi cargo" value={ownCount} detail="atletas propios"/></motion.div>
     <motion.div variants={cardVariants} className="mh-grid-item"><StatCard icon={ShieldCheck} label="Del club" value={clubCount} detail="consulta compartida"/></motion.div>
     <motion.div variants={cardVariants} className="mh-grid-item"><StatCard icon={Video} label="Sesiones" value={totalSessions} detail="en las fichas visibles"/></motion.div>
     <motion.div variants={cardVariants} className="mh-grid-item"><StatCard icon={TrendingUp} label="Último IPT" detail={current?current.athlete.name:'selecciona un atleta'}
      value={<AnimatePresence mode="wait" initial={false}><motion.span key={String(latest?.iptScore ?? '—')+'-'+id} className="mh-inline-block"
       initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:.18}}>{latest?.iptScore ?? '—'}</motion.span></AnimatePresence>}/></motion.div>
    </motion.section>}
    {mode!=='home' && <motion.section className="toolbar-card roster-toolbar" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:.24}}>
     <label><User size={18}/>Atleta evaluado
      <select className="select-control" value={id} onChange={event=>setId(event.target.value)}>
       {athletes.map(athlete=>(
        <option key={athlete.id} value={athlete.id}>
         {athlete.name} — {athlete.canEdit?'A mi cargo':'Club · solo lectura'}
        </option>
       ))}
      </select>
     </label>
     <small><ShieldCheck size={13}/> Los datos del club son de solo lectura</small>
    </motion.section>}
    {mode==='priority' && <>
     <div className="section-heading"><div><span className="eyebrow">SEGUIMIENTO DEL EQUIPO</span><h2>Resultados recientes</h2></div></div>
     <motion.div className="roster-priority-grid" variants={staggerVariants(0.05)} initial="initial" animate="animate">
      {athletes.map(athlete=>(
       <motion.button variants={cardVariants} key={athlete.id} type="button" className="roster-priority-card"
        aria-pressed={String(athlete.id)===id} onClick={()=>setId(String(athlete.id))}>
        <span className="eyebrow">{athlete.canEdit?'A MI CARGO':'COMPARTIDO POR CLUB'}</span>
        <strong>{athlete.name}</strong>
        <span className="roster-big-score">{athlete.lastIptScore ?? '—'} <small>IPT</small></span>
        <small>{athlete.lastIptScore==null?'Sin análisis registrado':athlete.sessionCount+' sesiones registradas'}</small>
       </motion.button>
      ))}
     </motion.div>
     <small>Ordenado por último IPT disponible. Un resultado aislado no determina una prioridad clínica.</small>
    </>}
    {!current && !error && <ProfileSkeleton label="Cargando ficha del atleta…"/>}
    {current && <motion.div key={current.athlete.id} className="mh-roster-detail" variants={staggerVariants(0.07)} initial="initial" animate="animate">
     <motion.section variants={cardVariants} className={mode==='reports'?'panel-card report-sheet':'panel-card'}>
      <div className="roster-identity">
       <div className="roster-avatar">{initials}</div>
       <div><span className="eyebrow">{mode==='reports'?'FICHA DE PROGRESO':'FICHA DEL ATLETA'}</span><h2>{current.athlete.name}</h2>
        <p>{current.athlete.organizationName || 'Club o establecimiento sin registrar'}</p>
       </div>
       <span className={'status '+(current.athlete.canEdit?'success':'warning')}>
        <span className="status-dot"/>{current.athlete.canEdit?'A mi cargo':'Club · solo lectura'}
       </span>
      </div>
      <div className="roster-profile-facts">
       <div><small>Entrenador responsable</small><strong>{current.athlete.trainerName || 'Tu cuenta'}</strong></div>
       <div><small>Edad</small><strong>{current.athlete.age==null?'Sin registrar':current.athlete.age+' años'}</strong></div>
       <div><small>Consentimiento</small><strong>{current.athlete.consent?'Registrado':'Pendiente'}</strong></div>
       <div><small>Evaluaciones</small><strong>{sessions.length} sesiones</strong></div>
      </div>
      <PerfilDeportivo athleteId={current.athlete.id} perfil={current.athlete.sportProfile} canEdit={current.athlete.canEdit}
       onSaved={sp=>setDetail(d=>d&&d.athlete.id===current.athlete.id?{...d,athlete:{...d.athlete,sportProfile:sp}}:d)}/>
      {sessions.some(s=>s.analysis)&&<ResumenAtleta sessions={sessions}/>}
      <div className="roster-actions">
       {current.athlete.canEdit && <Link className="primary-button" to="/capture"><Video size={16}/>Registrar captura</Link>}
       <Link className="secondary-button" to="/collaboration">Seguimiento compartido</Link>
       {mode==='reports' && <button className="secondary-button btn-print" type="button" onClick={()=>imprimirPagina().catch(e=>setError(e.message))}><FileText size={16}/>Imprimir ficha</button>}
       {sessions.some(s=>s.analysis) && <Link className="secondary-button" to={informeUrl(current.athlete.id)}><FileText size={16}/>Informe PDF</Link>}
      </div>
     </motion.section>
     {mode==='compare' && <motion.section variants={cardVariants} className="panel-card">
      <div className="panel-heading"><div><span className="eyebrow">ANTES Y DESPUÉS</span><h2>Comparador de sesiones</h2></div><GitCompare size={24} className="panel-icon"/></div>
      {sessions.length<2 ? <div className="empty-card"><p>Necesitas dos sesiones registradas para comparar la evolución.</p></div> : <>
       <div className="roster-compare-grid">
        {[
         {label:'Evaluación inicial',value:sessionA,set:setA,session:first},
         {label:'Sesión de control',value:sessionB,set:setB,session:last}
        ].map(item=>(
         <article className="roster-session-card" key={item.label}>
          <header><span>SEGUIMIENTO BIOMECÁNICO</span><h3>{item.label}</h3>
           <span>{item.session ? date(item.session.sessionDate) : 'Seleccionar sesión'}</span>
          </header>
          <div className="roster-session-card-body">
           <label className="form-field"><span>Sesión registrada</span>
            <select value={item.value} onChange={event=>item.set(event.target.value)}>
             {sessions.map(session=><option key={session.id} value={session.id}>#{session.id} · {date(session.sessionDate)}</option>)}
            </select>
           </label>
           <div className="roster-big-score">{item.session?.iptScore ?? '—'} <small>puntos IPT</small></div>
           <span>{item.session?.iptScore==null?'Sin análisis disponible':'Resultado registrado'}</span>
           {item.session?.videoUrl?.startsWith('/api/videos/') && <SessionVideo sessionId={item.session.id}/>}
          </div>
         </article>
        ))}
       </div>
       <div className="roster-delta"><TrendingUp size={24}/>
        {sessionA===sessionB ? <span>Selecciona dos sesiones distintas.</span> : scoredFirst&&scoredLast ? <>
         <strong>{last.iptScore-first.iptScore>0?'+':''}{(last.iptScore-first.iptScore).toFixed(1).replace('.', ',')} puntos</strong><span>Diferencia entre las sesiones seleccionadas</span>
        </> : <span>Ambas sesiones deben tener análisis para calcular la diferencia.</span>}
       </div>
       {first&&last&&new Date(last.sessionDate)<new Date(first.sessionDate)&&<p>La sesión de control es anterior a la inicial. Revisa el orden elegido.</p>}
       {sessionA!==sessionB&&first?.analysis&&last?.analysis&&<>
        <div className="da-section"><h3>Perfil antes y después</h3><PerfilComparado antes={first.analysis} despues={last.analysis}/></div>
        <div className="da-section"><h3>Cambio por variable</h3><TablaDiferencias antes={first.analysis} despues={last.analysis}/></div>
       </>}
      </>}
     </motion.section>}
     {(mode==='reports'||mode==='sessions')&&<PanelJornada ficha={current}/>}
     {(mode==='reports'||mode==='sessions')&&<PanelEvolucion ficha={current}/>}
     {(mode==='reports'||mode==='sessions')&&<PanelLineaBase ficha={current}/>}
     {(mode==='reports'||mode==='sessions')&&<PanelHistoria ficha={current}/>}
     <motion.section variants={cardVariants} className="panel-card">
      <div className="panel-heading"><div><span className="eyebrow">EVOLUCIÓN REGISTRADA</span><h2>{mode==='sessions'?'Sesiones de pista':'Historial de evaluaciones'}</h2></div><CalendarDays size={24} className="panel-icon"/></div>
      {!sessions.length && <div className="empty-card"><p>Este atleta aún no tiene sesiones registradas.</p></div>}
      {sessions.map((session,i)=>(
       <motion.details key={session.id} className="roster-history-item" custom={i} variants={listItemVariants} initial="initial" animate="animate">
        <summary>
         <div className="session-icon"><Video size={18}/></div>
         <div className="roster-session-info"><strong>Sesión #{session.id}</strong><small>{date(session.sessionDate)}</small></div>
         <span className="roster-session-score">{session.iptScore==null?'—':session.iptScore}<small>{session.iptScore==null?'':' IPT'}</small></span>
         <span className={'status '+(session.iptScore!=null?'success':session.analysis?'neutral':'warning')}><span className="status-dot"/>{session.iptScore!=null?'Con IPT':session.analysis?'Analizada, sin IPT':'Pendiente de análisis'}</span>
         <ChipCarga carga={session.carga}/>
         <ChevronDown size={18}/>
        </summary>
        <div className="roster-history-detail">
         {session.videoUrl?.startsWith('/api/videos/') && <SessionVideo sessionId={session.id}/>}
         {session.videoUrl?.startsWith('/api/videos/') && session.analysis && <FotogramasClave sessionId={session.id} analysis={session.analysis}/>}
         <Link className="secondary-button" to={'/reviews?athleteId='+current.athlete.id+'&sessionId='+session.id}>Ver revisión y ejercicios</Link>
         {session.analysis && <Link className="secondary-button" to={informeUrl(current.athlete.id,session.id)}><FileText size={16}/>Informe PDF</Link>}
         {session.notes && <p>{session.notes}</p>}
         {session.analysis?.diagnostico && <p>{readable(session.analysis.diagnostico)}</p>}
         {session.analysis?.motivo && session.iptScore==null && <p>{readable(session.analysis.motivo)}</p>}
         <RegistroCarga sessionId={session.id} carga={session.carga} editable={current.athlete.canEdit}
          onSaved={carga=>setDetail(d=>d&&{...d,sessions:d.sessions.map(x=>x.id===session.id?{...x,carga}:x)})}/>
         {session.analysis && <DetalleSesion analysis={session.analysis} idBase={'ses-'+session.id} sessionId={session.id}/>}
         {current.athlete.canEdit && <EliminarSesion sessionId={session.id}
          onEliminada={id=>setDetail(d=>d&&{...d,sessions:d.sessions.filter(x=>x.id!==id)})}/>}
        </div>
       </motion.details>
      ))}
     </motion.section>
    </motion.div>}
   </>}
  </div>
 );
 return embedded?content:<Layout>{content}</Layout>;
}
