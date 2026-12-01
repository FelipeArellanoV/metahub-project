// Plan de entrenamiento con calendario (ADR-035).
// El entrenador responsable programa ejercicios en días de la semana durante N semanas y, si quiere, videos de
// control. Cada día programado se guarda como una fila: el alumno marca las suyas y el cumplimiento se calcula
// solo con lo que ya debía hacerse (hasta hoy). Identidad y permisos salen del JWT, nunca del body.
const crypto = require('crypto');
const repository = require('../db/repository');
const athleteAccess = require('./athleteAccess');
const { getPool } = require('../db/pgClient');

const LIMITES = { semanas: 12, ejercicios: 8, ocurrencias: 250, planes: 6 };
const ZONA = process.env.TZ_ENTRENAMIENTO || 'America/Santiago';
const memoria = { planes: [], items: [] };

function fail(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
}
function entero(value, label) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) fail(400, label + ' inválido.');
  return n;
}
function texto(value, label, max, opcional = false) {
  if (opcional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || (!opcional && !value.trim()) || value.length > max) {
    fail(400, label + ': texto requerido, máximo ' + max + ' caracteres.');
  }
  return value.trim();
}

// Fechas de calendario como 'AAAA-MM-DD', calculadas en UTC para que la zona horaria no corra los días.
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
function aDia(s) {
  if (typeof s !== 'string' || !FECHA.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s ? d : null;
}
const sumarDias = (s, n) => new Date(aDia(s).getTime() + n * 86400000).toISOString().slice(0, 10);
/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
const diaSemana = s => ((aDia(s).getUTCDay() + 6) % 7) + 1;
/** Fecha de hoy en la zona del colegio (por defecto Chile continental). */
function hoy(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/**
 * Valida la plantilla del plan y genera las fechas. Función pura: no toca la base de datos.
 * - inicio: primer día del plan; la semana k va de inicio + 7(k-1) a inicio + 7k - 1.
 * - ejercicios: [{ drillId?, title, dose?, details?, days: [1..7] }].
 * - controles: 'ninguno' | 'final' | 'mitad_y_final'. El video de control cae en el último día con ejercicios de
 *   esa semana, para que el alumno lo grabe en un día que igual va a entrenar.
 */
function generarOcurrencias(body, hoyStr = hoy()) {
  const inicio = body.startsOn;
  if (!aDia(inicio)) fail(400, 'La fecha de inicio debe tener el formato AAAA-MM-DD.');
  if (inicio < sumarDias(hoyStr, -7)) fail(400, 'El plan no puede empezar hace más de una semana.');
  if (inicio > sumarDias(hoyStr, 120)) fail(400, 'El plan debe empezar dentro de los próximos 4 meses.');
  const semanas = Number(body.weeks);
  if (!Number.isInteger(semanas) || semanas < 1 || semanas > LIMITES.semanas) fail(400, 'El plan dura de 1 a ' + LIMITES.semanas + ' semanas.');
  const lista = body.exercises;
  if (!Array.isArray(lista) || !lista.length) fail(400, 'Agrega al menos un ejercicio al plan.');
  if (lista.length > LIMITES.ejercicios) fail(400, 'Máximo ' + LIMITES.ejercicios + ' ejercicios por plan.');
  const ejercicios = lista.map((e, i) => {
    if (!e || typeof e !== 'object') fail(400, 'Ejercicio ' + (i + 1) + ' inválido.');
    const drillId = e.drillId === undefined || e.drillId === null || e.drillId === '' ? null : e.drillId;
    if (drillId !== null && (typeof drillId !== 'string' || !/^D-\d{2}$/.test(drillId))) fail(400, 'Código de ejercicio inválido.');
    const dias = Array.isArray(e.days) ? [...new Set(e.days.map(Number))].sort() : [];
    if (!dias.length || dias.some(d => !Number.isInteger(d) || d < 1 || d > 7)) {
      fail(400, 'Elige al menos un día de la semana para «' + (typeof e.title === 'string' ? e.title : 'el ejercicio') + '».');
    }
    return { drillId, title: texto(e.title, 'Nombre del ejercicio', 160), dose: texto(e.dose, 'Dosis', 300, true),
      details: texto(e.details, 'Indicaciones', 600, true), dias };
  });
  const controles = body.videoControl === undefined ? 'final' : body.videoControl;
  if (!['ninguno', 'final', 'mitad_y_final'].includes(controles)) fail(400, 'Video de control: ninguno, final o mitad_y_final.');

  const fin = sumarDias(inicio, semanas * 7 - 1);
  const ocurrencias = [];
  for (let k = 0; k < semanas * 7; k++) {
    const fecha = sumarDias(inicio, k);
    const dia = diaSemana(fecha);
    for (const e of ejercicios) {
      if (e.dias.includes(dia)) {
        ocurrencias.push({ fecha, tipo: 'ejercicio', drillId: e.drillId, title: e.title, dose: e.dose, details: e.details });
      }
    }
  }
  const semanasControl = controles === 'ninguno' ? [] : controles === 'final' || semanas < 2 ? [semanas] : [Math.ceil(semanas / 2), semanas];
  for (const s of [...new Set(semanasControl)]) {
    const desde = sumarDias(inicio, (s - 1) * 7), hasta = sumarDias(inicio, s * 7 - 1);
    const fechas = ocurrencias.filter(o => o.fecha >= desde && o.fecha <= hasta).map(o => o.fecha);
    const fecha = fechas.length ? fechas[fechas.length - 1] : hasta;
    ocurrencias.push({ fecha, tipo: 'video_control', drillId: null, title: 'Video de control',
      dose: '', details: 'Graba un video de carrera como en la guía de grabación para ver si la falla mejoró.' });
  }
  if (ocurrencias.length > LIMITES.ocurrencias) fail(400, 'El plan genera demasiadas actividades (' + ocurrencias.length + '); reduce días o semanas.');
  ocurrencias.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.tipo === 'video_control') - (b.tipo === 'video_control'));
  return { inicio, fin, semanas, controles, ejercicios, ocurrencias };
}

