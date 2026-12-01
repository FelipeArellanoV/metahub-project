// T-12 / CU-08: purga de datos biométricos vencidos (video y archivo de pose).
// Elimina el archivo de video y su .pose.json, borra el registro de la carga y deja la sesión sin enlace
// de video. Las métricas agregadas de la sesión (IPT, resumen) se conservan: no son el registro audiovisual.
// El plazo NO tiene valor por defecto: debe definirse explícitamente (decisión de la institución y del profesor guía).
const fsp = require('node:fs/promises');
const path = require('node:path');

const STORED_NAME = /^[a-f0-9-]{36}\.(mp4|webm|mov)$/;
const DAY_MS = 24 * 60 * 60 * 1000;

async function unlinkIfExists(file) {
  try { await fsp.unlink(file); return true; }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

async function purgarVideosVencidos({ pool, rootDir, retentionDays, now = new Date(), dryRun = true }) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error('retentionDays debe ser un entero >= 1 y definirse explícitamente.');
  }
  if (!pool) throw new Error('La purga requiere PostgreSQL.');
  const root = path.resolve(rootDir);
  const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
  const { rows } = await pool.query(
    `SELECT id, session_id AS "sessionId", stored_name AS "storedName", created_at AS "createdAt"
     FROM athlete_video_uploads
     WHERE created_at < $1 AND status IN ('uploaded','queued','completed','failed')
     ORDER BY created_at, id`, [cutoff]);
  const result = { dryRun, retentionDays, cutoff: cutoff.toISOString(), candidates: rows.length, purged: 0, filesDeleted: 0, errors: [] };
  for (const row of rows) {
    if (!STORED_NAME.test(row.storedName)) { result.errors.push({ id: row.id, error: 'Nombre de archivo inválido' }); continue; }
    if (dryRun) continue;
    const video = path.join(root, row.storedName);
    try {
      if (await unlinkIfExists(video)) result.filesDeleted++;
      if (await unlinkIfExists(video + '.pose.json')) result.filesDeleted++;
    } catch (e) { result.errors.push({ id: row.id, error: e.code || e.message }); continue; }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE sessions SET video_url = '' WHERE id = $1`, [row.sessionId]);
      await client.query('DELETE FROM athlete_video_uploads WHERE id = $1', [row.id]);
      await client.query('COMMIT');
      result.purged++;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      result.errors.push({ id: row.id, error: e.message });
    } finally { client.release(); }
  }
  return result;
}

/**
 * Borra el video y su trayectoria de cada nombre guardado. Se usa al eliminar la ficha de un atleta: la base borra
 * las cargas en cascada, y sin esto los archivos quedarían en el disco sin registro que los encuentre.
 */
async function borrarArchivosDeCargas(rootDir, storedNames) {
  const root = path.resolve(rootDir);
  const out = { filesDeleted: 0, errors: [] };
  for (const name of storedNames || []) {
    if (!STORED_NAME.test(name)) { out.errors.push({ name, error: 'Nombre de archivo inválido' }); continue; }
    for (const file of [path.join(root, name), path.join(root, name + '.pose.json')]) {
      try { if (await unlinkIfExists(file)) out.filesDeleted++; } catch (e) { out.errors.push({ name, error: e.code || e.message }); }
    }
  }
  return out;
}

const ARCHIVO_DE_VIDEO = /^([a-f0-9-]{36}\.(?:mp4|webm|mov))(\.pose\.json|\.part|\.pose\.json\.tmp)?$/;
const EDAD_MINIMA_HUERFANO_MS = 6 * 60 * 60 * 1000;

/**
 * Barrido de archivos huérfanos: videos, trayectorias y subidas a medias cuyo registro ya no existe (ficha eliminada,
 * carga borrada a mano o subida interrumpida). Solo toca archivos con el formato que escribe la API y con más de 6 h,
 * para no interferir con una subida en curso (el archivo se escribe antes de insertar su registro).
 */
async function purgarHuerfanos({ pool, rootDir, now = new Date(), dryRun = true, edadMinimaMs = EDAD_MINIMA_HUERFANO_MS }) {
  if (!pool) throw new Error('El barrido requiere PostgreSQL.');
  const root = path.resolve(rootDir);
  const result = { dryRun, revisados: 0, huerfanos: 0, filesDeleted: 0, errors: [] };
  let nombres;
  try { nombres = await fsp.readdir(root); } catch (e) { if (e.code === 'ENOENT') return result; throw e; }
  const candidatos = [];
  for (const archivo of nombres) {
    const m = ARCHIVO_DE_VIDEO.exec(archivo);
    if (!m) continue;
    result.revisados++;
    let st;
    try { st = await fsp.stat(path.join(root, archivo)); } catch { continue; }
    if (!st.isFile() || now.getTime() - st.mtimeMs < edadMinimaMs) continue;
    candidatos.push({ archivo, storedName: m[1] });
  }
  if (!candidatos.length) return result;
  const { rows } = await pool.query('SELECT stored_name FROM athlete_video_uploads WHERE stored_name = ANY($1::text[])',
    [[...new Set(candidatos.map(c => c.storedName))]]);
  const vigentes = new Set(rows.map(r => r.stored_name));
  for (const c of candidatos) {
    if (vigentes.has(c.storedName)) continue;
    result.huerfanos++;
    if (dryRun) continue;
    try { if (await unlinkIfExists(path.join(root, c.archivo))) result.filesDeleted++; }
    catch (e) { result.errors.push({ archivo: c.archivo, error: e.code || e.message }); }
  }
  return result;
}

module.exports = { purgarVideosVencidos, borrarArchivosDeCargas, purgarHuerfanos };
