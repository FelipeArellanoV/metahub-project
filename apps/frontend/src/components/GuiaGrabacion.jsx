// Guía de grabación (ADR-026): esquema visto desde arriba y lista de chequeo para que el análisis por paso funcione.
// Distancia (corregida el 01-12-2026, ADR-037): con el gran angular típico (~70° horizontal, 16:9), a 5,5-6 m se cubren
// 7,7-8,4 m de pista y el cuerpo (unos 1,5 m de nariz a pies) ocupa 32-35 % del alto del cuadro, lo que exige el
// chequeo de tamaño (ADR-019). A 10 m ocupaba ~18 % y el video se rechazaba. Cuadros por segundo: ADR-023.
import {Camera} from 'lucide-react';

export default function GuiaGrabacion({abierta=false}){
 return <details className="gg" open={abierta}>
  <summary><Camera size={18} aria-hidden="true"/>Cómo grabar para que el análisis funcione</summary>
  <div className="gg-body">
   <svg viewBox="0 0 340 190" className="gg-svg" role="img" aria-label="Esquema visto desde arriba: el celular fijo a 5 o 6 metros del carril, perpendicular a la carrera, cubre unos 8 metros de pista; el atleta parte 15 a 20 metros antes">
    <rect x="10" y="26" width="320" height="44" rx="6" className="gg-lane"/>
    <line x1="10" y1="48" x2="330" y2="48" className="gg-lane-mid"/>
    <text x="16" y="20" className="gg-t">Carril</text>
    <path d="M30 48 H310" className="gg-run" markerEnd="url(#gg-arrow)"/>
    <defs><marker id="gg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" className="gg-arrow"/></marker></defs>
    <path d="M170 150 L95 70 H245 Z" className="gg-fov"/>
    <line x1="95" y1="80" x2="245" y2="80" className="gg-dim"/>
    <text x="170" y="94" textAnchor="middle" className="gg-t b">≈ 8 m de pista (4–5 apoyos)</text>
    <line x1="262" y1="70" x2="262" y2="150" className="gg-dim"/>
    <text x="268" y="114" className="gg-t b">5–6 m</text>
    <rect x="158" y="148" width="24" height="16" rx="3" className="gg-phone"/>
    <text x="170" y="182" textAnchor="middle" className="gg-t">Celular fijo · altura de la cadera</text>
   </svg>
   <ol className="gg-list">
    <li><b>De costado y perpendicular</b> a la carrera, a <b>5 o 6 m</b> del carril, con el celular en horizontal. El atleta debe ocupar al menos un tercio del alto de la imagen.</li>
    <li><b>Fijo</b>, en trípode o apoyado, a la altura de la cadera del atleta. No sigas al atleta con la cámara.</li>
    <li><b>Cámara lenta</b>: 120 cuadros/s como mínimo; 240 permite medir también el tiempo de apoyo. Indica el factor (×2, ×4, ×8) al subir.</li>
    <li><b>Partida lanzada, a máxima velocidad</b>: el atleta parte 15 a 20 m antes de la zona filmada y sigue corriendo hasta salir del cuadro. No debe partir ni frenar dentro de la imagen.</li>
    <li><b>Cuerpo completo</b> de pies a cabeza en todo el tramo, con buena luz y ropa que contraste con el fondo.</li>
    <li><b>Una sola persona en la imagen</b> y una pasada por video. Los demás, detrás de la cámara.</li>
    <li><b>Pasa el archivo original</b> por cable, Drive o la subida de la app. WhatsApp lo comprime y le quita los datos de la cámara lenta.</li>
    <li><b>Formato compatible</b>: desactiva «video de alta eficiencia» (HEVC) en la cámara, o elige «Más compatible» en iPhone. El análisis funciona igual, pero algunos navegadores no pueden reproducir HEVC al revisar o comparar.</li>
   </ol>
  </div>
 </details>;
}
