const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

function parseCorsOrigins(valor) {
  if (Array.isArray(valor)) {
    return valor.map((o) => String(o).trim()).filter(Boolean);
  }
  if (typeof valor === 'string' && valor.trim()) {
    return valor
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }
  return [];
}

function parseTrustProxy(valor) {
  if (valor === undefined || valor === null || valor === '') {
    return false;
  }
  if (typeof valor === 'boolean' || typeof valor === 'number') {
    return valor;
  }
  const limpio = String(valor).trim();
  const lower = limpio.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^\d+$/.test(limpio)) return Number(limpio);
  return limpio;
}

function obtenerConfig(overrides = {}) {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const rawJwtSecret = Object.prototype.hasOwnProperty.call(overrides, 'jwtSecret')
    ? overrides.jwtSecret
    : process.env.JWT_SECRET;

  if (nodeEnv === 'production') {
    if (typeof rawJwtSecret !== 'string' || rawJwtSecret.trim().length < 16) {
      throw new Error(
        'Configuración insegura: JWT_SECRET es obligatorio y debe tener al menos 16 caracteres en producción'
      );
    }
  }

  return {
    port: Number(overrides.port ?? process.env.PORT ?? 5000),
    nodeEnv,
    dbPath: overrides.dbPath ?? process.env.DB_PATH ?? './data/travelz.sqlite',
    jwtSecret: rawJwtSecret || 'travelz_dev_secret_key',
    jwtExpiresIn: overrides.jwtExpiresIn ?? process.env.JWT_EXPIRES_IN ?? '30d',
    appBaseUrl: overrides.appBaseUrl ?? process.env.APP_BASE_URL ?? 'http://localhost:5000',
    corsOrigins: parseCorsOrigins(
      Object.prototype.hasOwnProperty.call(overrides, 'corsOrigins')
        ? overrides.corsOrigins
        : process.env.CORS_ORIGINS
    ),
    trustProxy: parseTrustProxy(
      Object.prototype.hasOwnProperty.call(overrides, 'trustProxy')
        ? overrides.trustProxy
        : process.env.TRUST_PROXY
    ),
    rateLimitVentanaMs: Number(
      overrides.rateLimitVentanaMs ?? process.env.RATE_LIMIT_VENTANA_MS ?? 15 * 60 * 1000
    ),
    rateLimitMax: Number(
      overrides.rateLimitMax ?? process.env.RATE_LIMIT_MAX ?? (nodeEnv === 'test' ? 500 : 40)
    ),
  };
}

module.exports = { obtenerConfig };
