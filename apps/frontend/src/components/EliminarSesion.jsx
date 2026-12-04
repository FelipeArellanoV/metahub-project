// Eliminar una sesión (solo el entrenador responsable). Confirmación en dos pasos dentro de la misma tarjeta: no usa
// window.confirm, así se ve igual en la web y en la app Android. Borra el video, el análisis, la revisión y la carga.
import {useState} from 'react';
import {Trash2} from 'lucide-react';
import api from '../services/api.js';
import '../eliminar-sesion.css';

export default function EliminarSesion({sessionId,onEliminada}){
 const [confirmando,setConfirmando]=useState(false),[ocupado,setOcupado]=useState(false),[error,setError]=useState('');
 async function eliminar(){
  setOcupado(true);setError('');
  try{await api.sessions.eliminar(sessionId);onEliminada?.(sessionId);}
  catch(e){setError(e.message||'No se pudo eliminar la sesión.');setOcupado(false);}
 }
 if(!confirmando)return <button type="button" className="es-boton" onClick={()=>setConfirmando(true)}><Trash2 size={15} aria-hidden="true"/>Eliminar sesión</button>;
 return <div className="es-confirmar" role="alertdialog" aria-labelledby={'es-t-'+sessionId}>
  <p id={'es-t-'+sessionId}><strong>¿Eliminar la sesión #{sessionId}?</strong> Se borran su video, el análisis, la revisión y la carga registrada. No se puede deshacer.</p>
  {error&&<p className="es-error" role="alert">{error}</p>}
  <div className="es-acciones">
   <button type="button" className="es-boton es-peligro" disabled={ocupado} onClick={eliminar}>{ocupado?'Eliminando…':'Sí, eliminar'}</button>
   <button type="button" className="secondary-button" disabled={ocupado} onClick={()=>{setConfirmando(false);setError('');}}>Cancelar</button>
  </div>
 </div>;
}
