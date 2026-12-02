const { randomBytes, randomUUID } = require('node:crypto');
const { ConflictError, NotFoundError, ValidationError } = require('../../domain/errors/DomainError');
const ValidacionComun = require('../../domain/shared/ValidacionComun');
const { ROLES_VIAJE } = require('../../domain/viajes/Integrante');
const { Invitacion, ESTADOS_INVITACION } = require('../../domain/viajes/Invitacion');
const ControlDeAcceso = require('../../domain/viajes/ControlDeAcceso');

/**
 * Casos de uso de invitaciones por enlace/código y gestión de integrantes (TRIP-8, TRIP-9).
 */
class IntegrantesInvitacionesService {
  constructor({
    consultaDeViaje,
    administracionDeViaje,
    repositorioDeInvitaciones,
    repositorioDeUsuarios,
    enviadorDeInvitaciones,
    appBaseUrl = 'http://localhost:5000',
    ejecutarEnTransaccion = (fn) => fn(),
  }) {
    this.consultaDeViaje = consultaDeViaje;
    this.administracionDeViaje = administracionDeViaje;
    this.repositorioDeInvitaciones = repositorioDeInvitaciones;
    this.repositorioDeUsuarios = repositorioDeUsuarios;
    this.enviadorDeInvitaciones = enviadorDeInvitaciones;
    this.appBaseUrl = appBaseUrl.replace(/\/+$/, '');
    this.ejecutarEnTransaccion = ejecutarEnTransaccion;
  }

  async crearInvitacion(viajeId, solicitanteId, { emailInvitado = null, diasVigencia = 7 } = {}) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, solicitanteId);
    ControlDeAcceso.verificarPropietario(viaje, solicitanteId);

    const dias = ValidacionComun.validarEnteroPositivo(diasVigencia, 'diasVigencia');
    if (dias > 90) {
      throw new ValidationError('La vigencia máxima de una invitación es de 90 días');
    }

    let emailNormalizado = null;
    if (emailInvitado !== undefined && emailInvitado !== null && String(emailInvitado).trim() !== '') {
      emailNormalizado = ValidacionComun.validarEmail(emailInvitado);
      const yaMiembro = viaje.integrantes.some(
        (integrante) => integrante.email && integrante.email.toLowerCase() === emailNormalizado
      );
      if (yaMiembro) {
        throw new ConflictError('El usuario con ese correo ya pertenece a este viaje');
      }

      const invitacionesExistentes = await this.repositorioDeInvitaciones.listarPorViaje(viajeId);
      const yaInvitadoPendiente = invitacionesExistentes.some(
        (inv) =>
          inv.estado === ESTADOS_INVITACION.PENDIENTE && inv.emailInvitado === emailNormalizado
      );
      if (yaInvitadoPendiente) {
        throw new ConflictError('Ya existe una invitación pendiente activa para ese correo en este viaje');
      }
    }

    const token = randomBytes(12).toString('hex');
    const expiraEn = new Date(Date.now() + dias * 86400000).toISOString();

    const invitacion = new Invitacion({
      id: randomUUID(),
      viajeId,
      token,
      emailInvitado: emailNormalizado,
      estado: ESTADOS_INVITACION.PENDIENTE,
      creadoPor: solicitanteId,
      expiraEn,
    });

    await this.repositorioDeInvitaciones.crear(invitacion);
    const enlace = `${this.appBaseUrl}/api/invitaciones/${token}`;

    if (emailNormalizado) {
      const remitente = viaje.obtenerIntegrante(solicitanteId);
      await this.enviadorDeInvitaciones.enviarInvitacion({
        emailDestino: emailNormalizado,
        nombreViaje: viaje.nombre,
        destino: viaje.destino,
        invitadoPor: remitente?.nombre || 'Propietario del viaje',
        token,
        enlace,
      });
    }

    return {
      invitacion: invitacion.toJSON(),
      enlace,
    };
  }

  async listarInvitaciones(viajeId, solicitanteId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, solicitanteId);
    ControlDeAcceso.verificarPropietario(viaje, solicitanteId);
    return this.repositorioDeInvitaciones.listarPorViaje(viajeId);
  }

  async revocarInvitacion(viajeId, solicitanteId, invitacionId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, solicitanteId);
    ControlDeAcceso.verificarPropietario(viaje, solicitanteId);

    const invitacion = await this.repositorioDeInvitaciones.buscarPorId(invitacionId);
    if (!invitacion || invitacion.viajeId !== viajeId) {
      throw new NotFoundError('Invitación no encontrada en este viaje');
    }

    invitacion.revocar();
    await this.repositorioDeInvitaciones.actualizar(invitacion);
    return invitacion;
  }

  async consultarInvitacionPublica(token) {
    const tokenLimpio = ValidacionComun.validarTextoRequerido(token, 'token', {
      min: 6,
      max: 120,
    });
    const invitacion = await this.repositorioDeInvitaciones.buscarPorToken(tokenLimpio);
    if (!invitacion) {
      throw new NotFoundError('Invitación no encontrada o código inválido');
    }

    invitacion.sincronizarExpiracion(new Date());
    const viaje = await this.consultaDeViaje.obtenerResumenPublicoViaje(invitacion.viajeId);

    return {
      token: invitacion.token,
      estado: invitacion.estado,
      expiraEn: invitacion.expiraEn,
      requiereEmailEspecifico: Boolean(invitacion.emailInvitado),
      viaje,
    };
  }

  async prevalidarInvitacion(token, email) {
    const tokenLimpio = ValidacionComun.validarTextoRequerido(token, 'tokenInvitacion', {
      min: 6,
      max: 120,
    });
    const invitacion = await this.repositorioDeInvitaciones.buscarPorToken(tokenLimpio);
    if (!invitacion) {
      throw new NotFoundError('El código o enlace de invitación no existe');
    }
    invitacion.validarParaUsuario({ email: ValidacionComun.validarEmail(email) });
    return invitacion;
  }

  async aceptarInvitacion(usuarioId, token) {
    const tokenLimpio = ValidacionComun.validarTextoRequerido(token, 'token', {
      min: 6,
      max: 120,
    });

    return this.ejecutarEnTransaccion(async () => {
      const usuario = await this.repositorioDeUsuarios.buscarPorId(usuarioId);
      if (!usuario) {
        throw new NotFoundError('Usuario no encontrado');
      }

      const invitacion = await this.repositorioDeInvitaciones.buscarPorToken(tokenLimpio);
      if (!invitacion) {
        throw new NotFoundError('Invitación no encontrada o código inválido');
      }

      const ahora = new Date();
      invitacion.validarParaUsuario(usuario, ahora);

      if (invitacion.emailInvitado) {
        const consumida = await this.repositorioDeInvitaciones.consumirNominalAtomica(
          invitacion.id,
          usuario.id,
          ahora.toISOString()
        );
        if (!consumida) {
          throw new ConflictError('Esta invitación ya fue utilizada');
        }
        invitacion.registrarUso(usuario.id);
      }

      return this.administracionDeViaje.agregarIntegranteInterno(
        invitacion.viajeId,
        usuario.id,
        ROLES_VIAJE.VIAJERO
      );
    });
  }

  async removerIntegrante(viajeId, solicitanteId, objetivoUsuarioId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, solicitanteId);
    ControlDeAcceso.validarRemocionIntegrante(viaje, solicitanteId, objetivoUsuarioId);
    await this.administracionDeViaje.removerIntegranteInterno(viajeId, objetivoUsuarioId);
    return { viajeId, usuarioRemovidoId: objetivoUsuarioId };
  }
}

module.exports = IntegrantesInvitacionesService;
