import {useEffect,useRef,useState} from 'react';
import {Pause,Play,RotateCcw,SkipBack,SkipForward} from 'lucide-react';
import PoseVideo from './PoseVideo.jsx';
import {etiquetaEvento,fotogramasDeAnalisis} from '../services/fotogramasClave.js';
export default function PoseComparison({sessionA,sessionB,showSkeleton=true,canAnalyze=false}){
 const a=useRef(null),b=useRef(null),restarting=useRef(false);
 const [readyA,setReadyA]=useState(false),[readyB,setReadyB]=useState(false),[playing,setPlaying]=useState(false),[progress,setProgress]=useState(0),[rate,setRate]=useState(1),[error,setError]=useState('');
 const [real,setReal]=useState(false),[evento,setEvento]=useState({a:'',b:''});
 /** Lleva cada video a SU propio instante de la fase (paso típico de cada análisis) y lo deja en pausa. */
 function irAEvento(fase){
  pause();
  const lado=(ref,ses)=>{
   const tr=ref.current?.track();
   const info=fotogramasDeAnalisis(ses?.analysis,tr,Number(tr?.factor_camara_lenta)||1).find(x=>x.fase===fase);
   if(info)ref.current?.seekTime(info.tiempo);
   return etiquetaEvento(fase,info);
  };
  setEvento({a:lado(a,sessionA),b:lado(b,sessionB)});
 }
 function pause(){a.current?.pause();b.current?.pause();setPlaying(false);}
 // Cada PoseVideo avisa por sí mismo cuándo deja de estar listo (al cambiar su sesión) y cuándo vuelve a estarlo.
 // Reiniciar aquí la disponibilidad de AMBOS dejaba bloqueado el video que no cambió (nunca vuelve a avisar).
 useEffect(()=>{pause();setProgress(0);setEvento({a:'',b:''});},[sessionA?.id,sessionB?.id]);
 function seek(value){pause();setEvento({a:'',b:''});setProgress(value);a.current?.seek(value/100);b.current?.seek(value/100);}
 function applyRate(value){a.current?.setRate(value);const ad=a.current?.duration(),bd=b.current?.duration();if(ad>0&&bd>0)b.current?.setRate(value*bd/ad);}
 async function repeat(){
  if(!playing||restarting.current)return;restarting.current=true;
  a.current?.seek(0);b.current?.seek(0);setProgress(0);applyRate(rate);
  try{await Promise.all([a.current?.play(),b.current?.play()]);}catch(e){pause();setError('No se pudo repetir la reproducción. Pulsa Reproducir ambos.');}finally{restarting.current=false;}
 }
 async function play(){
  if(playing){pause();return;}setError('');applyRate(rate);
  try{await Promise.all([a.current?.play(),b.current?.play()]);setPlaying(true);}catch(e){pause();setError('Pulsa reproducir después de que ambos videos estén disponibles.');}
 }
 return <section className="pose-comparison">
  <div className="pose-comparison-controls">
   <button type="button" className="primary-button" disabled={!readyA||!readyB} onClick={play}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?'Pausar':'Reproducir ambos'}</button>
   <button type="button" className="secondary-button" disabled={!readyA||!readyB} onClick={()=>seek(0)} aria-label="Volver al inicio"><RotateCcw size={16}/></button>
   <button type="button" className="secondary-button" disabled={!readyA||!readyB} onClick={()=>seek(Math.max(0,progress-100/(a.current.fps()*a.current.duration())))} aria-label="Retroceder un cuadro"><SkipBack size={16}/></button>
   <button type="button" className="secondary-button" disabled={!readyA||!readyB} onClick={()=>seek(Math.min(100,progress+100/(a.current.fps()*a.current.duration())))} aria-label="Avanzar un cuadro"><SkipForward size={16}/></button>
   <label>Velocidad <select value={rate} onChange={e=>{const value=Number(e.target.value);setRate(value);applyRate(value);}}><option value={.25}>0.25×</option><option value={.5}>0.5×</option><option value={1}>1×</option></select></label>
   <label className="pose-scrub">Recorrido del clip · {progress.toFixed(0)}%
    <input aria-label="Posición de ambos videos" type="range" min="0" max="100" step=".1" value={progress} disabled={!readyA||!readyB} onChange={e=>seek(Number(e.target.value))}/>
   </label>
  </div>
  <div className="pose-comparison-events" role="group" aria-label="Comparar el mismo momento del paso">
   <span>Mismo momento del paso:</span>
   {['Contacto','Despegue','Recobro'].map(f=><button key={f} type="button" className="secondary-button" disabled={!readyA||!readyB} onClick={()=>irAEvento(f)}>{f}</button>)}
   <label className="pose-real-toggle"><input type="checkbox" checked={real} onChange={e=>setReal(e.target.checked)}/> Ver video real</label>
  </div>
  {error&&<p role="alert">{error}</p>}
  <div className="pose-comparison-grid">
   <PoseVideo skeletonOnly={!real} etiqueta={evento.a} ref={a} sessionId={sessionA?.id} title="ANTES · Evaluación inicial" showSkeleton={showSkeleton} canAnalyze={canAnalyze} controls={false} onReady={setReadyA} onEnded={repeat}
    onTime={(time,duration)=>{if(duration>0){const fraction=time/duration;setProgress(fraction*100);const other=b.current;if(playing&&other?.duration()>0&&Math.abs(other.time()-fraction*other.duration())>.15)other.seek(fraction);}}}/>
   <PoseVideo skeletonOnly={!real} etiqueta={evento.b} ref={b} sessionId={sessionB?.id} title="DESPUÉS · Control posterior" showSkeleton={showSkeleton} canAnalyze={canAnalyze} controls={false} onReady={setReadyB} onEnded={repeat}/>
  </div>
 <p className="pose-comparison-note">Repetición continua hasta pulsar Pausar. Por defecto se muestra solo el esqueleto; «Ver video real» muestra también el video original. La reproducción se sincroniza por porcentaje de duración del clip; los botones Contacto, Despegue y Recobro llevan cada video a su propio paso típico de esa fase, medido por el análisis. Si una articulación no se detecta con confianza, no se dibuja.</p>
 </section>;
}
