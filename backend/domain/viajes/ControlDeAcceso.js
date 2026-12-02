const { ForbiddenError, NotFoundError, ValidationError } = require('../errors/DomainError');
const { ROLES_VIAJE } = require('./Integrante');

/**
 * Componente dedicado exclusivamente a decidir permisos por rol dentro de un viaje (SRP).
 */
class ControlDeAcceso {
  static puedeVer(viaje, usuarioId) {
    return viaje.esIntegrante(usuarioId);
  }

  static puedeEditar(viaje, usuarioId) {
    return viaje.obtenerRol(usuarioId) === ROLES_VIAJE.PROPIETARIO;
  }

  static puedeInvitar(viaje, usuarioId) {
    return ControlDeAcceso.puedeEditar(viaje, usuarioId);
  }

  static puedeModificarOpcionCritica(viaje, opcion, usuarioId) {
    return ControlDeAcceso.puedeEditar(viaje, usuarioId) || opcion.creadoPor === usuarioId;
  }

  static verificarIntegrante(viaje, usuarioId) {
    if (!ControlDeAcceso.puedeVer(viaje, usuarioId)) {
      throw new ForbiddenError('No tienes acceso a este viaje porque no eres integrante');
    }
    return viaje.obtenerIntegrante(usuarioId);
  }

  static verificarPropietario(viaje, usuarioId) {
    const integrante = ControlDeAcceso.verificarIntegrante(viaje, usuarioId);
    if (!ControlDeAcceso.puedeEditar(viaje, usuarioId)) {
      throw new ForbiddenError('Solo el propietario del viaje puede realizar esta acción');
    }
    return integrante;
  }

  static verificarAutoriaOPropietarioOpcion(viaje, opcion, usuarioId) {
    ControlDeAcceso.verificarIntegrante(viaje, usuarioId);
    if (!ControlDeAcceso.puedeModificarOpcionCritica(viaje, opcion, usuarioId)) {
      throw new ForbiddenError(
        'Solo el propietario del viaje o quien registró la opción puede realizar esta acción'
      );
    }
  }

  static validarRemocionIntegrante(viaje, solicitanteId, objetivoUsuarioId) {
    ControlDeAcceso.verificarPropietario(viaje, solicitanteId);
    if (solicitanteId === objetivoUsuarioId) {
      throw new ValidationError('El propietario no puede removerse a sí mismo del viaje');
    }
    if (!viaje.esIntegrante(objetivoUsuarioId)) {
      throw new NotFoundError('El usuario indicado no es integrante de este viaje');
    }
  }
}

module.exports = ControlDeAcceso;
