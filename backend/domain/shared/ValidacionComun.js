const { ValidationError } = require('../errors/DomainError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FECHA_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Utilidades de validación compartidas en todo el dominio (principio DRY).
 */
class ValidacionComun {
  static redondearMoneda(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
  }

  static validarTextoRequerido(valor, campo, { min = 1, max = 200 } = {}) {
    if (typeof valor !== 'string') {
      throw new ValidationError(`El campo '${campo}' es obligatorio y debe ser texto`);
    }
    const limpio = valor.trim();
    if (limpio.length < min) {
      throw new ValidationError(`El campo '${campo}' debe tener al menos ${min} carácter(es)`);
    }
    if (limpio.length > max) {
      throw new ValidationError(`El campo '${campo}' no puede exceder ${max} caracteres`);
    }
    return limpio;
  }

  static validarTextoOpcional(valor, campo, { max = 500 } = {}) {
    if (valor === undefined || valor === null) {
      return null;
    }
    if (typeof valor !== 'string') {
      throw new ValidationError(`El campo '${campo}' debe ser texto`);
    }
    const limpio = valor.trim();
    if (!limpio) {
      return null;
    }
    if (limpio.length > max) {
      throw new ValidationError(`El campo '${campo}' no puede exceder ${max} caracteres`);
    }
    return limpio;
  }

  static validarEmail(email) {
    if (typeof email !== 'string') {
      throw new ValidationError('El correo electrónico es obligatorio');
    }
    const limpio = email.trim().toLowerCase();
    if (!limpio || !EMAIL_REGEX.test(limpio)) {
      throw new ValidationError('El formato del correo electrónico no es válido');
    }
    return limpio;
  }

  static validarPassword(password) {
    if (typeof password !== 'string' || password.length < 6) {
      throw new ValidationError('La contraseña debe tener al menos 6 caracteres');
    }
    if (password.length > 72) {
      throw new ValidationError('La contraseña no puede exceder 72 caracteres');
    }
    return password;
  }

  static validarMontoNoNegativo(valor, campo) {
    if (valor === null || valor === undefined || valor === '' || typeof valor === 'boolean') {
      throw new ValidationError(`El monto '${campo}' es obligatorio`);
    }
    const numero = Number(valor);
    if (!Number.isFinite(numero) || numero < 0) {
      throw new ValidationError(`El monto '${campo}' debe ser un número mayor o igual a cero`);
    }
    return ValidacionComun.redondearMoneda(numero);
  }

  static validarMontoPositivo(valor, campo) {
    const numero = ValidacionComun.validarMontoNoNegativo(valor, campo);
    if (numero <= 0) {
      throw new ValidationError(`El monto '${campo}' debe ser mayor a cero`);
    }
    return numero;
  }

  static validarEnteroNoNegativo(valor, campo) {
    if (valor === null || valor === undefined || valor === '' || typeof valor === 'boolean') {
      throw new ValidationError(`El campo '${campo}' es obligatorio`);
    }
    const numero = Number(valor);
    if (!Number.isInteger(numero) || numero < 0) {
      throw new ValidationError(`El campo '${campo}' debe ser un número entero mayor o igual a cero`);
    }
    return numero;
  }

  static validarEnteroPositivo(valor, campo) {
    const numero = ValidacionComun.validarEnteroNoNegativo(valor, campo);
    if (numero < 1) {
      throw new ValidationError(`El campo '${campo}' debe ser un número entero mayor o igual a 1`);
    }
    return numero;
  }

  static validarEnlaceOpcional(enlace, campo = 'enlaceProveedor') {
    if (enlace === undefined || enlace === null) {
      return null;
    }
    if (typeof enlace !== 'string') {
      throw new ValidationError(`El campo '${campo}' debe ser una URL válida`);
    }
    const limpio = enlace.trim();
    if (!limpio) {
      return null;
    }
    let parsed;
    try {
      parsed = new URL(limpio);
    } catch {
      throw new ValidationError(`El campo '${campo}' debe ser una URL válida (http:// o https://)`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ValidationError(`El campo '${campo}' debe usar protocolo http:// o https://`);
    }
    return limpio;
  }

  static validarFechaISO(fechaStr, campo) {
    if (typeof fechaStr !== 'string') {
      throw new ValidationError(`La fecha '${campo}' es obligatoria en formato YYYY-MM-DD`);
    }
    const limpio = fechaStr.trim();
    if (!FECHA_ISO_REGEX.test(limpio)) {
      throw new ValidationError(`La fecha '${campo}' debe tener formato YYYY-MM-DD`);
    }
    const [anio, mes, dia] = limpio.split('-').map(Number);
    const utc = new Date(Date.UTC(anio, mes - 1, dia));
    if (
      utc.getUTCFullYear() !== anio ||
      utc.getUTCMonth() !== mes - 1 ||
      utc.getUTCDate() !== dia
    ) {
      throw new ValidationError(`La fecha '${campo}' no corresponde a una fecha real de calendario`);
    }
    return limpio;
  }

  static validarFechaHoraISO(valor, campo) {
    if (typeof valor !== 'string' || !valor.trim()) {
      throw new ValidationError(`La fecha y hora '${campo}' es obligatoria en formato ISO 8601`);
    }
    const timestamp = Date.parse(valor.trim());
    if (!Number.isFinite(timestamp)) {
      throw new ValidationError(`La fecha y hora '${campo}' no tiene un formato ISO válido`);
    }
    return new Date(timestamp).toISOString();
  }
}

module.exports = ValidacionComun;
