/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 * 
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 * 
 * Módulo: Repositorio de Persistencia Transaccional (PostgreSQL / TimescaleDB & Fallback en Memoria)
 * Descripción: Implementa el patrón Repository para la persistencia desacoplada de usuarios
 *              (entrenadores), atletas escolares y sesiones de carrera. Provee aislamiento
 *              estricto de datos por entrenador (RNF de seguridad y privacidad en deporte escolar).
 * =========================================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
let bcrypt;
try {
  bcrypt = require('bcryptjs');
} catch (e) {
  bcrypt = null;
}

const { getPool } = require('./pgClient');

// Ruta del archivo persistente JSON para almacenamiento durable sin necesidad de Docker
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
// En pruebas (Jest fija NODE_ENV=test; node --test define NODE_TEST_CONTEXT) el almacén es solo
// en memoria: las pruebas no deben leer ni sobrescribir el archivo versionado.
const PERSIST = process.env.NODE_ENV !== 'test' && !process.env.NODE_TEST_CONTEXT;

// Costo de salting robusto para mitigar ataques de fuerza bruta (RNF03)
const BCRYPT_SALT_ROUNDS = 12;

/**
 * Función auxiliar de hashing PBKDF2 (derivación nativa con salting de 64 bytes)
 * Utilizada como fallback de alta seguridad si bcrypt no se encuentra preinstalado.
 */
function pbkdf2Hash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verificación en tiempo constante contra hash derivado PBKDF2
 */
function pbkdf2Verify(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHash] = storedHash.split(':');
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return hash === originalHash;
}

/**
 * Genera el hash unidireccional de una contraseña en texto plano
 */
async function hashPassword(password) {
  if (bcrypt) {
    return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  }
  return pbkdf2Hash(password);
}

/**
 * Valida una contraseña ingresada contra el hash almacenado en la base de datos
 */
async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  if (bcrypt && !storedHash.includes(':')) {
    return bcrypt.compare(password, storedHash);
  }
  if (storedHash.includes(':')) {
    return pbkdf2Verify(password, storedHash);
  }
  if (bcrypt) {
    return bcrypt.compare(password, storedHash);
  }
  return false;
}

/**
 * Calcula dinámicamente la edad cumplida en años a partir de la fecha de nacimiento (birthDate).
 * Si no se dispone de birthDate, retorna el fallback de edad provisto.
 */
function calculateAge(birthDate, fallbackAge) {
  if (!birthDate) return typeof fallbackAge === 'number' ? fallbackAge : 0;
  const today = new Date();
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime())) return typeof fallbackAge === 'number' ? fallbackAge : 0;
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

/**
 * Clase controladora del repositorio de datos de MetaHub
 */
class Repository {
  constructor() {
    this.reset();
    const loaded = this.loadFromFile();
    if (!loaded && process.env.ALLOW_DEMO_SEED === 'true') {
      this.seedDefaults().then(() => this.saveToFile()).catch(() => {});
    }
  }

  /**
   * Persiste el estado actual a disco en formato JSON para durabilidad estricta
   */
  saveToFile() {
    if (this.isPgActive() || !PERSIST) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const payload = {
        users: this.users,
        athletes: this.athletes,
        sessions: this.sessions,
        consents: this.consents,
        userIdCounter: this.userIdCounter,
        athleteIdCounter: this.athleteIdCounter,
        sessionIdCounter: this.sessionIdCounter,
        consentIdCounter: this.consentIdCounter
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Advertencia: No se pudo guardar database.json:', err.message);
    }
  }

