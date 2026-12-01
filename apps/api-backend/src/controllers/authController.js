/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Controlador de Autenticación y Seguridad (authController.js)
 * Descripción: Implementa el registro, inicio de sesión y consulta de perfil con
 *              cifrado seguro de contraseñas y emisión de tokens firmados JSON Web Tokens (JWT).
 * =========================================================================================
 */

const dbRepository = require('../db/repository');
const { sign } = require('../config/jwt');
const { clientIp } = require('../config/security');
const { limits, reject } = require('../services/rateLimit');
const v = require('../services/validation');
const acceso = require('../services/cuentaAcceso');
const sesiones = require('../services/sesiones');

let bcrypt = null;
try { bcrypt = require('bcryptjs'); } catch { bcrypt = null; }
// Hash de relleno: si el correo no existe se compara igual contra él, para que el tiempo de
// respuesta no revele qué correos están registrados.
const DUMMY_HASH = bcrypt ? bcrypt.hashSync('metahub-dummy-password', 10) : null;

function tokenFor(user) {
  return sign({ id: user.id, email: user.email, role: user.role, name: user.name });
}

/**
 * Registra un nuevo entrenador en la plataforma MetaHub
 * @route POST /api/auth/register
 */
async function register(req, res) {
  const limited = limits.register.hit(clientIp(req));
  if (!limited.allowed) return reject(res, limited, 'Demasiados registros desde esta conexión. Intenta más tarde.');
  try {
    const body = req.body || {};
    const name = v.text(body.name, { field: 'El nombre completo', min: 2, max: 100 });
    const email = v.email(body.email);
    const password = v.newPassword(body.password);
    const organizationName = v.text(body.organizationName, { field: 'El club o establecimiento', min: 2, max: 160, required: false });
    // Política de registro de la instalación (ADR-039): abierto, con código de invitación o cerrado.
    acceso.verificarRegistro(body);

    // Por directriz de seguridad RNF03, el registro público asigna estrictamente el rol 'entrenador'
    const user = await dbRepository.createUser({
      name, email, password, role: 'entrenador', organizationName: organizationName || ''
    });

    res.statusCode = 201;
    return res.json({ message: 'Entrenador registrado exitosamente en MetaHub.', user, token: tokenFor(user),
      refreshToken: await sesiones.emitir(user.id) });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'No se pudo completar el registro.' });
  }
}

/**
 * Autentica una cuenta mediante credenciales y emite token JWT
 * @route POST /api/auth/login
 */
async function login(req, res) {
  const ip = clientIp(req);
  const byIp = limits.loginIp.hit(ip);
  if (!byIp.allowed) return reject(res, byIp, 'Demasiados intentos de inicio de sesión. Espera unos minutos.');
  try {
    const body = req.body || {};
    if (typeof body.email !== 'string' || !body.email.trim() || body.email.length > 150) {
      throw v.invalid('El correo electrónico y la contraseña son requeridos.');
    }
    const email = body.email.trim().toLowerCase();
    const password = v.loginPassword(body.password);

    const accountKey = ip + '|' + email;
    const byAccount = limits.loginAccount.hit(accountKey);
    if (!byAccount.allowed) return reject(res, byAccount, 'Demasiados intentos para esta cuenta. Espera unos minutos.');

    const user = await dbRepository.findUserByEmail(email);
    const isValid = user
      ? await dbRepository.validatePassword(user, password)
      : (DUMMY_HASH ? (await bcrypt.compare(password, DUMMY_HASH), false) : false);
    if (!isValid) {
      return res.status(401).json({ error: 'Credenciales inválidas. Comprueba el correo o contraseña ingresada.' });
    }

    limits.loginAccount.clear(accountKey);
    const safeUser = dbRepository.sanitizeUser(user);
    return res.status(200).json({ message: 'Inicio de sesión exitoso en MetaHub Performance Lab.', user: safeUser, token: tokenFor(safeUser),
      refreshToken: await sesiones.emitir(safeUser.id) });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'No se pudo iniciar sesión. Intenta nuevamente.' });
  }
}

/**
 * Obtiene el perfil del usuario autenticado a partir de su JWT
 * @route GET /api/auth/me
 */