/** Cumplimiento: hechas sobre las que ya tocaban (fecha ≤ hoy). Las futuras no cuentan en contra. */
function cumplimiento(items, hoyStr = hoy()) {
  const vencidas = items.filter(i => i.fecha <= hoyStr);
  const hechas = vencidas.filter(i => i.done).length;
  return { programadas: items.length, hastaHoy: vencidas.length, hechas,
    porcentaje: vencidas.length ? Math.round((hechas / vencidas.length) * 100) : null,
    adelantadas: items.filter(i => i.fecha > hoyStr && i.done).length };
}

async function alumnoDe(user, requestedId, escritura) {
  if (user.role === 'atleta') {
    const athlete = await repository.getAthleteByUserId(user.id);
    if (!athlete) fail(404, 'Tu cuenta no tiene ficha de atleta vinculada.');
    if (requestedId !== undefined && requestedId !== null && entero(requestedId, 'Atleta') !== athlete.id) fail(403, 'Solo puedes ver tu propio plan.');
    return athlete;
  }
  if (user.role !== 'entrenador') fail(403, 'Perfil no autorizado.');
  if (!escritura) return athleteAccess.readable(user, requestedId);
  const athlete = await repository.getAthleteByIdForTrainer(entero(requestedId, 'Atleta'), user.id);
  if (!athlete) fail(404, 'Atleta no encontrado.');
  return athlete;
}

const COLUMNAS_PLAN = `id, athlete_id AS "athleteId", title, goal, to_char(starts_on,'YYYY-MM-DD') AS "startsOn",
  to_char(ends_on,'YYYY-MM-DD') AS "endsOn", weeks, source_session_id AS "sourceSessionId", cancelled, created_at AS "createdAt"`;
