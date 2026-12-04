/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Enrutador y Servidor Principal de Aplicación (app.js)
 * Descripción: Define el enrutamiento HTTP, políticas de CORS, análisis de payloads JSON,
 *              servidor de archivos estáticos para la interfaz PWA y despacho de controladores.
 * =========================================================================================
 */

const authController = require('./controllers/authController');
const athleteController = require('./controllers/athleteController');
const sessionController = require('./controllers/sessionController');
const portalController = require('./controllers/portalController');
const sessionReviewController = require('./controllers/sessionReviewController');
const athleteVideoController = require('./controllers/athleteVideoController');
const organizationController = require('./controllers/organizationController');
const clubController = require('./controllers/clubController');
const collaborationController = require('./controllers/collaborationController');
const cvProxyController = require('./controllers/cvProxyController');
const { verifyToken, requireRole } = require('./middleware/authMiddleware');
const { applyCors, applySecurityHeaders } = require('./config/security');
const { limits, reject } = require('./services/rateLimit');

// Tamaño máximo de un cuerpo JSON. Los videos no pasan por aquí (se transmiten como binario).
const JSON_LIMIT = 2 * 1024 * 1024;

// La interfaz web la sirve nginx (apps/frontend). La API ya no entrega archivos estáticos.

/**
 * Función auxiliar para parsear de forma asíncrona cuerpos de solicitud en formato JSON
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    let exceeded = false;
    req.on('error', reject);
    req.on('data', chunk => {
      size += Buffer.byteLength(chunk);
      if (size > JSON_LIMIT) {
        exceeded = true;
        const error = new Error('El cuerpo JSON supera el máximo de 2 MiB.');
        error.statusCode = 413;
        reject(error);
        return;
      }
      if (!exceeded) data += chunk;
    });
    req.on('end', () => {
      if (exceeded) return;
      try {
        const parsed = data ? JSON.parse(data) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
        resolve(parsed);
      } catch {
        const error = new Error('Se requiere un objeto JSON válido.');
        error.statusCode = 400;
        reject(error);
      }
    });
  });
}

/**
 * Despachador central de peticiones HTTP de la API de MetaHub
 */
async function app(req, res) {
  try {
    return await dispatch(req, res);
  } catch (err) {
    // Último recurso: nunca devolver trazas ni mensajes internos.
    console.error('[api] error no controlado en', req.method, req.url.split('?')[0], err);
    if (res.headersSent) return res.destroy();
    res.statusCode = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    return res.json({ error: err.statusCode && err.statusCode < 500 ? err.message : 'Error interno del servidor.' });
  }
}

