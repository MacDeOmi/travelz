const { crearConsultaDeViaje } = require('./domain/ports/ConsultaDeViaje');
const { crearAdministracionDeViaje } = require('./domain/ports/AdministracionDeViaje');
const { crearConsultaDeOpciones } = require('./domain/ports/ConsultaDeOpciones');

const AutenticacionService = require('./application/cuentas/AutenticacionService');
const GestionDeViajesService = require('./application/viajes/GestionDeViajesService');
const IntegrantesInvitacionesService = require('./application/viajes/IntegrantesInvitacionesService');
const CatalogoDeOpcionesService = require('./application/opciones/CatalogoDeOpcionesService');
const PreferenciasDelViajeroService = require('./application/presupuesto/PreferenciasDelViajeroService');
const ResumenDePresupuestoService = require('./application/presupuesto/ResumenDePresupuestoService');

const SqliteRepositorioDeUsuarios = require('./infrastructure/persistence/sqlite/SqliteRepositorioDeUsuarios');
const SqliteRepositorioDeViajes = require('./infrastructure/persistence/sqlite/SqliteRepositorioDeViajes');
const SqliteRepositorioDeInvitaciones = require('./infrastructure/persistence/sqlite/SqliteRepositorioDeInvitaciones');
const SqliteRepositorioDeOpciones = require('./infrastructure/persistence/sqlite/SqliteRepositorioDeOpciones');
const SqliteRepositorioDePreferencias = require('./infrastructure/persistence/sqlite/SqliteRepositorioDePreferencias');
const BcryptCifradorDeContrasenas = require('./infrastructure/security/BcryptCifradorDeContrasenas');
const JwtProveedorDeTokens = require('./infrastructure/security/JwtProveedorDeTokens');
const ConsolaEnviadorDeInvitaciones = require('./infrastructure/mail/ConsolaEnviadorDeInvitaciones');

const crearAuthMiddleware = require('./presentation/middleware/authMiddleware');
const crearCuentasController = require('./presentation/controllers/cuentasController');
const crearViajesController = require('./presentation/controllers/viajesController');
const crearInvitacionesController = require('./presentation/controllers/invitacionesController');
const crearOpcionesController = require('./presentation/controllers/opcionesController');
const crearPresupuestoController = require('./presentation/controllers/presupuestoController');

/**
 * Contenedor de composición e inyección de dependencias (DIP).
 * Conecta las interfaces del Dominio con sus implementaciones de Infraestructura y Aplicación.
 */
function createContainer({ db, env, silenciosoCorreo = env.nodeEnv === 'test' }) {
  const ejecutarEnTransaccion =
    typeof db?.ejecutarEnTransaccion === 'function'
      ? db.ejecutarEnTransaccion
      : (fn) => fn();

  const repositorios = {
    usuarios: new SqliteRepositorioDeUsuarios(db),
    viajes: new SqliteRepositorioDeViajes(db),
    invitaciones: new SqliteRepositorioDeInvitaciones(db),
    opciones: new SqliteRepositorioDeOpciones(db),
    preferencias: new SqliteRepositorioDePreferencias(db),
  };

  const adapters = {
    cifradorDeContrasenas: new BcryptCifradorDeContrasenas(env.nodeEnv === 'test' ? 4 : 10),
    proveedorDeTokens: new JwtProveedorDeTokens({
      secret: env.jwtSecret,
      expiresIn: env.jwtExpiresIn,
    }),
    enviadorDeInvitaciones: new ConsolaEnviadorDeInvitaciones({ silencioso: silenciosoCorreo }),
  };

  const gestionDeViajesService = new GestionDeViajesService({
    repositorioDeViajes: repositorios.viajes,
  });

  // Segregación de interfaces (ISP): solo lectura vs administración de integrantes
  const consultaDeViaje = crearConsultaDeViaje(gestionDeViajesService);
  const administracionDeViaje = crearAdministracionDeViaje(gestionDeViajesService);

  const integrantesInvitacionesService = new IntegrantesInvitacionesService({
    consultaDeViaje,
    administracionDeViaje,
    repositorioDeInvitaciones: repositorios.invitaciones,
    repositorioDeUsuarios: repositorios.usuarios,
    enviadorDeInvitaciones: adapters.enviadorDeInvitaciones,
    appBaseUrl: env.appBaseUrl,
    ejecutarEnTransaccion,
  });

  const autenticacionService = new AutenticacionService({
    repositorioDeUsuarios: repositorios.usuarios,
    cifradorDeContrasenas: adapters.cifradorDeContrasenas,
    proveedorDeTokens: adapters.proveedorDeTokens,
    integrantesInvitacionesService,
    ejecutarEnTransaccion,
  });

  const catalogoDeOpcionesService = new CatalogoDeOpcionesService({
    consultaDeViaje,
    repositorioDeOpciones: repositorios.opciones,
  });

  const consultaDeOpciones = crearConsultaDeOpciones(catalogoDeOpcionesService);

  const preferenciasDelViajeroService = new PreferenciasDelViajeroService({
    consultaDeViaje,
    repositorioDePreferencias: repositorios.preferencias,
  });

  const resumenDePresupuestoService = new ResumenDePresupuestoService({
    consultaDeViaje,
    consultaDeOpciones,
    preferenciasDelViajeroService,
  });

  const protect = crearAuthMiddleware({
    proveedorDeTokens: adapters.proveedorDeTokens,
    repositorioDeUsuarios: repositorios.usuarios,
  });

  const controllers = {
    cuentasController: crearCuentasController(autenticacionService),
    viajesController: crearViajesController(gestionDeViajesService),
    invitacionesController: crearInvitacionesController(integrantesInvitacionesService),
    opcionesController: crearOpcionesController(catalogoDeOpcionesService),
    presupuestoController: crearPresupuestoController({
      preferenciasDelViajeroService,
      resumenDePresupuestoService,
    }),
  };

  return {
    db,
    env,
    repositorios,
    adapters,
    services: {
      autenticacionService,
      gestionDeViajesService,
      integrantesInvitacionesService,
      catalogoDeOpcionesService,
      preferenciasDelViajeroService,
      resumenDePresupuestoService,
    },
    protect,
    controllers,
  };
}

module.exports = { createContainer };
