// Acceso del atleta (ADR-039): el entrenador genera un enlace de un solo uso para que su atleta elija una contraseña
// nueva cuando la olvida. El enlace vence en 30 minutos y se entrega en persona o por un canal de confianza.
import {useState} from 'react';
import {Copy,KeyRound} from 'lucide-react';
import api from '../services/api.js';

export default function AccesoAtleta({athleteId}){
 const [enlace,setEnlace]=useState(null),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false),[copiado,setCopiado]=useState(false);
 async function generar(){
  if(ocupado)return;
  setError('');setCopiado(false);setOcupado(true);
  try{setEnlace(await api.athletes.enlaceAcceso(athleteId));}
  catch(e){setError(e.message||'No se pudo generar el enlace.');}
  finally{setOcupado(false);}
 }
 async function copiar(){
  try{await navigator.clipboard.writeText(enlace.url);setCopiado(true);}catch{setCopiado(false);}
 }
 return <section className="acceso-atleta" aria-labelledby={'acceso-'+athleteId}>
  <h5 id={'acceso-'+athleteId}><KeyRound size={15} aria-hidden="true"/>Acceso del atleta</h5>
  <p>Si olvidó su contraseña, genera un enlace para que elija una nueva. Vence en 30 minutos y sirve una sola vez; entrégaselo en persona o por un canal de confianza.</p>
  {enlace?<div className="acceso-enlace">
   <input readOnly value={enlace.url} aria-label="Enlace para restablecer la contraseña" onFocus={e=>e.target.select()}/>
   <button type="button" className="secondary-button" onClick={copiar}><Copy size={15} aria-hidden="true"/>{copiado?'Copiado':'Copiar'}</button>
   <small>Cuenta: {enlace.correo}. Vence en {enlace.minutos} minutos.</small>
  </div>:<button type="button" className="secondary-button" onClick={generar} disabled={ocupado}>{ocupado?'Generando…':'Generar enlace de nueva contraseña'}</button>}
  {error&&<p className="acceso-error" role="alert">{error}</p>}
 </section>;
}
