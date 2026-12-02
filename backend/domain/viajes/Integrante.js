const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');

const ROLES_VIAJE = Object.freeze({
  PROPIETARIO: 'PROPIETARIO',
  VIAJERO: 'VIAJERO',
});

/**
 * Miembro perteneciente a un viaje con su rol asignado.
 */
class Integrante {
  constructor({ viajeId, usuarioId, rol, nombre = null, email = null, fotoUrl = null, unidoEn = null }) {
    this.viajeId = ValidacionComun.validarTextoRequerido(viajeId, 'viajeId', { max: 80 });
    this.usuarioId = ValidacionComun.validarTextoRequerido(usuarioId, 'usuarioId', { max: 80 });
    if (!Object.values(ROLES_VIAJE).includes(rol)) {
      throw new ValidationError(`Rol de integrante no válido: ${rol}`);
    }
    this.rol = rol;
    this.nombre = nombre || null;
    this.email = email || null;
    this.fotoUrl = fotoUrl || null;
    this.unidoEn = unidoEn || new Date().toISOString();
  }

  static enmascararEmail(email) {
    if (!email || typeof email !== 'string') return null;
    const [local, dominio] = email.split('@');
    if (!dominio) return null;
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${dominio}`;
  }

  esPropietario() {
    return this.rol === ROLES_VIAJE.PROPIETARIO;
  }

  toJSON({ ocultarEmail = false } = {}) {
    return {
      viajeId: this.viajeId,
      usuarioId: this.usuarioId,
      rol: this.rol,
      nombre: this.nombre,
      email: ocultarEmail ? Integrante.enmascararEmail(this.email) : this.email,
      fotoUrl: this.fotoUrl,
      unidoEn: this.unidoEn,
    };
  }
}

module.exports = { Integrante, ROLES_VIAJE };
