const express = require('express');
const cors = require('cors');
const { obtenerConfig } = require('./config/env');
const { conectarDB } = require('./config/db');
const { createContainer } = require('./container');
const { ForbiddenError, NotFoundError } = require('./domain/errors/DomainError');

const securityHeadersMiddleware = require('./presentation/middleware/securityHeadersMiddleware');
const crearRateLimiter = require('./presentation/middleware/rateLimitMiddleware');
const crearErrorMiddleware = require('./presentation/middleware/errorMiddleware');
const crearCuentasRoutes = require('./presentation/routes/cuentasRoutes');
const crearViajesRoutes = require('./presentation/routes/viajesRoutes');
const crearInvitacionesRoutes = require('./presentation/routes/invitacionesRoutes');
const crearOpcionesRoutes = require('./presentation/routes/opcionesRoutes');
const {
  crearPreferenciasRoutes,
  crearPresupuestoRoutes,
} = require('./presentation/routes/presupuestoRoutes');

function construirCorsOptions(env) {
  if (env.corsOrigins.length > 0) {
    return {
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ForbiddenError('Origen CORS no permitido'));
      },
    };
  }
  if (env.nodeEnv === 'production') {
    return { origin: false };
  }
  return {};
}

function createApp(options = {}) {
  const envInput =
    options.env && typeof options.env === 'object'
      ? { ...options.env, ...options }
      : options;
  const env = obtenerConfig(envInput);
  const db = options.db || conectarDB(env.dbPath);
  const container = createContainer({
    db,
    env,
    silenciosoCorreo: options.silenciosoCorreo,
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.locals.container = container;
  app.locals.cerrar = () => {
    if (db && db.open) {
      db.close();
    }
  };

  app.use(securityHeadersMiddleware);
  app.use(cors(construirCorsOptions(env)));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  const crearLimiter = (mensaje) =>
    crearRateLimiter({
      ventanaMs: env.rateLimitVentanaMs,
      maxPeticiones: env.rateLimitMax,
      mensaje,
    });

  const loginLimiter = crearLimiter('Demasiados intentos de inicio de sesión; intenta más tarde');
  const registroLimiter = crearLimiter('Demasiados intentos de registro; intenta más tarde');
  const invitacionesLimiter = crearLimiter('Demasiadas peticiones de invitación; intenta más tarde');

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      servicio: 'travelz-backend',
      estado: 'activo',
      version: '1.0.0-mvp',
      timestamp: new Date().toISOString(),
    });
  });

  const { protect, controllers } = container;

  app.use('/api/cuentas/login', loginLimiter);
  app.use('/api/cuentas/registro', registroLimiter);
  app.use(
    '/api/cuentas',
    crearCuentasRoutes({
      cuentasController: controllers.cuentasController,
      protect,
    })
  );

  app.use(
    '/api/viajes',
    crearViajesRoutes({
      viajesController: controllers.viajesController,
      invitacionesController: controllers.invitacionesController,
      protect,
    })
  );

  app.use('/api/invitaciones', invitacionesLimiter);
  app.use(
    '/api/invitaciones',
    crearInvitacionesRoutes({
      invitacionesController: controllers.invitacionesController,
      protect,
    })
  );

  app.use(
    '/api/viajes/:viajeId/opciones',
    crearOpcionesRoutes({
      opcionesController: controllers.opcionesController,
      protect,
    })
  );

  app.use(
    '/api/viajes/:viajeId/preferencias',
    crearPreferenciasRoutes({
      presupuestoController: controllers.presupuestoController,
      protect,
    })
  );

  app.use(
    '/api/viajes/:viajeId/presupuesto',
    crearPresupuestoRoutes({
      presupuestoController: controllers.presupuestoController,
      protect,
    })
  );

  app.use((req, _res, next) => {
    next(new NotFoundError(`Endpoint no encontrado: ${req.method} ${req.originalUrl}`));
  });

  app.use(crearErrorMiddleware({ nodeEnv: env.nodeEnv }));

  return app;
}

module.exports = { createApp };
