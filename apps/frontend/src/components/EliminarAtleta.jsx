// Eliminar un atleta (solo su entrenador). Doble confirmación para evitar borrados casuales:
//   1. «Eliminar atleta» abre el aviso con todo lo que se borra.
//   2. Hay que escribir el nombre del atleta para habilitar «Eliminar definitivamente».
// No usa window.confirm: se ve igual en la web y en la app Android.
import {useState} from 'react';
import {Trash2} from 'lucide-react';
import api from '../services/api.js';
import '../eliminar-sesion.css';

const normalizar = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

export default function EliminarAtleta({athlete,onEliminado}){
 const [paso,setPaso]=useState(0),[nombre,setNombre]=useState(''),[ocupado,setOcupado]=useState(false),[error,setError]=useState('');
 const coincide=normalizar(nombre)===normalizar(athlete.name);
 function cancelar(){setPaso(0);setNombre('');setError('');}
 async function eliminar(){
  if(!coincide)return;
  setOcupado(true);setError('');
  try{await api.athletes.delete(athlete.id);onEliminado?.(athlete.id);}
  catch(e){setError(e.message||'No se pudo eliminar el atleta.');setOcupado(false);}
 }
 if(paso===0)return <button type="button" className="es-boton" onClick={()=>setPaso(1)}><Trash2 size={15} aria-hidden="true"/>Eliminar atleta</button>;
 const sesiones=Number(athlete.sessions)||0;
 return <div className="es-confirmar" role="alertdialog" aria-labelledby={'ea-t-'+athlete.id} aria-describedby={'ea-d-'+athlete.id}>
  <p id={'ea-t-'+athlete.id}><strong>¿Eliminar a {athlete.name}?</strong></p>
  <p id={'ea-d-'+athlete.id}>Se borran su ficha, {sesiones===1?'su sesión':sesiones+' sesiones'} con los videos y análisis, las revisiones, el plan, los consentimientos{athlete.hasAccount?' y su cuenta de acceso (ya no podrá iniciar sesión)':''}. No se puede deshacer.</p>
  <label className="form-field"><span>Para confirmar, escribe su nombre: <b>{athlete.name}</b></span>
   <input value={nombre} disabled={ocupado} autoComplete="off" onChange={e=>setNombre(e.target.value)} placeholder={athlete.name}/></label>
  {error&&<p className="es-error" role="alert">{error}</p>}
  <div className="es-acciones">
   <button type="button" className="es-boton es-peligro" disabled={!coincide||ocupado} onClick={eliminar}>{ocupado?'Eliminando…':'Eliminar definitivamente'}</button>
   <button type="button" className="secondary-button" disabled={ocupado} onClick={cancelar}>Cancelar</button>
  </div>
 </div>;
}
