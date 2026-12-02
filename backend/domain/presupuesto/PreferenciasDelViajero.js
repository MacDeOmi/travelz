const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');

const CLASES_CABINA = Object.freeze(['economica', 'ejecutiva', 'primera']);
const TIPOS_HABITACION = Object.freeze(['sencilla', 'doble', 'compartida']);

/**
 * Preferencias individuales y tope de presupuesto de un viajero dentro de un viaje.
 */
class PreferenciasDelViajero {
  constructor({
    viajeId,
    usuarioId,
    presupuestoMaximo = 0,
    claseCabina = 'economica',
    maletas = 0,
    tipoHabitacion = 'doble',
    configuradas = true,
    actualizadoEn = null,
  }) {
    this.viajeId = ValidacionComun.validarTextoRequerido(viajeId, 'viajeId', { max: 80 });
    this.usuarioId = ValidacionComun.validarTextoRequerido(usuarioId, 'usuarioId', { max: 80 });
    this.presupuestoMaximo = ValidacionComun.validarMontoNoNegativo(
      presupuestoMaximo,
      'presupuestoMaximo'
    );

    const cabinaNormalizada =
      typeof claseCabina === 'string' ? claseCabina.trim().toLowerCase() : '';
    if (!CLASES_CABINA.includes(cabinaNormalizada)) {
      throw new ValidationError(
        `Clase de cabina no válida '${claseCabina}'. Opciones: ${CLASES_CABINA.join(', ')}`
      );
    }
    this.claseCabina = cabinaNormalizada;

    this.maletas = ValidacionComun.validarEnteroNoNegativo(maletas, 'maletas');

    const habNormalizada =
      typeof tipoHabitacion === 'string' ? tipoHabitacion.trim().toLowerCase() : '';
    if (!TIPOS_HABITACION.includes(habNormalizada)) {
      throw new ValidationError(
        `Tipo de habitación no válido '${tipoHabitacion}'. Opciones: ${TIPOS_HABITACION.join(', ')}`
      );
    }
    this.tipoHabitacion = habNormalizada;

    this.configuradas = Boolean(configuradas);
    this.actualizadoEn = actualizadoEn || new Date().toISOString();
  }

  static porDefecto(viajeId, usuarioId) {
    return new PreferenciasDelViajero({
      viajeId,
      usuarioId,
      presupuestoMaximo: 0,
      claseCabina: 'economica',
      maletas: 0,
      tipoHabitacion: 'doble',
      configuradas: false,
    });
  }

  toJSON() {
    return {
      viajeId: this.viajeId,
      usuarioId: this.usuarioId,
      presupuestoMaximo: this.presupuestoMaximo,
      claseCabina: this.claseCabina,
      maletas: this.maletas,
      tipoHabitacion: this.tipoHabitacion,
      configuradas: this.configuradas,
      actualizadoEn: this.actualizadoEn,
    };
  }
}

module.exports = {
  PreferenciasDelViajero,
  CLASES_CABINA,
  TIPOS_HABITACION,
};