const COLUMNAS_ITEM = `id, plan_id AS "planId", to_char(fecha,'YYYY-MM-DD') AS fecha, tipo, drill_id AS "drillId", title, dose,
  details, done, done_at AS "doneAt", version`;

function armar(planes, items, hoyStr) {
  return planes.map(p => {
    const propios = items.filter(i => i.planId === p.id);
    const estado = p.cancelled ? 'cancelado' : p.endsOn < hoyStr ? 'terminado' : p.startsOn > hoyStr ? 'por_empezar' : 'activo';
    return { ...p, estado, items: propios, cumplimiento: cumplimiento(propios.filter(() => !p.cancelled), hoyStr) };
  });
}

/** Planes del alumno (los más recientes primero) con sus días y el cumplimiento hasta hoy. */
async function listar(user, requestedId) {
  const athlete = await alumnoDe(user, requestedId, false);
  const hoyStr = hoy();
  const pool = getPool();
  let planes, items;
  if (pool) {
    planes = (await pool.query(`SELECT ${COLUMNAS_PLAN} FROM training_plans WHERE athlete_id=$1
      ORDER BY starts_on DESC, created_at DESC LIMIT ${LIMITES.planes}`, [athlete.id])).rows;
    items = planes.length ? (await pool.query(`SELECT ${COLUMNAS_ITEM} FROM training_plan_items WHERE plan_id = ANY($1)
      ORDER BY fecha, tipo, title`, [planes.map(p => p.id)])).rows : [];
  } else {
    planes = memoria.planes.filter(p => p.athleteId === athlete.id)
      .sort((a, b) => b.startsOn.localeCompare(a.startsOn) || b.createdAt.localeCompare(a.createdAt)).slice(0, LIMITES.planes);
    items = memoria.items.filter(i => planes.some(p => p.id === i.planId)).map(({ athleteId, ...i }) => ({ ...i }));
  }
  return {
    athlete: { id: athlete.id, name: athlete.name },
    hoy: hoyStr,
    planes: armar(planes, items, hoyStr),
    permisos: { crear: user.role === 'entrenador' && Number(athlete.trainerId) === Number(user.id), marcar: user.role === 'atleta' },
    storage: pool ? 'postgresql' : 'memory'
  };
}

