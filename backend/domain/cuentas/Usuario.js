const ValidacionComun = require('../shared/ValidacionComun');

/**
 * Entidad de dominio Usuario. Nunca expone el hash de contraseña hacia afuera.
 */
class Usuario {
  constructor({
    id,
    nombre,
    email,
    passwordHash,
    fotoUrl = null,
    tokenVersion = 0,
    creadoEn = null,
    actualizadoEn = null,
  }) {
    this.id = ValidacionComun.validarTextoRequerido(id, 'id', { max: 80 });
    this.nombre = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 120 });
    this.email = ValidacionComun.validarEmail(email);
    this.passwordHash = ValidacionComun.validarTextoRequerido(passwordHash, 'passwordHash', { max: 255 });
    this.fotoUrl = ValidacionComun.validarEnlaceOpcional(fotoUrl, 'fotoUrl');
    this.tokenVersion = ValidacionComun.validarEnteroNoNegativo(tokenVersion, 'tokenVersion');
    this.creadoEn = creadoEn || new Date().toISOString();
    this.actualizadoEn = actualizadoEn || this.creadoEn;
  }

  actualizarPerfil({ nombre, fotoUrl }) {
    if (nombre !== undefined) {
      this.nombre = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 120 });
    }
    if (fotoUrl !== undefined) {
      this.fotoUrl = ValidacionComun.validarEnlaceOpcional(fotoUrl, 'fotoUrl');
    }
    this.actualizadoEn = new Date().toISOString();
  }

  revocarSesiones() {
    this.tokenVersion += 1;
    this.actualizadoEn = new Date().toISOString();
  }

  toPublicJSON() {
    return {
      id: this.id,
      nombre: this.nombre,
      email: this.email,
      fotoUrl: this.fotoUrl,
      creadoEn: this.creadoEn,
      actualizadoEn: this.actualizadoEn,
    };
  }
}

module.exports = Usuario;
