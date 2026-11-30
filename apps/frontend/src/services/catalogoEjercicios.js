// Catálogo de ejercicios y su relación con los hallazgos del análisis (ADR-018, ADR-023).
// Compartido por la vista del entrenador (Ejercicios) y la del atleta (Portal), para que ambos vean lo mismo.

export const CATALOGO_EJERCICIOS = [
  {
    id: 'D-01',
    name: 'Skipping A sobre Vallas Bajas (40cm)',
    category: 'Recobro de Rodilla',
    objetivos: ['front_side', 'knee_flexion'],
    difficulty: 'intermedio',
    difficultyLabel: 'Intermedio',
    goal: 'Aumentar el ángulo de flexión de rodilla en fase de vuelo y forzar un ataque activo del pie.',
    execution: 'Colocar 6 vallas a 1.20m de distancia. Pasar con elevación rápida de rodilla a 90°, manteniendo el tobillo en flexión dorsal.',
    commonErrors: 'Echar el tronco hacia atrás para compensar falta de fuerza en el psoas.',
    cues: '«Rodilla al horizonte, tobillo armado a 90°»',
    dosingByCat: {
      'Sub-14': '3 series x 5 vallas (pausa 1:45 min)',
      'Sub-16': '4 series x 6 vallas (pausa 1:30 min)',
      'Sub-18': '5 series x 8 vallas (pausa 2:00 min)'
    },
    dosing: '4 series x 6 vallas con pausa completa (1:30 min).'
  },
  {
    id: 'D-02',
    name: 'Trabajo Propioceptivo en Tobillo Unipodal',
    category: 'Simetría & Tobillo',
    objetivos: ['asymmetry'],
    difficulty: 'iniciacion',
    difficultyLabel: 'Iniciación',
    goal: 'Reforzar los estabilizadores del tobillo y el equilibrio sobre una pierna. No se prescribe por asimetría: no se asoció con rendimiento ni lesiones (Haugen et al., 2018).',
    execution: 'Apoyo monopodal sobre superficie inestable (bosu o colchoneta). Mantener equilibrio 20 segundos realizando círculos con brazos.',
    commonErrors: 'Bloquear la rodilla o colapsar el arco plantar medial.',
    cues: '«Presiona con el primer metatarsiano, cadera alta y nivelada»',
    dosingByCat: {
      'Sub-14': '3 series x 20 seg por pierna',
      'Sub-16': '3 series x 25 seg por pierna',
      'Sub-18': '4 series x 30 seg con perturbación externa'
    },
    dosing: '3 series x 25 seg por pierna.'
  },
  {
    id: 'D-03',
    name: 'Salidas Asistidas con Inclinación a 45°',
    category: 'Postura & Tronco',
    objetivos: ['trunk_lean'],
    difficulty: 'intermedio',
    difficultyLabel: 'Intermedio',
    goal: 'Enseñar la línea de fuerza extendida desde el tobillo hasta la coronilla en los primeros 15 metros.',
    execution: 'El atleta se deja caer hacia adelante manteniendo el cuerpo recto hasta que el compañero libera la resistencia.',
    commonErrors: 'Flexionar la cintura antes del despegue, perdiendo alineación.',
    cues: '«Línea recta talón-nuca, no quiebres la cadera»',
    dosingByCat: {
      'Sub-14': '4 salidas de 10 metros',
      'Sub-16': '5 salidas de 15 metros',
      'Sub-18': '6 salidas de 20 metros'
    },
    dosing: '5 salidas de 15 metros.'
  },
  {
    id: 'D-04',
    name: 'Zancadas Reactivas en Gradas',
    category: 'Impulso & Extensión',
    objetivos: ['propulsion'],
    difficulty: 'avanzado',
    difficultyLabel: 'Avanzado',
    goal: 'Desarrollar la potencia del glúteo mayor y la triple extensión (tobillo, rodilla y cadera).',
    execution: 'Subir gradas de 2 en 2 con empuje explosivo de la pierna trasera, minimizando el tiempo de contacto.',
    commonErrors: 'Mirar al suelo o apoyar únicamente los dedos del pie.',
    cues: '«Pisa fuerte y despega rápido, el suelo quema»',
    dosingByCat: {
      'Sub-14': '3 repeticiones x 8 gradas',
      'Sub-16': '4 repeticiones x 12 gradas',
      'Sub-18': '5 repeticiones x 16 gradas'
    },
    dosing: '4 repeticiones de 12 gradas.'
  },
  {
    id: 'D-05',
    name: 'Zarpazo Activo en Carrera (Paw-Back Drill)',
    category: 'Recobro de Rodilla',
    objetivos: ['overstriding'],
    difficulty: 'avanzado',
    difficultyLabel: 'Avanzado',
    goal: 'Eliminar el frenado por sobrezancada (overstriding) tirando activamente del suelo hacia atrás.',
    execution: 'Desde skipping alto, extender la pierna al frente y tirar con violencia hacia abajo y atrás antes del contacto.',
    commonErrors: 'Aterrizar con la pierna totalmente estirada por delante del centro de masa.',
    cues: '«Garras al suelo, el pie ataca de arriba hacia abajo»',
    dosingByCat: {
      'Sub-14': '3 pasadas de 20 metros',
      'Sub-16': '4 pasadas de 30 metros',
      'Sub-18': '5 pasadas de 40 metros'
    },
    dosing: '4 pasadas de 30 metros.'
  },
  {
    id: 'D-06',
    name: 'Skipping Rápido en Frecuencia (Overspeed)',
    category: 'Impulso & Extensión',
    objetivos: ['cadence', 'stiffness', 'backside'],
    difficulty: 'intermedio',
    difficultyLabel: 'Intermedio',
    goal: 'Aumentar la frecuencia de paso y acortar el tiempo de contacto con el suelo.',
    execution: 'Skipping con máxima velocidad de pies en un espacio de 10 metros, buscando el mayor número de apoyos por segundo.',
    commonErrors: 'Bajar la altura de las rodillas o balancear el tronco.',
    cues: '«Cadencia ametralladora, contacto elástico y breve»',
    dosingByCat: {
      'Sub-14': '4 pasadas de 8 metros al 100%',
      'Sub-16': '5 pasadas de 10 metros al 100%',
      'Sub-18': '6 pasadas de 12 metros con metrónomo'
    },
    dosing: '5 pasadas de 10 metros con pausa completa.'
  },
  {
    id: 'D-07',
    name: 'Bote de Tobillo Continuo (Pogo Jumps)',
    category: 'Simetría & Tobillo',
    objetivos: ['stiffness'],
    difficulty: 'iniciacion',
    difficultyLabel: 'Iniciación',
    goal: 'Mejorar la rigidez del tobillo para un apoyo firme y breve que devuelva la energía.',
    execution: 'Saltos verticales cortos usando casi exclusivamente la articulación del tobillo con piernas casi rectas.',
    commonErrors: 'Doblar excesivamente las rodillas disipando la energía elástica.',
    cues: '«Tobillos de resorte, rodillas firmes»',
    dosingByCat: {
      'Sub-14': '3 series x 15 botes',
      'Sub-16': '3 series x 20 botes',
      'Sub-18': '4 series x 25 botes con ritmo metronómico'
    },
    dosing: '3 series de 20 botes rápidos.'
  },
  {
    id: 'D-08',
    name: 'Talón al Glúteo Dinámico',
    category: 'Recobro de Rodilla',
    objetivos: ['knee_flexion', 'backside'],
    difficulty: 'iniciacion',
    difficultyLabel: 'Iniciación',
    goal: 'Cerrar la rodilla en el recobro y recoger antes la pierna de atrás después del despegue.',
    execution: 'Trote corto en el lugar o avanzando: después de cada despegue, el talón sube directo hacia el glúteo y la rodilla apunta hacia adelante.',
    commonErrors: 'Patear hacia atrás con la rodilla apuntando al suelo: el talón sube pero la pierna no avanza.',
    cues: '«Talón al glúteo y rodilla adelante»',
    dosingByCat: {
      'Sub-14': '3 series x 15 metros',
      'Sub-16': '3 series x 20 metros',
      'Sub-18': '4 series x 20 metros con cadencia rápida'
    },
    dosing: '3 series de 20 metros.'
  },
  {
    id: 'D-09',
    name: 'Saltos a una Pierna Comparando Ambas',
    category: 'Simetría & Tobillo',
    objetivos: ['asymmetry'],
    difficulty: 'intermedio',
    difficultyLabel: 'Intermedio',
    goal: 'Trabajo pliométrico unilateral comparando ambas piernas. No se prescribe por asimetría: no se asoció con rendimiento ni lesiones (Haugen et al., 2018).',
    execution: 'Saltos cortos y continuos hacia adelante sobre una pierna. Repetir con la otra y comparar la distancia y el número de saltos; empezar por la pierna más débil.',
    commonErrors: 'Hundir la cadera del lado libre o caer con la rodilla hacia adentro.',
    cues: '«Cadera nivelada, mismo rebote con las dos»',
    dosingByCat: {
      'Sub-14': '2 series x 6 saltos por pierna',
      'Sub-16': '3 series x 8 saltos por pierna',
      'Sub-18': '3 series x 10 saltos por pierna'
    },
    dosing: '3 series de 8 saltos por pierna.'
  },
  {
    id: 'D-10',
    name: 'Empuje en Pared a 45° con Triple Extensión',
    category: 'Impulso & Extensión',
    objetivos: ['propulsion'],
    difficulty: 'iniciacion',
    difficultyLabel: 'Iniciación',
    goal: 'Aprender a terminar el empuje extendiendo cadera, rodilla y tobillo en línea.',
    execution: 'Manos en la pared y cuerpo inclinado a 45°. Alternar piernas empujando el suelo hacia atrás hasta extender por completo la pierna de apoyo.',
    commonErrors: 'Arquear la zona lumbar o quebrar la cadera.',
    cues: '«Empuja la pista hacia atrás, cuerpo en una línea»',
    dosingByCat: {
      'Sub-14': '3 series x 6 por pierna',
      'Sub-16': '3 series x 8 por pierna',
      'Sub-18': '4 series x 8 por pierna con pausa de 2 s en la extensión'
    },
    dosing: '3 series de 8 por pierna.'
  },
  {
    id: 'D-11',
    name: 'Marcha A con Apoyo bajo la Cadera',
    category: 'Recobro de Rodilla',
    objetivos: ['front_side', 'overstriding'],
    difficulty: 'iniciacion',
    difficultyLabel: 'Iniciación',
    goal: 'Subir el muslo por delante y bajar el pie activo justo debajo de la cadera.',
    execution: 'Marcha lenta: rodilla arriba con el tobillo flexionado y el pie que baja de arriba hacia abajo, apoyando bajo la cadera. Luego, la misma acción en skipping.',
    commonErrors: 'Apoyar el pie por delante del cuerpo o echar el tronco atrás.',
    cues: '«Rodilla arriba, el pie cae bajo la cadera»',
    dosingByCat: {
      'Sub-14': '3 series x 15 metros',
      'Sub-16': '3 series x 20 metros',
      'Sub-18': '4 series x 20 metros'
    },
    dosing: '3 series de 20 metros.'
  },
  {
    id: 'D-12',
    name: 'Nórdico de Isquiosurales',
    category: 'Prevención',
    objetivos: ['overstriding', 'backside'],
    difficulty: 'avanzado',
    difficultyLabel: 'Avanzado',
    goal: 'Fortalecer los isquiosurales en contracción excéntrica para prevenir lesiones. Es prevención: no corrige la técnica (van der Horst et al., 2015).',
    execution: 'De rodillas, con los tobillos sujetos por un compañero. Bajar el tronco hacia adelante lo más lento posible, con la cadera extendida, y frenar la caída con las manos.',
    commonErrors: 'Flexionar la cadera para acortar la palanca o dejarse caer sin frenar.',
    cues: '«Baja como una tabla, lo más lento que puedas»',
    dosingByCat: {
      'Sub-14': 'Según la progresión de van der Horst et al. (2015); el entrenador fija series y repeticiones.',
      'Sub-16': 'Según la progresión de van der Horst et al. (2015); el entrenador fija series y repeticiones.',
      'Sub-18': 'Según la progresión de van der Horst et al. (2015); el entrenador fija series y repeticiones.'
    },
    dosing: 'Progresión del estudio de van der Horst et al. (2015): 25 sesiones en 13 semanas. Series y repeticiones a definir por el entrenador según el nivel del atleta.'
  }
];