async function getProfile(req, res) {
  try {
    const user = await dbRepository.findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Perfil no encontrado.' });
    return res.json({ user });
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo cargar el perfil.' });
  }
}

/**
 * Política pública de acceso: registro abierto, con código o cerrado, y si hay recuperación por correo.
 * @route GET /api/auth/config
 */
function getConfig(req, res) {
  return res.json(acceso.configuracionPublica());
}

const RESPUESTA_OLVIDO = 'Si el correo tiene una cuenta en MetaHub, te enviamos un enlace para restablecer la contraseña. Revisa tu bandeja de entrada y la de spam.';

/**
 * Pide un enlace para restablecer la contraseña. Responde lo mismo exista o no la cuenta.
 * @route POST /api/auth/password/forgot
 */
async function forgotPassword(req, res) {
  const byIp = limits.resetIp.hit(clientIp(req));
  if (!byIp.allowed) return reject(res, byIp, 'Demasiadas solicitudes desde esta conexión. Intenta más tarde.');
  try {
    if (!acceso.correoDisponible()) {
      return res.status(403).json({ error: 'Esta instalación no envía correos. Pide a tu entrenador o a la institución que restablezca tu acceso.' });
    }
    const email = v.email((req.body || {}).email);
    const byEmail = limits.resetCorreo.hit(email);
    if (!byEmail.allowed) return res.json({ message: RESPUESTA_OLVIDO });
    const user = await dbRepository.findUserByEmail(email);
    if (user) {
      const enlace = await acceso.crearEnlace(user.id);
      await acceso.enviarEnlace({ para: user.email, nombre: user.name, url: enlace.url, minutos: enlace.minutos })
        .catch(e => console.error('Recuperación: no se pudo enviar el correo:', e.code || e.message));
    }
    return res.json({ message: RESPUESTA_OLVIDO });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'No se pudo procesar la solicitud.' });
  }
}

/**
 * Cambia la contraseña con un enlace válido.
 * @route POST /api/auth/password/reset
 */
async function resetPassword(req, res) {
  const byIp = limits.resetIp.hit(clientIp(req));
  if (!byIp.allowed) return reject(res, byIp, 'Demasiadas solicitudes desde esta conexión. Intenta más tarde.');
  try {
    const body = req.body || {};
    const password = v.newPassword(body.password);
    const userId = await acceso.consumirEnlace(body.token);
    const ok = await dbRepository.updatePassword(userId, password);
    if (!ok) return res.status(400).json({ error: 'El enlace no es válido o ya venció. Pide uno nuevo.' });
    // Con la contraseña nueva se cierran todas las sesiones abiertas de la cuenta (ADR-040).
    await sesiones.revocarTodas(userId);
    return res.json({ message: 'Contraseña actualizada. Ya puedes iniciar sesión con la nueva.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'No se pudo cambiar la contraseña.' });
  }
}

/**
 * Renueva la sesión: entrega un acceso nuevo y rota el token de renovación (ADR-040).
 * @route POST /api/auth/refresh
 */
async function refresh(req, res) {
  const byIp = limits.refresh.hit(clientIp(req));
  if (!byIp.allowed) return reject(res, byIp, 'Demasiadas renovaciones de sesión. Espera unos minutos.');
  try {
    const { userId, refreshToken } = await sesiones.rotar((req.body || {}).refreshToken);
    const user = await dbRepository.findUserById(userId);
    if (!user) { await sesiones.revocarTodas(userId); return res.status(401).json({ error: 'La cuenta ya no existe.' }); }
    return res.json({ user, token: tokenFor(user), refreshToken });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'No se pudo renovar la sesión.' });
  }
}

/**
 * Cierra la sesión del dispositivo: revoca su token de renovación.
 * @route POST /api/auth/logout
 */
async function logout(req, res) {
  try { await sesiones.revocar((req.body || {}).refreshToken); } catch { /* cerrar sesión nunca falla para el usuario */ }
  return res.json({ message: 'Sesión cerrada.' });
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getProfile,
  getConfig,
  forgotPassword,
  resetPassword
};
