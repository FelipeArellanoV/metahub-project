// Privacidad y datos (lanzamiento, 01-12-2026). Pública: se puede leer antes de crear una cuenta o de firmar el
// consentimiento. Describe lo que la app hace de verdad; el responsable, el contacto y el plazo de conservación vienen
// de la configuración del servidor (/api/privacidad) porque los define la institución.
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,ShieldCheck} from 'lucide-react';
import '../privacidad.css';

export default function Privacidad(){
 const [info,setInfo]=useState(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  let vivo=true;
  fetch('/api/privacidad').then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(vivo)setInfo(d);}).catch(()=>{if(vivo)setError(true);});
  return()=>{vivo=false;};
 },[]);
 const conectado=Boolean(localStorage.getItem('metahub_token'));
 const responsable=info?.responsable||'la institución que administra esta instalación de VeloPist';
 return <div className="pv-page"><main className="pv">
  <Link to={conectado?'/settings':'/login'} className="pv-back"><ArrowLeft size={18} aria-hidden="true"/>{conectado?'Volver a Ajustes':'Volver al inicio de sesión'}</Link>
  <header className="pv-head">
   <span className="pv-icon" aria-hidden="true"><ShieldCheck size={26}/></span>
   <h1>Privacidad y datos</h1>
   <p>Qué datos guarda VeloPist, para qué, quién los ve, cuánto tiempo se conservan y cómo se eliminan.</p>
  </header>

  <section>
   <h2>Quién es responsable</h2>
   <p>Los datos los administra <b>{responsable}</b>.{info?.contacto?<> Para consultas, o para pedir el acceso, la corrección o la eliminación de tus datos, escribe a <a href={'mailto:'+info.contacto}>{info.contacto}</a>.</>:' Para consultas o solicitudes sobre tus datos, contacta a tu entrenador o a esa institución.'}</p>
   {error&&<p className="pv-note">No se pudo cargar la configuración del servidor. El resto de esta página sigue siendo válido.</p>}
  </section>

  <section>
   <h2>Qué datos se guardan</h2>
   <ul>
    <li><b>Cuenta:</b> nombre, correo y contraseña. La contraseña se guarda cifrada y nadie puede leerla.</li>
    <li><b>Ficha del atleta:</b> nombre, edad o fecha de nacimiento y perfil deportivo (prueba, pierna, estatura y mejor marca, si se ingresan).</li>
    <li><b>Consentimiento:</b> nombre, parentesco y teléfono del apoderado que lo firmó, con sus fechas.</li>
    <li><b>Videos de carrera</b> y la trayectoria de los puntos del cuerpo que se obtiene de ellos.</li>
    <li><b>Resultados del análisis:</b> ángulos, ritmo, índice técnico, fallas detectadas y ejercicios.</li>
    <li><b>Carga y molestias</b> que el atleta informa después de entrenar, y su plan de entrenamiento.</li>
    <li><b>Observaciones y mensajes</b> entre el entrenador y el atleta dentro de la app.</li>
   </ul>
  </section>

  <section>
   <h2>Para qué se usan</h2>
   <p>Solo para analizar la técnica de carrera, planificar el entrenamiento y seguir el progreso del atleta. No se usan para publicidad, no se venden y no se comparten con otras organizaciones.</p>
  </section>

  <section>
   <h2>Quién puede verlos</h2>
   <ul>
    <li>El <b>entrenador responsable</b> del atleta.</li>
    <li>Los <b>entrenadores que comparten club</b> con el entrenador responsable, solo para consultar: no pueden modificar la ficha.</li>
    <li>El <b>propio atleta</b>, desde su cuenta.</li>
   </ul>
   <p>Para grabar o subir videos de un menor de 18 años, la app exige el <b>consentimiento vigente del apoderado</b>. Si se revoca, no se pueden subir videos nuevos.</p>
  </section>

  <section>
   <h2>Cuánto tiempo se conservan</h2>
   <ul>
    <li><b>Videos y trayectorias del cuerpo:</b> {info?.retencionDias?<>se eliminan automáticamente <b>{info.retencionDias} días</b> después de subirlos.</>:'se eliminan automáticamente al cumplirse el plazo que fija la institución.'} Los resultados numéricos del análisis se conservan para seguir el progreso.</li>
    <li><b>Todo lo demás:</b> mientras exista la ficha del atleta.</li>
    <li><b>Eliminar la ficha</b> borra sus datos, su cuenta y sus videos, incluidos los archivos guardados en el servidor.</li>
    <li>Los <b>respaldos diarios</b> de la base de datos (sin los videos) se guardan en el servidor por un plazo limitado y luego se borran.</li>
   </ul>
  </section>

  <section>
   <h2>Servicios externos</h2>
   <p>El análisis de video se hace en el servidor de VeloPist. Los videos no se envían a otras empresas.</p>
   {info?.asistenteIA?<p>El entrenador puede pedir una explicación del análisis a un asistente de inteligencia artificial (Claude, de Anthropic). A ese servicio solo se envían las fallas detectadas y el plan de ejercicios, <b>sin nombres, fechas, correos, videos ni otros datos que identifiquen al atleta</b>.</p>
    :<p>Esta instalación no usa servicios de inteligencia artificial externos.</p>}
  </section>

  <section>
   <h2>Seguridad</h2>
   <p>La conexión va cifrada (HTTPS), cada cuenta solo ve los datos que le corresponden y la app limita los intentos de inicio de sesión. Si crees que alguien accedió a tus datos sin permiso, avisa a {info?.contacto?<a href={'mailto:'+info.contacto}>{info.contacto}</a>:'tu entrenador'} de inmediato.</p>
  </section>

  <section>
   <h2>Sobre los resultados</h2>
   <p>VeloPist es una herramienta de apoyo al entrenador. Sus resultados no son un diagnóstico médico ni una prescripción clínica, y el índice técnico todavía está en validación.</p>
  </section>
 </main></div>;
}