// Banda de edad de trabajo (misma regla que el servicio de visión, ADR-018). No es una categoría oficial.
export function bandaDeEdad(edad) {
  const e = Number(edad);
  if (!Number.isFinite(e) || e < 10 || e > 17) return null;
  return e <= 13 ? 'Sub-14' : e <= 15 ? 'Sub-16' : 'Sub-18';
}

const NIVEL = { iniciacion: 0, intermedio: 1, avanzado: 2 };

/** Objetivo de corrección de un hallazgo. Lo decide el servicio de visión según el sentido del error (ADR-027). */
export const objetivoDeHallazgo = h => (h && h.correccion && typeof h.correccion.objetivo === 'string' ? h.correccion.objetivo : null);

/** Hallazgos de un análisis anterior a ADR-027: no traen la corrección según el sentido del error. */
export const sinCorreccionPorSentido = hallazgos =>
  (hallazgos || []).some(h => h && !('correccion' in h));

/**
 * Ejercicios del catálogo que corrigen los hallazgos, del más urgente al menos urgente.
 * La prioridad es el mayor |z| de los hallazgos a los que responde cada ejercicio. Un hallazgo sin corrección
 * asociada (por ejemplo, más pasos por segundo que la referencia) no suma ejercicios. Cada ejercicio trae
 * `respondeA`: los hallazgos que lo justifican.
 */
export function ejerciciosParaHallazgos(hallazgos, catalogo = CATALOGO_EJERCICIOS) {
  const conObjetivo = (hallazgos || []).filter(objetivoDeHallazgo);
  return catalogo
    .map(d => {
      const respondeA = conObjetivo.filter(h => (d.objetivos || []).includes(objetivoDeHallazgo(h)));
      const urgencia = Math.max(0, ...respondeA.map(h => Math.abs(Number(h.z) || 0)));
      return { ...d, respondeA, urgencia, prioritario: respondeA.some(h => h.severidad === 'alta') };
    })
    .filter(d => d.respondeA.length)
    // A igual urgencia, primero el más simple: la progresión va de iniciación a avanzado.
    .sort((a, b) => b.urgencia - a.urgencia || (NIVEL[a.difficulty] ?? 9) - (NIVEL[b.difficulty] ?? 9));
}

/** Dosis del ejercicio según la banda de edad; sin banda, la define el entrenador. */
export function dosisPara(ejercicio, banda) {
  return (banda && ejercicio.dosingByCat?.[banda]) || 'Dosis a definir por el entrenador (edad no registrada o fuera de rango)';
}