/** Crea el plan y todos sus días. Reintentar con el mismo requestId devuelve el mismo plan. */
async function crear(user, body = {}) {
  if (user.role !== 'entrenador') fail(403, 'Solo el entrenador puede crear planes de entrenamiento.');
  const athlete = await alumnoDe(user, body.athleteId, true);
  const requestId = texto(body.requestId, 'requestId', 80);
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(requestId)) fail(400, 'requestId inválido.');
  const hoyStr = hoy();
  const plan = generarOcurrencias(body, hoyStr);
  const title = texto(body.title === undefined ? 'Plan de ' + plan.semanas + ' semanas' : body.title, 'Título', 160);
  const goal = texto(body.goal, 'Objetivo', 300, true);
  const fuente = body.sourceSessionId === undefined || body.sourceSessionId === null ? null : entero(body.sourceSessionId, 'Sesión de origen');
  const id = crypto.randomUUID();
  const pool = getPool();
  if (!pool) {
    const previo = memoria.planes.find(p => p.createdBy === user.id && p.requestId === requestId);
    if (previo) return { plan: previo.id, repetido: true };
    if (memoria.planes.some(p => p.athleteId === athlete.id && !p.cancelled && p.endsOn >= plan.inicio && p.startsOn <= plan.fin && p.endsOn >= hoyStr)) {
      fail(409, 'El alumno ya tiene un plan en esas fechas. Cancélalo antes de crear otro.');
    }
    memoria.planes.push({ id, athleteId: athlete.id, title, goal, startsOn: plan.inicio, endsOn: plan.fin, weeks: plan.semanas,
      sourceSessionId: fuente, cancelled: false, createdAt: new Date().toISOString(), createdBy: user.id, requestId });
    for (const o of plan.ocurrencias) {
      memoria.items.push({ id: crypto.randomUUID(), planId: id, athleteId: athlete.id, fecha: o.fecha, tipo: o.tipo, drillId: o.drillId,
        title: o.title, dose: o.dose, details: o.details, done: false, doneAt: null, version: 1 });
    }
    return { plan: id, actividades: plan.ocurrencias.length };
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const rel = (await client.query('SELECT trainer_id FROM athletes WHERE id=$1 FOR UPDATE', [athlete.id])).rows[0];
    if (!rel || rel.trainer_id !== Number(user.id)) fail(403, 'La vinculación de esta ficha cambió.');
    const previo = (await client.query('SELECT id FROM training_plans WHERE created_by=$1 AND request_id=$2', [user.id, requestId])).rows[0];
    if (previo) { await client.query('COMMIT'); return { plan: previo.id, repetido: true }; }
    if (fuente !== null) {
      const s = (await client.query('SELECT 1 FROM sessions WHERE id=$1 AND athlete_id=$2', [fuente, athlete.id])).rows[0];
      if (!s) fail(400, 'La sesión de origen no es de este alumno.');
    }
    const choque = (await client.query(`SELECT 1 FROM training_plans WHERE athlete_id=$1 AND NOT cancelled
      AND ends_on >= $2::date AND starts_on <= $3::date AND ends_on >= $4::date LIMIT 1`, [athlete.id, plan.inicio, plan.fin, hoyStr])).rows[0];
    if (choque) fail(409, 'El alumno ya tiene un plan en esas fechas. Cancélalo antes de crear otro.');
    await client.query(`INSERT INTO training_plans(id,athlete_id,title,goal,starts_on,ends_on,weeks,source_session_id,created_by,request_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [id, athlete.id, title, goal, plan.inicio, plan.fin, plan.semanas, fuente, user.id, requestId]);
    const valores = [], params = [];
    plan.ocurrencias.forEach((o, n) => {
      const b = n * 9;
      valores.push(`($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9})`);
      params.push(crypto.randomUUID(), id, athlete.id, o.fecha, o.tipo, o.drillId, o.title, o.dose, o.details);
    });
    await client.query(`INSERT INTO training_plan_items(id,plan_id,athlete_id,fecha,tipo,drill_id,title,dose,details) VALUES ${valores.join(',')}`, params);
    await client.query('INSERT INTO collaboration_events(id,athlete_id,actor_id,kind,entity_id) VALUES($1,$2,$3,$4,$5)',
      [crypto.randomUUID(), athlete.id, user.id, 'plan.create', id]);
    await client.query('COMMIT');
    require('./tiempoReal').publicar('plan', { athleteId: athlete.id });
    return { plan: id, actividades: plan.ocurrencias.length };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') fail(409, 'Solicitud repetida; vuelve a cargar el calendario.');
    throw error;
  } finally {
    client.release();
  }
}

/** El alumno marca o desmarca un día. No puede marcar días futuros ni los de un plan cancelado. */
async function marcar(user, itemId, body = {}) {
  if (user.role !== 'atleta') fail(403, 'Solo el alumno registra su cumplimiento.');
  if (typeof itemId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(itemId)) fail(400, 'Actividad inválida.');
  if (typeof body.done !== 'boolean') fail(400, 'done debe ser verdadero o falso.');
  const version = entero(body.version, 'Versión');
  const athlete = await alumnoDe(user, undefined, true);
  const hoyStr = hoy();
  const pool = getPool();
  if (!pool) {
    const item = memoria.items.find(i => i.id === itemId && i.athleteId === athlete.id);
    if (!item) fail(404, 'Actividad no encontrada.');
    const plan = memoria.planes.find(p => p.id === item.planId);
    if (plan.cancelled) fail(409, 'Este plan fue cancelado por tu entrenador.');
    if (body.done && item.fecha > hoyStr) fail(400, 'Solo puedes marcar actividades de hoy o de días anteriores.');
    if (item.version !== version) fail(409, 'Otro dispositivo modificó esta actividad. Actualiza y vuelve a intentarlo.');
    Object.assign(item, { done: body.done, doneAt: body.done ? new Date().toISOString() : null, version: version + 1 });
    const { athleteId, ...record } = item;
    return { record: { ...record } };
  }
  const r = await pool.query(`UPDATE training_plan_items i SET done=$1, done_at=CASE WHEN $1 THEN now() ELSE NULL END, version=i.version+1
    FROM training_plans p WHERE i.id=$2 AND i.athlete_id=$3 AND i.version=$4 AND p.id=i.plan_id AND NOT p.cancelled
      AND (NOT $1 OR i.fecha <= $5::date)
    RETURNING i.id, i.plan_id AS "planId", to_char(i.fecha,'YYYY-MM-DD') AS fecha, i.tipo, i.drill_id AS "drillId", i.title,
      i.dose, i.details, i.done, i.done_at AS "doneAt", i.version`,
  [body.done, itemId, athlete.id, version, hoyStr]);
  if (r.rows[0]) { require('./tiempoReal').publicar('plan', { athleteId: athlete.id }); return { record: r.rows[0] }; }
  const actual = (await pool.query(`SELECT to_char(i.fecha,'YYYY-MM-DD') AS fecha, i.version, p.cancelled FROM training_plan_items i
    JOIN training_plans p ON p.id=i.plan_id WHERE i.id=$1 AND i.athlete_id=$2`, [itemId, athlete.id])).rows[0];
  if (!actual) fail(404, 'Actividad no encontrada.');
  if (actual.cancelled) fail(409, 'Este plan fue cancelado por tu entrenador.');
  if (body.done && actual.fecha > hoyStr) fail(400, 'Solo puedes marcar actividades de hoy o de días anteriores.');
  fail(409, 'Otro dispositivo modificó esta actividad. Actualiza y vuelve a intentarlo.');
}

/** El entrenador responsable cancela un plan; lo ya marcado se conserva como registro. */
async function cancelar(user, planId) {
  if (user.role !== 'entrenador') fail(403, 'Solo el entrenador puede cancelar el plan.');
  if (typeof planId !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(planId)) fail(400, 'Plan inválido.');
  const pool = getPool();
  if (!pool) {
    const plan = memoria.planes.find(p => p.id === planId);
    if (!plan) fail(404, 'Plan no encontrado.');
    await alumnoDe(user, plan.athleteId, true);
    plan.cancelled = true;
    return { plan: plan.id, cancelled: true };
  }
  const r = await pool.query(`UPDATE training_plans p SET cancelled=TRUE FROM athletes a
    WHERE p.id=$1 AND a.id=p.athlete_id AND a.trainer_id=$2 RETURNING p.id, p.athlete_id`, [planId, user.id]);
  if (!r.rows[0]) fail(404, 'Plan no encontrado.');
  await pool.query('INSERT INTO collaboration_events(id,athlete_id,actor_id,kind,entity_id) VALUES($1,$2,$3,$4,$5)',
    [crypto.randomUUID(), r.rows[0].athlete_id, user.id, 'plan.cancel', planId]);
  require('./tiempoReal').publicar('plan', { athleteId: r.rows[0].athlete_id });
  return { plan: planId, cancelled: true };
}

function _reiniciarMemoria() { memoria.planes.length = 0; memoria.items.length = 0; }

module.exports = { listar, crear, marcar, cancelar, generarOcurrencias, cumplimiento, hoy, sumarDias, diaSemana, LIMITES, _reiniciarMemoria };