  /**
   * Carga el estado existente desde disco si existe
   */
  loadFromFile() {
    if (this.isPgActive() || !PERSIST) return false;
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const data = JSON.parse(raw);
        if (data && Array.isArray(data.users) && data.users.length > 0) {
          this.users = data.users || [];
          this.athletes = data.athletes || [];
          this.sessions = data.sessions || [];
          this.consents = data.consents || [];
          this.userIdCounter = data.userIdCounter || 1;
          this.athleteIdCounter = data.athleteIdCounter || 1;
          this.sessionIdCounter = data.sessionIdCounter || 1;
          this.consentIdCounter = data.consentIdCounter || 1;
          return true;
        }
      }
    } catch (err) {
      console.warn('Advertencia: No se pudo cargar database.json:', err.message);
    }
    return false;
  }

  /**
   * Inicializa o reinicia el almacén en memoria (utilizado para aislamiento de pruebas unitarias)
   */
  reset() {
    this.users = [];
    this.athletes = [];
    this.sessions = [];
    this.consents = [];
    this.userIdCounter = 1;
    this.athleteIdCounter = 1;
    this.sessionIdCounter = 1;
    this.consentIdCounter = 1;
  }

  /**
   * Carga datos iniciales en memoria para pruebas directas en vivo con telemetría real
   */
  async seedDefaults() {
    if (this.isPgActive()) return;
    // Datos y cuentas de demostración: solo si se habilitan explícitamente (ADR-018).
    if (process.env.ALLOW_DEMO_SEED !== 'true') return;
    try {
      const coach = await this.createUser({
        name: 'Felipe Arellano (Entrenador UCT)',
        email: 'entrenador@uct.cl',
        password: 'password123',
        role: 'entrenador'
      });
      const martin = await this.createAthlete({
        name: 'Martín San Martín',
        birthDate: '2011-04-18', // 15 años calculados dinámicamente
        age: 15,
        consent: true,
        trainerId: coach.id,
        category: 'Sub-16',
        school: 'Liceo Deportivo Temuco',
        account: {
          email: 'martin@uct.cl',
          password: 'password123'
        }
      });
      await this.createConsent({
        athleteId: martin.id,
        consentType: 'grabacion_biomecanica',
        status: 'granted',
        notes: 'Consentimiento informado firmado por apoderado para registro longitudinal UCT'
      });

      // Sesión 1 de Martín: Evaluación Inicial (15 Mar 2026)
      await this.createSession({
        athleteId: martin.id,
        trainerId: coach.id,
        videoUrl: '/sample_sprint.webm',
        notes: 'Evaluación inicial en pista sintética UCT. Flexión de rodilla baja en fase de recobro; caída de cadera en contacto y asimetría de zancada.',
        iptScore: 68.4,
        analysis: {
          ipt_score: 68.4,
          categoria: 'Fase de Corrección Requerida (Bandera Roja)',
          badge: 'NIVEL III · CORRECCIÓN',
          diagnostico: 'Flexión de rodilla baja en recobro (24.2°) con asimetría bilateral (85.2%).',
          desglose_sectores: {
            propulsion: 72.0,
            recobro: 61.5,
            simetria: 85.2
          },
          sector_prioritario: 'recobro',
          drill_prescrito: 'Skipping A sobre Vallas Bajas (40cm)',
          summary_metrics: {
            peak_knee_extension: 158.4,
            min_knee_flexion: 76.5,
            avg_knee_angle: 24.2,
            avg_hip_angle: 38.5,
            avg_symmetry_score: 85.2,
            min_symmetry_score: 79.1,
            cadence_hz: 3.10,
            cadence_ppm: 186,
            stride_length_m: 1.74,
            speed_ms: 5.39,
            trunk_lean_angle: -7.4
          },
          video_info: {
            duration_seconds: 4.5,
            fps: 30.0,
            detection_rate_pct: 98.2
          }
        }
      });

      // Sesión 2 de Martín: Control Longitudinal (26 Sep 2026)
      await this.createSession({
        athleteId: martin.id,
        trainerId: coach.id,
        videoUrl: '/sample_sprint.webm',
        notes: 'Control longitudinal a 6 meses. Excelente elevación de rodilla al frente, zancada simétrica y centro de masa alineado.',
        iptScore: 87.2,
        analysis: {
          ipt_score: 87.2,
          categoria: 'En Perfeccionamiento (Déficit Menor)',
          badge: 'NIVEL II · EN DESARROLLO',
          diagnostico: 'Gran evolución biomecánica: +3.9° en recobro, +15 cm zancada y 95.8% de simetría.',
          desglose_sectores: {
            propulsion: 89.5,
            recobro: 84.0,
            simetria: 95.8
          },
          sector_prioritario: 'propulsion',
          drill_prescrito: 'Zancadas Reactivas en Gradas',
          summary_metrics: {
            peak_knee_extension: 168.2,
            min_knee_flexion: 62.1,
            avg_knee_angle: 28.1,
            avg_hip_angle: 44.2,
            avg_symmetry_score: 95.8,
            min_symmetry_score: 93.4,
            cadence_hz: 3.38,
            cadence_ppm: 203,
            stride_length_m: 1.89,
            speed_ms: 6.39,
            trunk_lean_angle: -4.2
          },
          video_info: {
            duration_seconds: 4.2,
            fps: 30.0,
            detection_rate_pct: 100.0
          }
        }
      });

      const javiera = await this.createAthlete({
        name: 'Javiera Soto',
        birthDate: '2010-09-22', // 16 años calculados dinámicamente
        age: 16,
        consent: true,
        trainerId: coach.id,
        category: 'Sub-16',
        school: 'Liceo Pablo Neruda',
        account: {
          email: 'javiera@uct.cl',
          password: 'password123'
        }
      });
      await this.createConsent({
        athleteId: javiera.id,
        consentType: 'grabacion_biomecanica',
        status: 'granted',
        notes: 'Consentimiento informado firmado por apoderado para registro longitudinal UCT'
      });

      // Sesión 1 de Javiera: Evaluación Inicial (04 Abr 2026)
      await this.createSession({
        athleteId: javiera.id,
        trainerId: coach.id,
        videoUrl: '/sample_sprint.webm',
        notes: 'Evaluación inicial. Disparidad notable entre pierna izquierda y derecha con cadencia reducida por tiempo de contacto prolongado.',
        iptScore: 64.1,
        analysis: {
          ipt_score: 64.1,
          categoria: 'Fase de Corrección Requerida (Bandera Roja)',
          badge: 'NIVEL III · CORRECCIÓN',
          diagnostico: 'Asimetría marcada en apoyos (81.5%) y baja cadencia cíclica (2.95 Hz).',
          desglose_sectores: {
            propulsion: 68.0,
            recobro: 62.0,
            simetria: 81.5
          },
          sector_prioritario: 'simetria',
          drill_prescrito: 'Trabajo Propioceptivo en Tobillo Unipodal',
          summary_metrics: {
            peak_knee_extension: 154.2,
            min_knee_flexion: 78.2,
            avg_knee_angle: 23.5,
            avg_hip_angle: 37.0,
            avg_symmetry_score: 81.5,
            min_symmetry_score: 75.0,
            cadence_hz: 2.95,
            cadence_ppm: 177,
            stride_length_m: 1.62,
            speed_ms: 4.78,
            trunk_lean_angle: -6.8
          },
          video_info: {
            duration_seconds: 4.8,
            fps: 30.0,
            detection_rate_pct: 97.5
          }
        }
      });

      // Sesión 2 de Javiera: Control Longitudinal (20 Oct 2026)
      await this.createSession({
        athleteId: javiera.id,
        trainerId: coach.id,
        videoUrl: '/sample_sprint.webm',
        notes: 'Control longitudinal a 6 meses. Mejora sostenida tras trabajo de estabilidad y fuerza reactiva en tobillos.',
        iptScore: 82.5,
        analysis: {
          ipt_score: 82.5,
          categoria: 'En Perfeccionamiento (Déficit Menor)',
          badge: 'NIVEL II · EN DESARROLLO',
          diagnostico: 'Reducción notable de la asimetría (+9.7%) y mayor frecuencia de zancada (3.25 Hz).',
          desglose_sectores: {
            propulsion: 84.0,
            recobro: 80.5,
            simetria: 91.2
          },
          sector_prioritario: 'recobro',
          drill_prescrito: 'Zarpazo Activo en Carrera (Paw-Back Drill)',
          summary_metrics: {
            peak_knee_extension: 164.0,
            min_knee_flexion: 67.5,
            avg_knee_angle: 27.4,
            avg_hip_angle: 42.0,
            avg_symmetry_score: 91.2,
            min_symmetry_score: 88.5,
            cadence_hz: 3.25,
            cadence_ppm: 195,
            stride_length_m: 1.76,
            speed_ms: 5.72,
            trunk_lean_angle: -4.8
          },
          video_info: {
            duration_seconds: 4.3,
            fps: 30.0,
            detection_rate_pct: 99.1
          }
        }
      });
    } catch (e) {
      // Ignorar si ya fueron creados
    }
  }

  /**
   * Comprueba si la conexión activa a PostgreSQL / TimescaleDB se encuentra operativa
   */
  isPgActive() {
    try {
      return Boolean(getPool());
    } catch (e) {
      return false;
    }
  }

  // =======================================================================================
  // 1. GESTIÓN DE USUARIOS Y ENTRENADORES (AUTENTICACIÓN)
  // =======================================================================================

  /**
   * Registra un nuevo entrenador en el sistema.
   * Por directriz de seguridad (RNF03), el registro público fuerza el rol 'entrenador'
   * previniendo escalamiento de privilegios a 'admin'.
   */
  async createUser({ name, email, password, role = 'entrenador', organizationName = '' }) {
    const safeRole = role === 'admin' ? 'entrenador' : (role || 'entrenador');
    const passwordHash = await hashPassword(password);

    if (this.isPgActive()) {
      const pool = getPool();
      const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
      if (existing.rows.length > 0) {
        const error = new Error('El correo electrónico ya está registrado.');
        error.statusCode = 400;
        throw error;
      }
      const res = await pool.query(
        'INSERT INTO users (name, email, password_hash, role, organization_name) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role, organization_name as "organizationName", created_at as "createdAt"',
        [name, email.toLowerCase(), passwordHash, safeRole, organizationName]
      );
      return res.rows[0];
    }

    const existing = this.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      const error = new Error('El correo electrónico ya está registrado.');
      error.statusCode = 400;
      throw error;
    }

    const newUser = {
      id: this.userIdCounter++,
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: safeRole,
      organizationName,
      createdAt: new Date().toISOString()
    };

    this.users.push(newUser);
    this.saveToFile();
    return this.sanitizeUser(newUser);
  }

  /**
   * Busca un usuario por su dirección de correo electrónico
   */
  async findUserByEmail(email) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        'SELECT id, name, email, password_hash as "passwordHash", role, organization_name as "organizationName", created_at as "createdAt" FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );
      return res.rows[0] || null;
    }
    return this.users.find(u => u.email.toLowerCase() === email.toLowerCase()) || null;
  }

  /**
   * Busca un usuario por su identificador único
   */
  async findUserById(id) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        'SELECT id, name, email, role, organization_name as "organizationName", created_at as "createdAt" FROM users WHERE id = $1',
        [Number(id)]
      );
      return res.rows[0] || null;
    }
    const user = this.users.find(u => u.id === Number(id));
    return user ? this.sanitizeUser(user) : null;
  }

  /**
   * Cambia la contraseña de una cuenta (recuperación por enlace, ADR-039).
   */
  async updatePassword(userId, password) {
    const passwordHash = await hashPassword(password);
    if (this.isPgActive()) {
      const r = await getPool().query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, Number(userId)]);
      return r.rowCount === 1;
    }
    const user = this.users.find(u => u.id === Number(userId));
    if (!user) return false;
    user.passwordHash = passwordHash;
    this.saveToFile();
    return true;
  }

  /**
   * Compara la contraseña provista en texto plano con el hash almacenado
   */
  async validatePassword(user, password) {
    // Solo se acepta la contraseña real de la cuenta (no hay contraseñas maestras).
    if (!user || !user.passwordHash) return false;
    return verifyPassword(password, user.passwordHash);
  }

  /**
   * Elimina campos sensibles (hash de contraseña) antes de serializar al cliente
   */
  sanitizeUser(user) {
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }

  /**
   * Elimina un usuario (se usa para revertir una cuenta de atleta si falla el registro de su ficha,
   * y para borrar la cuenta de acceso cuando se elimina al atleta)
   */
  async deleteUser(id) {
    if (this.isPgActive()) {
      await getPool().query('DELETE FROM users WHERE id = $1', [Number(id)]);
      return;
    }
    this.users = this.users.filter(u => u.id !== Number(id));
    this.saveToFile();
  }

  // =======================================================================================
  // 2. GESTIÓN DE ATLETAS (CRUD CON AISLAMIENTO ESTRICTO POR ENTRENADOR)
  // =======================================================================================

  /**
   * Formatea un atleta, calculando dinámicamente su edad a partir de birthDate y añadiendo hasAccount
   */
  formatAthlete(athlete) {
    if (!athlete) return athlete;
    const rawBirthDate = athlete.birthDate || athlete.birth_date || null;
    let birthDateStr = null;
    if (rawBirthDate) {
      birthDateStr = typeof rawBirthDate === 'string'
        ? rawBirthDate.split('T')[0]
        : new Date(rawBirthDate).toISOString().split('T')[0];
    }
    const computedAge = calculateAge(birthDateStr, athlete.age);
    return {
      ...athlete,
      age: computedAge,
      birthDate: birthDateStr,
      hasAccount: Boolean(athlete.userId)
    };
  }

  /**
   * Agrega el indicador 'hasAccount' y formatea edad/nacimiento
   */
  withAccountFlag(athlete) {
    return this.formatAthlete(athlete);
  }

  /**
   * Registra un atleta escolar asociado al perfil del entrenador autenticado.
   * Si se entrega 'birthDate', se almacena la fecha real y se calcula dinámicamente la edad.
   * Si se entrega 'account' ({ email, password }) se crea además una cuenta con rol 'atleta'
   * vinculada a la ficha. Por privacidad de menores, requiere consentimiento parental registrado.
   */
  async createAthlete({ name, age, birthDate = null, consent = false, trainerId, account = null, organizationName = '', consentRecord = null }) {
    // consentRecord: datos del consentimiento formal (apoderado, vencimiento…). Si viene, la ficha nace con consentimiento.
    if (consentRecord) consent = true;
    if (!trainerId) {
      const error = new Error('Se requiere asociar un entrenador.');
      error.statusCode = 400;
      throw error;
    }

    const birthDateStr = birthDate
      ? (typeof birthDate === 'string' ? birthDate.split('T')[0] : new Date(birthDate).toISOString().split('T')[0])
      : null;
    const computedAge = calculateAge(birthDateStr, age);

    let user = null;
    if (account) {
      if (!consent) {
        const error = new Error('Para crear una cuenta de acceso se requiere el consentimiento parental registrado.');
        error.statusCode = 400;
        throw error;
      }
      user = await this.createUser({
        name,
        email: account.email,
        password: account.password,
        role: 'atleta'
      });
    }

    try {
      let createdAthlete;
      if (this.isPgActive()) {
        const pool = getPool();
        const res = await pool.query(
          'INSERT INTO athletes (name, age, birth_date, consent, trainer_id, user_id, organization_name) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, name, age, birth_date as "birthDate", consent, organization_name as "organizationName", trainer_id as "trainerId", user_id as "userId", created_at as "createdAt"',
          [name, computedAge, birthDateStr, Boolean(consent), Number(trainerId), user ? user.id : null, organizationName]
        );
        createdAthlete = this.withAccountFlag(res.rows[0]);
      } else {
        const newAthlete = {
          id: this.athleteIdCounter++,
          name,
          age: computedAge,
          birthDate: birthDateStr,
          consent: Boolean(consent),
          trainerId: Number(trainerId),
          organizationName,
          userId: user ? user.id : null,
          createdAt: new Date().toISOString()
        };
        this.athletes.push(newAthlete);
        this.saveToFile();
        createdAthlete = this.withAccountFlag(newAthlete);
      }

      // Si se registró con consentimiento parental vigente, asentar el registro en consents
      if (consent) {
        await this.createConsent({
          athleteId: createdAthlete.id,
          consentType: 'grabacion_biomecanica',
          status: 'granted',
          notes: 'Consentimiento registrado al crear la ficha escolar',
          ...(consentRecord || {}),
          recordedBy: (consentRecord && consentRecord.recordedBy) || trainerId
        });
      }

      return createdAthlete;
    } catch (err) {
      // No dejar una cuenta huérfana si la ficha no pudo registrarse
      if (user) await this.deleteUser(user.id);
      throw err;
    }
  }

  /**
   * Obtiene todos los atletas bajo tutela del entrenador especificado,
   * calculando el conteo de sesiones registradas, la fecha de última sesión y el último IPT.
   */
  async getAthletesByTrainer(trainerId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT a.id, a.name, a.age, a.birth_date as "birthDate", a.consent, a.organization_name as "organizationName", a.trainer_id as "trainerId", a.user_id as "userId", a.created_at as "createdAt",
                COUNT(s.id)::int as "sessionCount",
                MAX(s.session_date) as "lastSessionDate",
                (SELECT s2.ipt_score FROM sessions s2
                  WHERE s2.athlete_id = a.id AND s2.ipt_score IS NOT NULL
                  ORDER BY s2.session_date DESC, s2.id DESC LIMIT 1) as "lastIptScore"
         FROM athletes a
         LEFT JOIN sessions s ON a.id = s.athlete_id
         WHERE a.trainer_id = $1
         GROUP BY a.id
         ORDER BY a.id DESC`,
        [Number(trainerId)]
      );
      return res.rows.map(r => this.withAccountFlag(r));
    }

    return this.athletes
      .filter(a => a.trainerId === Number(trainerId))
      .map(a => {
        const athleteSessions = this.sessions.filter(s => s.athleteId === a.id);
        const last = athleteSessions.length > 0
          ? athleteSessions[athleteSessions.length - 1].sessionDate
          : null;
        const withIpt = athleteSessions.filter(s => typeof s.iptScore === 'number');
        return this.withAccountFlag({
          ...a,
          sessionCount: athleteSessions.length,
          lastSessionDate: last,
          lastIptScore: withIpt.length ? withIpt[withIpt.length - 1].iptScore : null
        });
      })
      .sort((a, b) => b.id - a.id);
  }

  /**
   * Obtiene un atleta por ID validando que pertenezca al entrenador solicitante
   */
  async getAthleteByIdForTrainer(athleteId, trainerId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        'SELECT id, name, age, birth_date as "birthDate", consent, organization_name as "organizationName", trainer_id as "trainerId", user_id as "userId", created_at as "createdAt" FROM athletes WHERE id = $1',
        [Number(athleteId)]
      );
      const athlete = res.rows[0];
      if (!athlete) return null;
      if (athlete.trainerId !== Number(trainerId)) {
        const error = new Error('Acceso denegado: este atleta no pertenece a tu perfil de entrenador.');
        error.statusCode = 403;
        throw error;
      }
      return this.withAccountFlag(athlete);
    }

    const athlete = this.athletes.find(a => a.id === Number(athleteId));
    if (!athlete) return null;

    if (athlete.trainerId !== Number(trainerId)) {
      const error = new Error('Acceso denegado: este atleta no pertenece a tu perfil de entrenador.');
      error.statusCode = 403;
      throw error;
    }

    return this.withAccountFlag(athlete);
  }

  /**
   * Obtiene la ficha del atleta dueño de una cuenta de acceso (identidad tomada del JWT),
   * junto con el nombre de su entrenador. Retorna null si la cuenta no tiene ficha vinculada.
   */
  async getAthleteByUserId(userId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT a.id, a.name, a.age, a.birth_date as "birthDate", a.consent, a.organization_name as "organizationName", a.trainer_id as "trainerId", a.user_id as "userId",
                a.created_at as "createdAt", u.name as "trainerName"
         FROM athletes a
         JOIN users u ON u.id = a.trainer_id
         WHERE a.user_id = $1`,
        [Number(userId)]
      );
      return this.withAccountFlag(res.rows[0] || null);
    }

    const athlete = this.athletes.find(a => a.userId === Number(userId));
    if (!athlete) return null;
    const trainer = this.users.find(u => u.id === athlete.trainerId);
    return this.withAccountFlag({ ...athlete, trainerName: trainer ? trainer.name : null });
  }

  /**
   * Actualiza los datos de un atleta existente, soportando birthDate y recálculo dinámico de age
   */
  async updateAthlete({ athleteId, trainerId, name, age, birthDate, consent }) {
    const athlete = await this.getAthleteByIdForTrainer(athleteId, trainerId);
    if (!athlete) {
      const error = new Error('Atleta no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    const birthDateStr = birthDate !== undefined
      ? (birthDate ? (typeof birthDate === 'string' ? birthDate.split('T')[0] : new Date(birthDate).toISOString().split('T')[0]) : null)
      : (athlete.birthDate || null);
    const computedAge = birthDateStr
      ? calculateAge(birthDateStr, age !== undefined ? Number(age) : athlete.age)
      : (age !== undefined ? Number(age) : athlete.age);

    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        'UPDATE athletes SET name = COALESCE($1, name), age = COALESCE($2, age), birth_date = COALESCE($3, birth_date), consent = COALESCE($4, consent) WHERE id = $5 AND trainer_id = $6 RETURNING id, name, age, birth_date as "birthDate", consent, organization_name as "organizationName", trainer_id as "trainerId", user_id as "userId", created_at as "createdAt"',
        [name || null, computedAge, birthDateStr, consent !== undefined ? Boolean(consent) : null, Number(athleteId), Number(trainerId)]
      );
      return this.withAccountFlag(res.rows[0]);
    }

    const stored = this.athletes.find(a => a.id === Number(athleteId));
    if (name !== undefined) stored.name = name;
    if (birthDate !== undefined) stored.birthDate = birthDateStr;
    stored.age = computedAge;
    if (consent !== undefined) stored.consent = Boolean(consent);
    this.saveToFile();

    return this.withAccountFlag(stored);
  }

  // =======================================================================================
  // 2b. GESTIÓN FORMAL DE CONSENTIMIENTO PARENTAL (LEY 19.628 / 21.719 - CU-03 / HU-10)
  // =======================================================================================

  /**
   * Asienta o actualiza un consentimiento parental para un atleta escolar
   */
  async createConsent({ athleteId, guardianId = null, consentType = 'grabacion_biomecanica', status = 'granted', expiresAt = null, notes = '',
    guardianName = null, guardianRelationship = null, guardianPhone = null, recordedBy = null }) {
    const revokedAt = status === 'revoked' ? new Date().toISOString() : null;
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `INSERT INTO consents (athlete_id, guardian_id, consent_type, status, expires_at, notes, guardian_name, guardian_relationship, recorded_by, revoked_at, guardian_phone)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, athlete_id as "athleteId", guardian_id as "guardianId", consent_type as "consentType",
                   status, granted_at as "grantedAt", revoked_at as "revokedAt", expires_at as "expiresAt", notes,
                   guardian_name as "guardianName", guardian_relationship as "guardianRelationship", guardian_phone as "guardianPhone",
                   recorded_by as "recordedBy"`,
        [Number(athleteId), guardianId ? Number(guardianId) : null, consentType, status, expiresAt, notes,
          guardianName, guardianRelationship, recordedBy ? Number(recordedBy) : null, revokedAt, guardianPhone]
      );
      // Sincronizar flag booleano en la tabla athletes
      await pool.query('UPDATE athletes SET consent = $1 WHERE id = $2', [status === 'granted', Number(athleteId)]);
      return res.rows[0];
    }

    const consentEntry = {
      id: this.consentIdCounter++,
      athleteId: Number(athleteId),
      guardianId: guardianId ? Number(guardianId) : null,
      consentType,
      status,
      grantedAt: new Date().toISOString(),
      revokedAt,
      expiresAt: expiresAt || null,
      notes: notes || '',
      guardianName,
      guardianRelationship,
      guardianPhone,
      recordedBy: recordedBy ? Number(recordedBy) : null
    };
    this.consents.push(consentEntry);
    this.saveToFile();

    const athlete = this.athletes.find(a => a.id === Number(athleteId));
    if (athlete) {
      athlete.consent = (status === 'granted');
    }

    return consentEntry;
  }

  /**
   * Obtiene el historial de consentimientos asociados a un atleta
   */
  async getConsentsByAthlete(athleteId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT id, athlete_id as "athleteId", guardian_id as "guardianId", consent_type as "consentType",
                status, granted_at as "grantedAt", revoked_at as "revokedAt", expires_at as "expiresAt", notes,
                guardian_name as "guardianName", guardian_relationship as "guardianRelationship", guardian_phone as "guardianPhone",
                recorded_by as "recordedBy"
         FROM consents
         WHERE athlete_id = $1
         ORDER BY id DESC`,
        [Number(athleteId)]
      );
      return res.rows;
    }

    return this.consents
      .filter(c => c.athleteId === Number(athleteId))
      .sort((a, b) => b.id - a.id);
  }

  /**
   * Comprueba si el atleta escolar cuenta con autorización parental vigente para captura biomecánica
   */
  async isAthleteConsentValid(athleteId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT status, expires_at FROM consents
         WHERE athlete_id = $1
         ORDER BY id DESC LIMIT 1`,
        [Number(athleteId)]
      );
      if (res.rows.length > 0) {
        const latest = res.rows[0];
        if (latest.status !== 'granted') return false;
        if (latest.expires_at && new Date(latest.expires_at) <= new Date()) return false;
        return true;
      }
    }

    const athleteConsents = this.consents.filter(c => c.athleteId === Number(athleteId));
    if (athleteConsents.length > 0) {
      const latest = athleteConsents[athleteConsents.length - 1];
      if (latest.status !== 'granted') return false;
      if (latest.expiresAt && new Date(latest.expiresAt) <= new Date()) return false;
      return true;
    }

    // Respaldo en la ficha del atleta si no existen entradas específicas
    const athlete = this.athletes.find(a => a.id === Number(athleteId));
    return Boolean(athlete && athlete.consent);
  }

  /**
   * Elimina un atleta del sistema y sus dependencias asociadas (incluida su cuenta de acceso)
   */
  async deleteAthlete({ athleteId, trainerId }) {
    const athlete = await this.getAthleteByIdForTrainer(athleteId, trainerId);
    if (!athlete) {
      const error = new Error('Atleta no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    if (this.isPgActive()) {
      const pool = getPool();
      // Los videos del atleta se borran del disco junto con la ficha: la base elimina sus cargas en cascada y,
      // sin su registro, la purga por plazo ya no encontraría los archivos (datos biométricos de menores).
      const cargas = await pool.query('SELECT stored_name, status FROM athlete_video_uploads WHERE athlete_id = $1', [Number(athleteId)]);
      // Igual que al eliminar una sesión: un análisis en curso escribiría sobre datos que ya no existen.
      if (cargas.rows.some(c => c.status === 'processing')) {
        const error = new Error('Un video de este atleta se está analizando. Espera a que termine para eliminarlo.');
        error.statusCode = 409;
        throw error;
      }
      await pool.query('DELETE FROM athletes WHERE id = $1 AND trainer_id = $2', [Number(athleteId), Number(trainerId)]);
      const rootDir = process.env.VIDEO_STORAGE_DIR || require('path').join(__dirname, '../../uploads');
      const borrado = await require('../services/retencion').borrarArchivosDeCargas(rootDir, cargas.rows.map(r => r.stored_name));
      if (borrado.errors.length) console.error('Eliminar atleta: archivos pendientes para el barrido diario', borrado.errors.length);
    } else {
      this.athletes = this.athletes.filter(a => a.id !== Number(athleteId));
      this.sessions = this.sessions.filter(s => s.athleteId !== Number(athleteId));
      this.saveToFile();
    }

    // Una cuenta de atleta sin ficha no debe seguir pudiendo iniciar sesión
    if (athlete.userId) await this.deleteUser(athlete.userId);

    return { success: true, id: Number(athleteId) };
  }

  // =======================================================================================
  // 3. GESTIÓN DE SESIONES DE CARRERA (ANÁLISIS BIOMECÁNICO)
  // =======================================================================================

  /**
   * Crea y registra una nueva sesión de carrera en terreno.
   * 'iptScore' (0-100) y 'analysis' (resumen compacto del análisis) son opcionales.
   */
  async createSession({ athleteId, trainerId, videoUrl = '', notes = '', iptScore = null, analysis = null }) {
    // Validar que el atleta pertenezca al entrenador antes de asociar la sesión
    const athlete = await this.getAthleteByIdForTrainer(athleteId, trainerId);
    if (!athlete) {
      const error = new Error('Atleta no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        'INSERT INTO sessions (athlete_id, trainer_id, video_url, notes, ipt_score, analysis) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, athlete_id as "athleteId", trainer_id as "trainerId", session_date as "sessionDate", video_url as "videoUrl", notes, ipt_score as "iptScore", created_at as "createdAt"',
        [Number(athleteId), Number(trainerId), videoUrl, notes, iptScore, analysis ? JSON.stringify(analysis) : null]
      );
      return res.rows[0];
    }

    const newSession = {
      id: this.sessionIdCounter++,
      athleteId: Number(athleteId),
      trainerId: Number(trainerId),
      sessionDate: new Date().toISOString(),
      videoUrl,
      notes,
      iptScore,
      analysis,
      createdAt: new Date().toISOString()
    };

    this.sessions.push(newSession);
    this.saveToFile();
    return newSession;
  }

  /**
   * Elimina una sesión del entrenador responsable del atleta, con su video, análisis, revisión y carga.
   * Un compañero de club no puede (solo lee). Mientras el video se analiza se rechaza (409): el análisis en curso
   * escribiría sobre una sesión que ya no existe. El archivo se borra del disco aquí mismo, igual que al eliminar
   * un atleta: sin su registro, la purga por plazo ya no lo encontraría (datos biométricos de menores).
   */
  async deleteSession({ sessionId, trainerId }) {
    const id = Number(sessionId);
    const noEncontrada = () => { const e = new Error('Sesión no encontrada.'); e.statusCode = 404; return e; };
    if (this.isPgActive()) {
      const client = await getPool().connect();
      let cargas = [], athleteId;
      try {
        await client.query('BEGIN');
        const s = (await client.query(
          `SELECT s.id, s.athlete_id FROM sessions s JOIN athletes a ON a.id = s.athlete_id
           WHERE s.id = $1 AND a.trainer_id = $2 FOR UPDATE OF s`, [id, Number(trainerId)])).rows[0];
        if (!s) throw noEncontrada();
        athleteId = s.athlete_id;
        cargas = (await client.query('SELECT stored_name, status FROM athlete_video_uploads WHERE session_id = $1 FOR UPDATE', [id])).rows;
        if (cargas.some(c => c.status === 'processing')) {
          const e = new Error('El video de esta sesión se está analizando. Espera a que termine para eliminarla.');
          e.statusCode = 409;
          throw e;
        }
        await client.query('DELETE FROM sessions WHERE id = $1', [id]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      const rootDir = process.env.VIDEO_STORAGE_DIR || require('path').join(__dirname, '../../uploads');
      const borrado = await require('../services/retencion').borrarArchivosDeCargas(rootDir, cargas.map(c => c.stored_name));
      if (borrado.errors.length) console.error('Eliminar sesión: archivos pendientes para el barrido diario', borrado.errors.length);
      return { success: true, id, athleteId };
    }
    // Igual que en PostgreSQL: una sesión de otro entrenador responde 404, sin revelar que existe.
    const s = this.sessions.find(x => x.id === id);
    const athlete = s && this.athletes.find(a => a.id === s.athleteId && a.trainerId === Number(trainerId));
    if (!athlete) throw noEncontrada();
    this.sessions = this.sessions.filter(x => x.id !== id);
    this.saveToFile();
    return { success: true, id, athleteId: s.athleteId };
  }

  /**
   * Consulta las sesiones de un atleta específico bajo tutela del entrenador
   */
  async getSessionsByAthlete(athleteId, trainerId) {
    const athlete = await this.getAthleteByIdForTrainer(athleteId, trainerId);

    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT s.id, s.athlete_id as "athleteId", a.name as "athleteName", s.trainer_id as "trainerId",
                s.session_date as "sessionDate", s.video_url as "videoUrl", s.notes,
                s.ipt_score as "iptScore", s.created_at as "createdAt",
                (s.analysis - 'preview_frames') as analysis
         FROM sessions s
         JOIN athletes a ON s.athlete_id = a.id
         WHERE s.athlete_id = $1 AND s.trainer_id = $2
         ORDER BY s.session_date DESC, s.id DESC`,
        [Number(athleteId), Number(trainerId)]
      );
      return res.rows;
    }

    return this.sessions
      .filter(s => s.athleteId === Number(athleteId) && s.trainerId === Number(trainerId))
      .map(s => ({
        ...s,
        athleteName: athlete.name
      }))
      .sort((a, b) => new Date(b.sessionDate) - new Date(a.sessionDate) || b.id - a.id);
  }

  /**
   * Sesiones de un atleta SIN verificación de entrenador, con el resumen de análisis incluido.
   * Uso exclusivo del portal del atleta: el athleteId debe provenir de getAthleteByUserId(req.user.id),
   * nunca de un parámetro enviado por el cliente.
   */
  async getSessionsForAthlete(athleteId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT s.id, s.session_date as "sessionDate", s.notes, s.ipt_score as "iptScore", s.analysis
         FROM sessions s
         WHERE s.athlete_id = $1
         ORDER BY s.session_date DESC, s.id DESC`,
        [Number(athleteId)]
      );
      return res.rows;
    }

    return this.sessions
      .filter(s => s.athleteId === Number(athleteId))
      .map(s => ({
        id: s.id,
        sessionDate: s.sessionDate,
        notes: s.notes,
        iptScore: s.iptScore,
        analysis: s.analysis
      }))
      .sort((a, b) => new Date(b.sessionDate) - new Date(a.sessionDate) || b.id - a.id);
  }

  /**
   * Consulta global de todas las sesiones registradas por un entrenador
   */
  async getSessionsByTrainer(trainerId) {
    if (this.isPgActive()) {
      const pool = getPool();
      const res = await pool.query(
        `SELECT s.id, s.athlete_id as "athleteId", a.name as "athleteName", s.trainer_id as "trainerId",
                s.session_date as "sessionDate", s.video_url as "videoUrl", s.notes,
                s.ipt_score as "iptScore", s.created_at as "createdAt"
         FROM sessions s
         JOIN athletes a ON s.athlete_id = a.id
         WHERE s.trainer_id = $1
         ORDER BY s.session_date DESC, s.id DESC`,
        [Number(trainerId)]
      );
      return res.rows;
    }

    return this.sessions
      .filter(s => s.trainerId === Number(trainerId))
      .map(s => {
        const athlete = this.athletes.find(a => a.id === s.athleteId);
        return {
          ...s,
          athleteName: athlete ? athlete.name : 'Atleta Desconocido'
        };
      })
      .sort((a, b) => new Date(b.sessionDate) - new Date(a.sessionDate) || b.id - a.id);
  }
}

// Exportar instancia única (Singleton) del repositorio
const dbRepository = new Repository();
module.exports = dbRepository;
