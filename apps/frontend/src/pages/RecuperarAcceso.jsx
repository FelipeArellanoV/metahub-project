// Recuperar el acceso (ADR-039): pedir el enlace por correo y elegir una contraseña nueva con él.
// Públicas. La respuesta al pedir el enlace es la misma exista o no la cuenta.
import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {ArrowLeft,KeyRound,Lock,Mail} from 'lucide-react';
import '../privacidad.css';

const API=import.meta.env.VITE_API_BASE||'';

async function enviar(ruta,body){
 const r=await fetch(API+ruta,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let d={};try{d=await r.json();}catch{/* sin cuerpo */}
 if(!r.ok)throw new Error(d.error||'No se pudo completar la solicitud.');
 return d;
}

function Marco({titulo,children}){
 return <div className="pv-page"><main className="pv pv-auth">
  <Link to="/login" className="pv-back"><ArrowLeft size={18} aria-hidden="true"/>Volver al inicio de sesión</Link>
  <header className="pv-head">
   <span className="pv-icon" aria-hidden="true"><KeyRound size={26}/></span>
   <h1>{titulo}</h1>
  </header>
  {children}
 </main></div>;
}

/** Pide el enlace para restablecer la contraseña. */
export function Recuperar(){
 const [email,setEmail]=useState(''),[estado,setEstado]=useState(null),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 const [porCorreo,setPorCorreo]=useState(null);
 useEffect(()=>{let vivo=true;fetch(API+'/api/auth/config').then(r=>r.ok?r.json():null).then(d=>{if(vivo)setPorCorreo(d?Boolean(d.recuperacionPorCorreo):true);}).catch(()=>{if(vivo)setPorCorreo(true);});return()=>{vivo=false;};},[]);
 async function pedir(e){
  e.preventDefault();if(ocupado)return;
  setError('');setOcupado(true);
  try{const d=await enviar('/api/auth/password/forgot',{email:email.trim()});setEstado(d.message);}
  catch(err){setError(err.message);}
  finally{setOcupado(false);}
 }
 if(porCorreo===false)return <Marco titulo="Recuperar tu contraseña">
  <p>Esta instalación no envía correos. Para recuperar el acceso:</p>
  <ul>
   <li><b>Atletas:</b> pide a tu entrenador un enlace para elegir una contraseña nueva. Lo genera desde tu ficha y vence en 30 minutos.</li>
   <li><b>Entrenadores:</b> pide a la institución un enlace para restablecer tu contraseña. Lo genera el administrador de VeloPist y vence en 30 minutos.</li>
  </ul>
 </Marco>;
 return <Marco titulo="Recuperar tu contraseña">
  {estado?<p className="pv-ok" role="status">{estado}</p>:<>
   <p>Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva. Si eres atleta, también puedes pedirle a tu entrenador un enlace desde tu ficha.</p>
   <form onSubmit={pedir} className="pv-form" aria-busy={ocupado}>
    <label htmlFor="rec-correo">Correo electrónico</label>
    <div className="input-wrapper"><Mail size={18} aria-hidden="true"/>
     <input id="rec-correo" type="email" required autoComplete="email" maxLength={150} value={email} onChange={e=>setEmail(e.target.value)} placeholder="tu@correo.cl"/>
    </div>
    {error&&<p className="pv-error" role="alert">{error}</p>}
    <button type="submit" className="submit-btn" disabled={ocupado}>{ocupado?'Enviando…':'Enviar enlace'}</button>
   </form>
  </>}
 </Marco>;
}

/** Elige la contraseña nueva con el enlace recibido. */
export function Restablecer(){
 const [params]=useSearchParams();
 const token=params.get('token')||'';
 const [clave,setClave]=useState(''),[repetir,setRepetir]=useState(''),[hecho,setHecho]=useState(''),[error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
 async function guardar(e){
  e.preventDefault();if(ocupado)return;
  setError('');
  if(clave!==repetir){setError('Las contraseñas no coinciden.');return;}
  setOcupado(true);
  try{const d=await enviar('/api/auth/password/reset',{token,password:clave});setHecho(d.message);}
  catch(err){setError(err.message);}
  finally{setOcupado(false);}
 }
 if(!token)return <Marco titulo="Enlace incompleto"><p>Abre el enlace completo que recibiste por correo, o <Link to="/recuperar">pide uno nuevo</Link>.</p></Marco>;
 return <Marco titulo="Elige una contraseña nueva">
  {hecho?<><p className="pv-ok" role="status">{hecho}</p><Link to="/login" className="submit-btn pv-link-btn">Iniciar sesión</Link></>:
  <form onSubmit={guardar} className="pv-form" aria-busy={ocupado}>
   <label htmlFor="res-clave">Contraseña nueva</label>
   <div className="input-wrapper"><Lock size={18} aria-hidden="true"/>
    <input id="res-clave" type="password" required autoComplete="new-password" minLength={8} maxLength={128} value={clave} onChange={e=>setClave(e.target.value)}/>
   </div>
   <label htmlFor="res-repetir">Repite la contraseña</label>
   <div className="input-wrapper"><Lock size={18} aria-hidden="true"/>
    <input id="res-repetir" type="password" required autoComplete="new-password" minLength={8} maxLength={128} value={repetir} onChange={e=>setRepetir(e.target.value)}/>
   </div>
   {error&&<p className="pv-error" role="alert">{error}{/venció|no es válido/.test(error)&&<> <Link to="/recuperar">Pedir otro enlace</Link>.</>}</p>}
   <button type="submit" className="submit-btn" disabled={ocupado}>{ocupado?'Guardando…':'Guardar contraseña'}</button>
  </form>}
 </Marco>;
}
