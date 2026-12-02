// App Android sin Play Store (ADR-041).
//  - Servidor: en la app, la dirección del servidor de VeloPist. Viene en el APK y se puede cambiar.
//  - DescargarApp: en la web, descarga el APK publicado en este mismo servidor, con su huella SHA-256.
import {useEffect,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,CheckCircle2,Copy,Download,Server,Smartphone} from 'lucide-react';
import {esAppNativa,guardarServidor,probarServidor,servidor} from '../services/conexion.js';
import '../privacidad.css';

function Marco({icono:Icono,titulo,volver,children}){
 return <div className="pv-page"><main className="pv pv-auth">
  {volver&&<Link to={volver.to} className="pv-back"><ArrowLeft size={18} aria-hidden="true"/>{volver.texto}</Link>}
  <header className="pv-head">
   <span className="pv-icon" aria-hidden="true"><Icono size={26}/></span>
   <h1>{titulo}</h1>
  </header>
  {children}
 </main></div>;
}

/** Dirección del servidor de VeloPist en la app Android. */
export function Servidor(){
 const navigate=useNavigate();
 const actual=servidor();
 const [url,setUrl]=useState(actual||'https://'),[error,setError]=useState(''),[aviso,setAviso]=useState(''),[ocupado,setOcupado]=useState(false);
 async function guardar(e){
  e.preventDefault();if(ocupado)return;
  setError('');setAviso('');setOcupado(true);
  try{
   const r=await probarServidor(url);
   const cambia=r.base!==actual;
   guardarServidor(r.base);
   // Una sesión es de un servidor: al cambiar de servidor se vuelve a iniciar sesión.
   if(cambia)['metahub_token','metahub_refresh','metahub_user'].forEach(k=>localStorage.removeItem(k));
   if(!r.cifrado)setAviso('Conectado sin cifrar (http). Úsalo solo en tu red local para pruebas.');
   navigate(cambia?'/login':'/');
  }catch(err){setError(err.message);}
  finally{setOcupado(false);}
 }
 return <Marco icono={Server} titulo="Servidor de VeloPist" volver={actual?{to:'/login',texto:'Volver'}:null}>
  <p>Escribe la dirección de VeloPist de tu club o colegio. Es la misma que abres en el navegador, por ejemplo <b>https://metahub.tucolegio.cl</b>. Si no la sabes, pídela a tu entrenador.</p>
  {actual&&<p className="pv-note">Conectada ahora a: <b>{actual}</b></p>}
  <form onSubmit={guardar} className="pv-form" aria-busy={ocupado}>
   <label htmlFor="srv-url">Dirección del servidor</label>
   <div className="input-wrapper"><Server size={18} aria-hidden="true"/>
    <input id="srv-url" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={200}
     value={url} onChange={e=>setUrl(e.target.value)}/>
   </div>
   {error&&<p className="pv-error" role="alert">{error}</p>}
   {aviso&&<p className="pv-note" role="status">{aviso}</p>}
   <button type="submit" className="submit-btn" disabled={ocupado}>{ocupado?'Comprobando…':'Conectar'}</button>
  </form>
 </Marco>;
}

const formatoMB=b=>(b/1024/1024).toLocaleString('es-CL',{maximumFractionDigits:1})+' MB';

/** Descarga del APK desde este servidor, con instrucciones y huella para verificarlo. */
export function DescargarApp(){
 const [info,setInfo]=useState(null),[falta,setFalta]=useState(false),[copiado,setCopiado]=useState(false);
 useEffect(()=>{
  let vivo=true;
  fetch('/descargas/metahub.json',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(vivo)setInfo(d);}).catch(()=>{if(vivo)setFalta(true);});
  return()=>{vivo=false;};
 },[]);
 const direccion=typeof window!=='undefined'?window.location.origin:'';
 const conectado=Boolean(localStorage.getItem('metahub_token'));
 if(esAppNativa())return <Marco icono={Smartphone} titulo="Ya estás en la app" volver={{to:'/',texto:'Volver'}}><p>Estás usando la app de VeloPist para Android.</p></Marco>;
 return <Marco icono={Smartphone} titulo="VeloPist para Android" volver={{to:conectado?'/settings':'/login',texto:conectado?'Volver a Ajustes':'Volver al inicio de sesión'}}>
  <p>Instala VeloPist como app en tu celular Android. Se descarga directo desde aquí: no necesitas la Play Store.</p>
  {falta&&<p className="pv-error" role="alert">Este servidor todavía no tiene la app publicada. Pide al administrador que la compile (docs/app-android.md).</p>}
  {info&&<>
   <a className="submit-btn pv-link-btn" href={'/descargas/'+info.archivo} download><Download size={18} aria-hidden="true"/>&nbsp;Descargar VeloPist {info.version} ({formatoMB(info.bytes)})</a>
   <section>
    <h2>Cómo instalarla</h2>
    <ol>
     <li>Toca <b>Descargar</b> y abre el archivo cuando termine.</li>
     <li>Si Android pregunta, permite <b>instalar apps de esta fuente</b> (solo para tu navegador o tu gestor de archivos).</li>
     <li>Abre VeloPist. Si te pide el servidor, escribe: <b>{direccion}</b>
      <button type="button" className="pv-copiar" onClick={async()=>{try{await navigator.clipboard.writeText(direccion);setCopiado(true);}catch{/* sin portapapeles */}}}><Copy size={14} aria-hidden="true"/>{copiado?'Copiada':'Copiar'}</button></li>
     <li>Inicia sesión con tu correo y contraseña de siempre.</li>
    </ol>
    <p className="pv-note"><AlertTriangle size={14} aria-hidden="true"/> Instala solo el archivo descargado desde esta página. Android avisa que la app no viene de la Play Store: es normal en una instalación directa.</p>
   </section>
   <section>
    <h2>Verificar el archivo (opcional)</h2>
    <p className="pv-note">Versión {info.version} · {new Date(info.fecha).toLocaleDateString('es-CL')}. Huella SHA-256 del APK:</p>
    <p className="pv-hash"><CheckCircle2 size={14} aria-hidden="true"/><code>{info.sha256}</code></p>
   </section>
  </>}
 </Marco>;
}
