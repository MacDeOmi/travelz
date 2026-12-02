const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('./ValidacionComun');

const MS_POR_DIA = 86400000;

/**
 * Value object inmutable que representa el rango de fechas de un viaje y calcula días y noches (DRY).
 */
class PeriodoDelViaje {
  constructor(fechaInicio, fechaFin) {
    const inicioValido = ValidacionComun.validarFechaISO(fechaInicio, 'fechaInicio');
    const finValido = ValidacionComun.validarFechaISO(fechaFin, 'fechaFin');

    const inicioMs = PeriodoDelViaje.#aTimestampUTC(inicioValido);
    const finMs = PeriodoDelViaje.#aTimestampUTC(finValido);

    if (finMs < inicioMs) {
      throw new ValidationError('La fecha de fin no puede ser anterior a la fecha de inicio');
    }

    this.fechaInicio = inicioValido;
    this.fechaFin = finValido;
    this.noches = Math.round((finMs - inicioMs) / MS_POR_DIA);
    this.dias = this.noches + 1;
    Object.freeze(this);
  }

  static obtenerFechaLocalISO(fecha = new Date()) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  validarNoEnElPasado(ahora = new Date()) {
    const hoyISO = PeriodoDelViaje.obtenerFechaLocalISO(ahora);
    if (this.fechaInicio < hoyISO) {
      throw new ValidationError('La fecha de inicio del viaje no puede estar en el pasado');
    }
  }

  static #aTimestampUTC(fechaISO) {
    const [anio, mes, dia] = fechaISO.split('-').map(Number);
    return Date.UTC(anio, mes - 1, dia);
  }

  toJSON() {
    return {
      fechaInicio: this.fechaInicio,
      fechaFin: this.fechaFin,
      dias: this.dias,
      noches: this.noches,
    };
  }
}

module.exports = PeriodoDelViaje;
