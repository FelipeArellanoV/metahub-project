// Guía de grabación (ADR-026): esquema visto desde arriba y lista de chequeo para que el análisis por paso funcione.
// Distancia (corregida el 01-12-2026, ADR-037): con el gran angular típico (~70° horizontal, 16:9), a 5,5-6 m se cubren
// 7,7-8,4 m de pista y el cuerpo (unos 1,5 m de nariz a pies) ocupa 32-35 % del alto del cuadro, lo que exige el
// chequeo de tamaño (ADR-019). A 10 m ocupaba ~18 % y el video se rechazaba. Cuadros por segundo: ADR-023.
// Actualizada el 02-12-2026 (ADR-044 a ADR-047), con 25 videos reales: a 5-6 m el atleta quedaba en cuadro solo 2-4 pasos
// y el análisis no llegaba a 4 contactos seguidos. Desde ADR-044 el tamaño ya no rechaza el video (la precisión se mide
// en cada uno), así que se recomienda 7-8 m: ~10 m de pista (6-8 apoyos en sprint) y el cuerpo en ~22-25 % del alto.
import {Camera} from 'lucide-react';

export default function GuiaGrabacion({abierta=false}){
 return <details className="gg" open={abierta}>
  <summary><Camera size={18} aria-hidden="true"/>Cómo grabar para que el análisis funcione</summary>
  <div className="gg-body">
   <svg viewBox="0 0 340 190" className="gg-svg" role="img" aria-label="Esquema visto desde arriba: el celular fijo a 7 u 8 metros del carril, perpendicular a la carrera, cubre unos 10 metros de pista; el atleta parte 15 a 20 metros antes">
    <rect x="10" y="26" width="320" height="44" rx="6" className="gg-lane"/>
    <line x1="10" y1="48" x2="330" y2="48" className="gg-lane-mid"/>
    <text x="16" y="20" className="gg-t">Carril</text>
    <path d="M30 48 H310" className="gg-run" markerEnd="url(#gg-arrow)"/>
    <defs><marker id="gg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" className="gg-arrow"/></marker></defs>
    <path d="M170 150 L95 70 H245 Z" className="gg-fov"/>
    <line x1="95" y1="80" x2="245" y2="80" className="gg-dim"/>
    <text x="170" y="94" textAnchor="middle" className="gg-t b">≈ 10 m de pista (6–8 apoyos)</text>
    <line x1="262" y1="70" x2="262" y2="150" className="gg-dim"/>
    <text x="268" y="114" className="gg-t b">7–8 m</text>
    <rect x="158" y="148" width="24" height="16" rx="3" className="gg-phone"/>
    <text x="170" y="182" textAnchor="middle" className="gg-t">Celular fijo · altura de la cadera</text>
   </svg>
   <ol className="gg-list">
    <li><b>De costado y perpendicular</b> a la carrera, a <b>7 u 8 m</b> del carril, con el celular en horizontal. Así el atleta queda en la imagen al menos 2 segundos (6 a 8 pasos), que es lo que el análisis necesita.</li>
    <li><b>Fijo</b>, en trípode o apoyado, a la altura de la cadera del atleta. No sigas al atleta con la cámara.</li>
    <li><b>Cámara lenta a 120 cuadros/s (×4)</b>, lo ideal. Si el celular no tiene, usa video normal a <b>60 cuadros/s</b>; a 30 solo se mide el recobro. Revisa en la ficha del video a cuántos cuadros/s quedó grabado.</li>
    <li><b>Indica el factor al subir</b> (×2 = 60, ×4 = 120, ×8 = 240 cuadros/s). Si se te olvida, la app lo detecta y ofrece reanalizar con un clic.</li>
    <li><b>Partida lanzada, a máxima velocidad</b>: el atleta parte 15 a 20 m antes de la zona filmada y sigue corriendo hasta salir del cuadro. No debe partir ni frenar dentro de la imagen. Un trote no se compara con la referencia de sprint.</li>
    <li><b>Cuerpo completo</b> de pies a cabeza en todo el tramo, con buena luz y ropa que contraste con el fondo.</li>
    <li><b>Una sola persona en la imagen</b>, una pasada por video. Graba <b>2 o 3 pasadas</b>: aumenta la probabilidad de que alguna tenga pasos suficientes.</li>
    <li><b>Pasa el archivo original</b> por cable, Drive o la subida de la app, sin recortarlo. Por WhatsApp, envíalo como <b>documento</b>: como video lo comprime a baja resolución y le borra el dato de la cámara lenta.</li>
    <li><b>Formato compatible</b>: desactiva «video de alta eficiencia» (HEVC) en la cámara, o elige «Más compatible» en iPhone. El análisis funciona igual, pero algunos navegadores no pueden reproducir HEVC al revisar o comparar.</li>
   </ol>
  </div>
 </details>;
}