async function dispatch(req, res) {
  const url = req.url.split('?')[0];
  const method = req.method.toUpperCase();

  // Helper de serialización JSON. Las respuestas 5xx nunca exponen el mensaje interno.
  res.json = function(data) {
    if (!res.statusCode) res.statusCode = 200;
    if (res.statusCode >= 500 && data && typeof data.error === 'string' && !GENERIC_5XX.has(data.error)) {
      console.error('[api] error', res.statusCode, 'en', method, url + ':', data.error);
      data = { ...data, error: 'Error interno del servidor. Intenta nuevamente en unos minutos.' };
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
  };

  res.status = function(code) {
    res.statusCode = code;
    return res;
  };

  applySecurityHeaders(res);
  const corsAllowed = applyCors(req, res);

  // Manejo de peticiones preflight CORS (OPTIONS)
  if (method === 'OPTIONS') {
    res.statusCode = corsAllowed ? 204 : 403;
    return res.end();
  }
  if (!corsAllowed) {
    req.resume();
    return res.status(403).json({ error: 'Origen no permitido.' });
  }

  if (!url.startsWith('/api')) {
    req.resume();
    return res.status(404).json({ error: 'Ruta no encontrada. La interfaz web se sirve desde el frontend.' });
  }

  // Servicio de visión: autenticado y con límite de tasa (el cuerpo es multipart, no JSON).
  if (url === '/api/cv' || url.startsWith('/api/cv/')) {
    return cvProxyController.handle(req, res);
  }

  // El video llega como binario: no debe pasar por el parser JSON.
  if (method === 'POST' && (url === '/api/portal/videos' || url === '/api/capture/videos')) {
    return verifyToken(req, res, () => {
      const limited = limits.upload.hit('usuario:' + req.user.id);
      if (!limited.allowed) {
        req.resume();
        return reject(res, limited, 'Has alcanzado el máximo de videos por hora. Intenta más tarde.');
      }
      return athleteVideoController.handle(req, res);
    });
  }

  // Parsear cuerpo de la petición si es POST o PUT
  if (method !== 'GET') {
    try {
      req.body = await parseJsonBody(req);
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }
  } else {
    req.body = {};
  }

  // =======================================================================================
  // DEFINICIÓN DE RUTAS DEL API
  // =======================================================================================

  // Ruta raíz de API: Documentación informativa
  if (method === 'GET' && (url === '/api' || url === '/api/info')) {
    return res.json({
      name: 'MetaHub API Backend',
      version: '1.1.0',
      description: 'API REST para gestión de atletas, sesiones y autenticación JWT en MetaHub (Memoria UCT)',
      autores: ['Felipe Arellano Vargas', 'Sofía Henríquez Soto'],
      profesorGuia: 'Dr. Marcos Lévano',
      endpoints: {
        health: 'GET /api/health',
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        profile: 'GET /api/auth/me (Requiere JWT)',
        athletes: 'GET, POST, PUT /:id, DELETE /:id /api/athletes (Requiere JWT)',
        sessions: 'GET, POST /api/sessions, GET /api/athletes/:id/sessions (Requiere JWT)',
        portal: 'GET /api/portal/me (Requiere JWT con rol atleta)'
      }
    });
  }

  // Endpoint de comprobación de salud del servicio (Health Check)
  if (method === 'GET' && url === '/api/health') {
    return res.json({ status: 'ok', service: 'metahub-api-backend' });
  }

  // Avisos en tiempo real (ADR-040): conexión Server-Sent Events autenticada con el token de acceso.
  if (method === 'GET' && url === '/api/eventos') {
    return require('./services/tiempoReal').conectar(req, res);
  }

  // Datos públicos de la página de privacidad: quién es responsable, cómo contactarlo y el plazo de conservación de
  // los videos. Salen de la configuración del servidor (los define la institución), no se inventan en la interfaz.
  if (method === 'GET' && url === '/api/privacidad') {
    const dias = Number(process.env.RETENTION_DAYS);
    return res.json({
      responsable: process.env.DATA_CONTROLLER_NAME || null,
      contacto: process.env.DATA_CONTACT_EMAIL || null,
      retencionDias: Number.isInteger(dias) && dias > 0 ? dias : null,
      asistenteIA: Boolean(process.env.ANTHROPIC_API_KEY)
    });
  }

  if (url === '/api/organization') {
    return verifyToken(req, res, () => organizationController.handle(req, res));
  }
  if (url === '/api/capture/videos' || url.startsWith('/api/capture/videos/') || url === '/api/portal/videos' || url.startsWith('/api/portal/videos/') || url.startsWith('/api/videos/')) {
    return verifyToken(req, res, () => athleteVideoController.handle(req, res));
  }

  if (url === '/api/reviews' || url.startsWith('/api/reviews/')) {
    return verifyToken(req, res, () => sessionReviewController.handle(req, res));
  }

  // Rutas públicas de autenticación
  if (method === 'POST' && url === '/api/auth/register') {
    return authController.register(req, res);
  }

  if (method === 'POST' && url === '/api/auth/login') {
    return authController.login(req, res);
  }

  // Sesiones renovables (ADR-040).
  if (method === 'POST' && url === '/api/auth/refresh') {
    return authController.refresh(req, res);
  }
  if (method === 'POST' && url === '/api/auth/logout') {
    return authController.logout(req, res);
  }

  // Acceso a la cuenta (ADR-039): política de registro y recuperación de contraseña.
  if (method === 'GET' && url === '/api/auth/config') {
    return authController.getConfig(req, res);
  }
  if (method === 'POST' && url === '/api/auth/password/forgot') {
    return authController.forgotPassword(req, res);
  }
  if (method === 'POST' && url === '/api/auth/password/reset') {
    return authController.resetPassword(req, res);
  }

  // Rutas protegidas - Perfil del usuario
  if (method === 'GET' && url === '/api/auth/me') {
    return verifyToken(req, res, () => authController.getProfile(req, res));
  }

  if (url === '/api/roster' || url.startsWith('/api/roster/') || url === '/api/clubs' || url.startsWith('/api/clubs/')) {
    return verifyToken(req, res, () => clubController.handle(req, res));
  }

  // Seguimiento compartido: el servicio valida propiedad y rol en cada operación.
  if (url === '/api/collaboration' || url.startsWith('/api/collaboration/')) {
    return verifyToken(req, res, () => collaborationController.handle(req, res));
  }

  // Plan de entrenamiento con calendario (ADR-035): el servicio valida rol y propiedad en cada operación.
  if (url === '/api/plan' || url.startsWith('/api/plan/')) {
    return verifyToken(req, res, async () => {
      res.setHeader('Cache-Control', 'no-store');
      const plan = require('./services/planEntrenamiento');
      try {
        const q = new URL(req.url, 'http://localhost').searchParams;
        const item = url.match(/^\/api\/plan\/actividades\/([a-zA-Z0-9-]{1,80})$/);
        const cancelar = url.match(/^\/api\/plan\/([a-zA-Z0-9-]{1,80})\/cancelar$/);
        if (method === 'GET' && url === '/api/plan') {
          return res.json(await plan.listar(req.user, q.has('athleteId') ? q.get('athleteId') : undefined));
        }
        if (method === 'POST' && url === '/api/plan') return res.status(201).json(await plan.crear(req.user, req.body));
        if (method === 'PUT' && item) return res.json(await plan.marcar(req.user, item[1], req.body));
        if (method === 'POST' && cancelar) return res.json(await plan.cancelar(req.user, cancelar[1]));
        return res.status(404).json({ error: 'Recurso no encontrado.' });
      } catch (err) {
        const status = err.statusCode || 500;
        if (status === 500) console.error('plan de entrenamiento:', err.code || err.message);
        return res.status(status).json({ error: status === 500
          ? 'No fue posible consultar o guardar el plan. Verifica la migración 011 y la conexión a la base de datos.' : err.message });
      }
    });
  }

  // Rutas protegidas - Portal del Atleta (solo rol 'atleta'; datos propios segun el JWT)
  if (method === 'GET' && url === '/api/portal/me') {
    return verifyToken(req, res, () => {
      return requireRole(['atleta'])(req, res, () => portalController.getMyPortal(req, res));
    });
  }

  // Eliminar una sesión con su video y análisis: solo el entrenador responsable del atleta.
  const sesionMatch = url.match(/^\/api\/sessions\/(\d+)$/);
  if (sesionMatch) {
    return verifyToken(req, res, () => {
      return requireRole(['entrenador'])(req, res, () => {
        if (method !== 'DELETE') {
          res.statusCode = 405;
          return res.json({ error: 'Método HTTP no permitido.' });
        }
        req.params = { id: sesionMatch[1] };
        return sessionController.deleteSession(req, res);
      });
    });
  }

  // Carga percibida de una sesión (ADR-030): el entrenador responsable o el propio atleta.
  const cargaMatch = url.match(/^\/api\/sessions\/(\d+)\/carga$/);
  if (cargaMatch) {
    return verifyToken(req, res, () => {
      return requireRole(['entrenador', 'atleta'])(req, res, async () => {
        if (method !== 'PUT') {
          res.statusCode = 405;
          return res.json({ error: 'Método HTTP no permitido.' });
        }
        try {
          return res.json(await require('./services/cargaSesion').guardar(req.user, cargaMatch[1], req.body));
        } catch (err) {
          res.statusCode = err.statusCode || 500;
          if (!err.statusCode) console.error('carga de sesión:', err.message);
          return res.json({ error: err.statusCode ? err.message : 'No se pudo guardar la carga de la sesión.' });
        }
      });
    });
  }

  // Asistente técnico (ADR-033): solo el entrenador responsable, sobre el análisis guardado de la sesión.
  const asistenteMatch = url.match(/^\/api\/sessions\/(\d+)\/asistente$/);
  if (asistenteMatch) {
    return verifyToken(req, res, () => {
      return requireRole(['entrenador'])(req, res, async () => {
        if (method !== 'POST') {
          res.statusCode = 405;
          return res.json({ error: 'Método HTTP no permitido.' });
        }
        // El límite protege el costo de las consultas a Claude; las preguntas frecuentes (reglas, ADR-042) no cuestan.
        const frecuente = req.body && typeof req.body.frecuente === 'string';
        const limited = frecuente ? { allowed: true } : limits.asistente.hit('usuario:' + req.user.id);
        if (!limited.allowed) return reject(res, limited, 'Has alcanzado el máximo de consultas al asistente por hora.');
        try {
          return res.json(await require('./services/asistente').responder(req.user, asistenteMatch[1], req.body));
        } catch (err) {
          res.statusCode = err.statusCode || 500;
          if (!err.statusCode) console.error('asistente:', err.message);
          return res.json({ error: err.statusCode ? err.message : 'El asistente no está disponible.' });
        }
      });
    });
  }

  // Rutas protegidas - Gestión de Sesiones de Carrera
  if (url === '/api/sessions') {
    return verifyToken(req, res, () => {
      return requireRole(['entrenador', 'admin'])(req, res, () => {
        if (method === 'POST') {
          return sessionController.createSession(req, res);
        }
        if (method === 'GET') {
          return sessionController.getAllSessions(req, res);
        }
        res.statusCode = 405;
        return res.json({ error: 'Método HTTP no permitido en /api/sessions.' });
      });
    });
  }

  // Rutas protegidas - Gestión de Atletas Escolares (CRUD)
  if (url === '/api/athletes' || url.startsWith('/api/athletes/')) {
    return verifyToken(req, res, () => {
      return requireRole(['entrenador', 'admin'])(req, res, () => {
        if (method === 'GET' && url === '/api/athletes') {
          return athleteController.getAthletes(req, res);
        }

        if (method === 'POST' && url === '/api/athletes') {
          return athleteController.createAthlete(req, res);
        }

        // GET /api/athletes/:athleteId/sessions
        const sessionsMatch = url.match(/^\/api\/athletes\/(\d+)\/sessions$/);
        if (method === 'GET' && sessionsMatch) {
          req.params = { athleteId: sessionsMatch[1] };
          return sessionController.getAthleteSessions(req, res);
        }

        // POST /api/athletes/:id/enlace-acceso (ADR-039): enlace para que el atleta elija una contraseña nueva
        const accesoMatch = url.match(/^\/api\/athletes\/(\d+)\/enlace-acceso$/);
        if (method === 'POST' && accesoMatch) {
          req.params = { id: accesoMatch[1] };
          return athleteController.enlaceAcceso(req, res);
        }

        // GET o POST /api/athletes/:id/consents (CU-07 / HU-10)
        const consentsMatch = url.match(/^\/api\/athletes\/(\d+)\/consents$/);
        if (consentsMatch) {
          req.params = { id: consentsMatch[1] };
          if (method === 'GET') {
            return athleteController.getAthleteConsents(req, res);
          }
          if (method === 'POST') {
            return athleteController.createAthleteConsent(req, res);
          }
        }

        // GET, PUT o DELETE /api/athletes/:id
        const idMatch = url.match(/^\/api\/athletes\/(\d+)$/);
        if (idMatch) {
          req.params = { id: idMatch[1] };
          if (method === 'GET') {
            return athleteController.getAthleteById(req, res);
          }
          if (method === 'PUT') {
            return athleteController.updateAthlete(req, res);
          }
          if (method === 'DELETE') {
            return athleteController.deleteAthlete(req, res);
          }
        }

        res.statusCode = 404;
        return res.json({ error: 'Recurso de atletas no encontrado en la API.' });
      });
    });
  }

  // Ruta 404 por defecto
  res.statusCode = 404;
  return res.json({ error: 'Ruta no encontrada en la API de VeloPist.' });
}

// Mensajes genéricos que ya son seguros (no se reemplazan ni se vuelven a registrar).
const GENERIC_5XX = new Set([
  'Error interno del servidor.',
  'Error interno del servidor. Intenta nuevamente en unos minutos.',
  'La carga de videos requiere PostgreSQL.',
  ...Object.values(require('./services/asistente').MENSAJES)
]);

module.exports = app;
