// Borrado de videos al eliminar una ficha y barrido de archivos huérfanos (lanzamiento, 01-12-2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { borrarArchivosDeCargas, purgarHuerfanos } = require('../src/services/retencion');

const ID = n => `0000000${n}-aaaa-bbbb-cccc-dddddddddddd`;
function dir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'mh-ret-')); }
function crear(root, nombre, horas = 10) {
  const f = path.join(root, nombre);
  fs.writeFileSync(f, 'x');
  const t = (Date.now() - horas * 3600e3) / 1000;
  fs.utimesSync(f, t, t);
  return f;
}
const poolCon = vigentes => ({ query: async (_sql, [nombres]) => ({ rows: nombres.filter(n => vigentes.includes(n)).map(n => ({ stored_name: n })) }) });

test('borrarArchivosDeCargas borra el video y su trayectoria, y rechaza nombres que no escribe la API', async () => {
  const root = dir();
  crear(root, ID(1) + '.mp4'); crear(root, ID(1) + '.mp4.pose.json'); crear(root, 'otro.txt');
  const r = await borrarArchivosDeCargas(root, [ID(1) + '.mp4', '../otro.txt', ID(2) + '.mp4']);
  assert.equal(r.filesDeleted, 2);
  assert.equal(r.errors.length, 1);
  assert.deepEqual(fs.readdirSync(root), ['otro.txt']);
});

test('purgarHuerfanos borra solo archivos de la API sin registro y con más de 6 h', async () => {
  const root = dir();
  crear(root, ID(1) + '.mp4'); crear(root, ID(1) + '.mp4.pose.json');           // vigente
  crear(root, ID(2) + '.mp4'); crear(root, ID(2) + '.mp4.pose.json');           // huérfano
  crear(root, ID(3) + '.webm.part');                                            // subida interrumpida
  crear(root, ID(4) + '.mov', 1);                                               // reciente: puede ser una subida en curso
  crear(root, 'notas.txt');                                                     // ajeno a la API
  const seco = await purgarHuerfanos({ pool: poolCon([ID(1) + '.mp4']), rootDir: root });
  assert.equal(seco.huerfanos, 3);
  assert.equal(seco.filesDeleted, 0);
  const r = await purgarHuerfanos({ pool: poolCon([ID(1) + '.mp4']), rootDir: root, dryRun: false });
  assert.equal(r.filesDeleted, 3);
  assert.deepEqual(fs.readdirSync(root).sort(), [ID(1) + '.mp4', ID(1) + '.mp4.pose.json', ID(4) + '.mov', 'notas.txt'].sort());
});

test('purgarHuerfanos sin carpeta de videos no falla', async () => {
  const r = await purgarHuerfanos({ pool: poolCon([]), rootDir: path.join(dir(), 'no-existe'), dryRun: false });
  assert.equal(r.revisados, 0);
  await assert.rejects(purgarHuerfanos({ pool: null, rootDir: dir() }));
});
