const PeriodoDelViaje = require('../shared/PeriodoDelViaje');
const ValidacionComun = require('../shared/ValidacionComun');
const { Integrante, ROLES_VIAJE } = require('./Integrante');

/**
 * Entidad raíz Viaje: encapsula sus datos generales, periodo e integrantes.
 */
class Viaje {
  constructor({
    id,
    nombre,
    destino,
    fechaInicio,
    fechaFin,
    descripcion = null,
    creadoPor,
    integrantes = [],
    creadoEn = null,
    actualizadoEn = null,
  }) {
    this.id = ValidacionComun.validarTextoRequerido(id, 'id', { max: 80 });
    this.nombre = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 150 });
    this.destino = ValidacionComun.validarTextoRequerido(destino, 'destino', { min: 2, max: 150 });
    this.periodo = new PeriodoDelViaje(fechaInicio, fechaFin);
    this.descripcion = ValidacionComun.validarTextoOpcional(descripcion, 'descripcion', { max: 500 });
    this.creadoPor = ValidacionComun.validarTextoRequerido(creadoPor, 'creadoPor', { max: 80 });
    this.integrantes = integrantes.map((item) =>
      item instanceof Integrante ? item : new Integrante({ ...item, viajeId: this.id })
    );
    this.creadoEn = creadoEn || new Date().toISOString();
    this.actualizadoEn = actualizadoEn || this.creadoEn;
  }

  obtenerIntegrante(usuarioId) {
    return this.integrantes.find((i) => i.usuarioId === usuarioId) || null;
  }

  esIntegrante(usuarioId) {
    return this.obtenerIntegrante(usuarioId) !== null;
  }

  obtenerRol(usuarioId) {
    const integrante = this.obtenerIntegrante(usuarioId);
    return integrante ? integrante.rol : null;
  }

  actualizarDatos({ nombre, destino, fechaInicio, fechaFin, descripcion }) {
    if (nombre !== undefined) {
      this.nombre = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 150 });
    }
    if (destino !== undefined) {
      this.destino = ValidacionComun.validarTextoRequerido(destino, 'destino', { min: 2, max: 150 });
    }
    if (fechaInicio !== undefined || fechaFin !== undefined) {
      this.periodo = new PeriodoDelViaje(
        fechaInicio !== undefined ? fechaInicio : this.periodo.fechaInicio,
        fechaFin !== undefined ? fechaFin : this.periodo.fechaFin
      );
    }
    if (descripcion !== undefined) {
      this.descripcion = ValidacionComun.validarTextoOpcional(descripcion, 'descripcion', { max: 500 });
    }
    this.actualizadoEn = new Date().toISOString();
  }

  toJSON(usuarioId = null) {
    const miRol = usuarioId ? this.obtenerRol(usuarioId) : null;
    const esPropietario = miRol === ROLES_VIAJE.PROPIETARIO;

    return {
      id: this.id,
      nombre: this.nombre,
      destino: this.destino,
      fechaInicio: this.periodo.fechaInicio,
      fechaFin: this.periodo.fechaFin,
      dias: this.periodo.dias,
      noches: this.periodo.noches,
      descripcion: this.descripcion,
      creadoPor: this.creadoPor,
      miRol,
      integrantes: this.integrantes.map((i) =>
        i.toJSON({ ocultarEmail: !esPropietario && i.usuarioId !== usuarioId })
      ),
      creadoEn: this.creadoEn,
      actualizadoEn: this.actualizadoEn,
    };
  }
}

module.exports = Viaje;
