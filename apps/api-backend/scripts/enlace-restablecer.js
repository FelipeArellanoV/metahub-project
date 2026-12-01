#!/usr/bin/env node
/**
 * Genera un enlace de un solo uso para restablecer la contraseña de una cuenta (ADR-039). Sirve cuando la
 * instalación no tiene correo (SMTP) o cuando el correo no llega. El administrador lo entrega en persona o por un
 * canal seguro. Vence en 30 minutos.
 *
 *   docker compose -f docker-compose.prod.yml --env-file .env.production exec api-backend \
 *     node scripts/enlace-restablecer.js correo@ejemplo.cl
 */
const repo = require('../src/db/repository');
const { getPool } = require('../src/db/pgClient');
const acceso = require('../src/services/cuentaAcceso');

async function main() {
  const correo = (process.argv[2] || '').trim().toLowerCase();
  if (!correo) { console.error('Uso: node scripts/enlace-restablecer.js <correo>'); process.exit(2); }
  if (!getPool()) { console.error('Requiere PostgreSQL (DATABASE_URL).'); process.exit(1); }
  const user = await repo.findUserByEmail(correo);
  if (!user) { console.error('No hay una cuenta con ese correo.'); process.exit(1); }
  if (!acceso.urlApp()) { console.error('Defina APP_URL o CORS_ORIGINS para armar el enlace.'); process.exit(1); }
  const enlace = await acceso.crearEnlace(user.id);
  console.log(`Enlace para ${user.name} (${user.role}), vence en ${enlace.minutos} minutos y sirve una vez:\n${enlace.url}`);
  await getPool().end();
}

main().catch(e => { console.error(e.message); process.exit(1); });
