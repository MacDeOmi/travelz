const { ConflictError, ForbiddenError, ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');

const ESTADOS_INVITACION = Object.freeze({
  PENDIENTE: 'PENDIENTE',
  ACEPTADA: 'ACEPTADA',
  EXPIRADA: 'EXPIRADA',
  REVOCADA: 'REVOCADA',
});

/**
 * Invitación a un viaje por token único (nominal por correo o enlace abierto de grupo).
 */
class Invitacion {
  constructor({
    id,
    viajeId,
    token,
    emailInvitado = null,
    estado = ESTADOS_INVITACION.PENDIENTE,
    creadoPor,
    aceptadoPor = null,
    expiraEn,
    creadoEn = null,
  }) {
    this.id = ValidacionComun.validarTextoRequerido(id, 'id', { max: 80 });
    this.viajeId = ValidacionComun.validarTextoRequerido(viajeId, 'viajeId', { max: 80 });
    this.token = ValidacionComun.validarTextoRequerido(token, 'token', { min: 6, max: 120 });
    this.emailInvitado = emailInvitado ? ValidacionComun.validarEmail(emailInvitado) : null;
    if (!Object.values(ESTADOS_INVITACION).includes(estado)) {
      throw new ValidationError(`Estado de invitación no válido: ${estado}`);
    }
    this.estado = estado;
    this.creadoPor = ValidacionComun.validarTextoRequerido(creadoPor, 'creadoPor', { max: 80 });
    this.aceptadoPor = aceptadoPor || null;
    this.expiraEn = ValidacionComun.validarFechaHoraISO(expiraEn, 'expiraEn');
    this.creadoEn = creadoEn || new Date().toISOString();
  }

  estaExpirada(ahora = new Date()) {
    return Date.parse(this.expiraEn) < ahora.getTime();
  }

  sincronizarExpiracion(ahora = new Date()) {
    if (this.estado === ESTADOS_INVITACION.PENDIENTE && this.estaExpirada(ahora)) {
      this.estado = ESTADOS_INVITACION.EXPIRADA;
      return true;
    }
    return false;
  }

  revocar(ahora = new Date()) {
    this.sincronizarExpiracion(ahora);
    if (this.estado !== ESTADOS_INVITACION.PENDIENTE) {
      throw new ValidationError(
        `Solo se pueden revocar invitaciones pendientes (estado actual: ${this.estado})`
      );
    }
    this.estado = ESTADOS_INVITACION.REVOCADA;
  }

  validarParaUsuario(usuario, ahora = new Date()) {
    this.sincronizarExpiracion(ahora);

    if (this.estado === ESTADOS_INVITACION.ACEPTADA) {
      throw new ConflictError('Esta invitación ya fue utilizada');
    }
    if (this.estado === ESTADOS_INVITACION.EXPIRADA) {
      throw new ValidationError('La invitación ha expirado');
    }
    if (this.estado === ESTADOS_INVITACION.REVOCADA) {
      throw new ValidationError('La invitación fue revocada por el propietario del viaje');
    }
    if (this.estado !== ESTADOS_INVITACION.PENDIENTE) {
      throw new ValidationError('La invitación no se encuentra disponible');
    }
    if (this.emailInvitado && this.emailInvitado !== usuario.email.toLowerCase()) {
      throw new ForbiddenError('Esta invitación fue emitida para otro correo electrónico');
    }
  }

  registrarUso(usuarioId) {
    // Las invitaciones nominales son de un solo uso; las abiertas sin correo permanecen activas para el grupo.
    if (this.emailInvitado) {
      this.estado = ESTADOS_INVITACION.ACEPTADA;
      this.aceptadoPor = usuarioId;
    }
  }

  toJSON() {
    return {
      id: this.id,
      viajeId: this.viajeId,
      token: this.token,
      emailInvitado: this.emailInvitado,
      estado: this.estado,
      creadoPor: this.creadoPor,
      aceptadoPor: this.aceptadoPor,
      expiraEn: this.expiraEn,
      creadoEn: this.creadoEn,
    };
  }
}

module.exports = { Invitacion, ESTADOS_INVITACION };
