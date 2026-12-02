const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');
const { CicloDeEstados, ESTADOS_OPCION } = require('./CicloDeEstados');

/**
 * Clase abstracta base para cualquier opción de viaje (OCP y LSP).
 * Encapsula la regla de estado, precio vigente y cálculo polimórfico del costo.
 */
class OpcionDeViaje {
  constructor({
    id,
    viajeId,
    tipo,
    nombre,
    enlaceProveedor = null,
    notas = null,
    estado = ESTADOS_OPCION.IDEA,
    precioGuardado,
    precioPagado = null,
    creadoPor,
    creadoEn = null,
    actualizadoEn = null,
  }) {
    if (new.target === OpcionDeViaje) {
      throw new Error('OpcionDeViaje es una clase abstracta y no puede instanciarse directamente');
    }

    this.id = ValidacionComun.validarTextoRequerido(id, 'id', { max: 80 });
    this.viajeId = ValidacionComun.validarTextoRequerido(viajeId, 'viajeId', { max: 80 });
    this.tipo = ValidacionComun.validarTextoRequerido(tipo, 'tipo', { max: 40 }).toLowerCase();
    this.nombre = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 160 });
    this.enlaceProveedor = ValidacionComun.validarEnlaceOpcional(enlaceProveedor, 'enlaceProveedor');
    this.notas = ValidacionComun.validarTextoOpcional(notas, 'notas', { max: 500 });
    this.estado = CicloDeEstados.normalizarEstado(estado);
    this.precioGuardado = ValidacionComun.validarMontoPositivo(precioGuardado, 'precioGuardado');

    const tienePrecioPagado =
      precioPagado !== null && precioPagado !== undefined && precioPagado !== '';

    if (this.estado === ESTADOS_OPCION.RESERVADO) {
      if (!tienePrecioPagado) {
        throw new ValidationError(
          "Una opción en estado 'Reservado' debe contar con un precio pagado mayor a cero"
        );
      }
      this.precioPagado = ValidacionComun.validarMontoPositivo(precioPagado, 'precioPagado');
    } else {
      if (tienePrecioPagado) {
        throw new ValidationError(
          "No se puede registrar 'precioPagado' en una opción cuyo estado no es 'Reservado'"
        );
      }
      this.precioPagado = null;
    }

    this.creadoPor = ValidacionComun.validarTextoRequerido(creadoPor, 'creadoPor', { max: 80 });
    this.creadoEn = creadoEn || new Date().toISOString();
    this.actualizadoEn = actualizadoEn || this.creadoEn;
  }

  /**
   * Regla centralizada: si está Reservada usa precioPagado; de lo contrario usa precioGuardado.
   */
  precioVigente() {
    if (this.estado === ESTADOS_OPCION.RESERVADO && this.precioPagado !== null) {
      return this.precioPagado;
    }
    return this.precioGuardado;
  }

  factorAjustePrecio() {
    if (this.precioGuardado <= 0) return 1;
    return this.precioVigente() / this.precioGuardado;
  }

  // eslint-disable-next-line no-unused-vars
  aplicarDetallesReserva(opcionesReserva = {}) {}

  limpiarDetallesReserva() {}

  cambiarEstado(nuevoEstado, precioPagado = null, opcionesReserva = {}) {
    const estadoDestino = CicloDeEstados.validarTransicion(
      this.estado,
      nuevoEstado,
      precioPagado
    );

    if (estadoDestino === ESTADOS_OPCION.RESERVADO) {
      this.precioPagado = ValidacionComun.validarMontoPositivo(precioPagado, 'precioPagado');
      this.aplicarDetallesReserva(opcionesReserva);
    } else {
      this.precioPagado = null;
      this.limpiarDetallesReserva();
    }

    this.estado = estadoDestino;
    this.actualizadoEn = new Date().toISOString();
  }

  actualizarPreciosBase({ precioGuardado, precioPagado }) {
    if (precioGuardado !== undefined) {
      this.precioGuardado = ValidacionComun.validarMontoPositivo(precioGuardado, 'precioGuardado');
    }
    if (precioPagado !== undefined) {
      if (precioPagado === null || precioPagado === '') {
        if (this.estado === ESTADOS_OPCION.RESERVADO) {
          throw new ValidationError('No se puede eliminar el precio pagado mientras la opción esté Reservada');
        }
        this.precioPagado = null;
      } else {
        if (this.estado !== ESTADOS_OPCION.RESERVADO) {
          throw new ValidationError(
            "Solo se puede registrar o modificar 'precioPagado' cuando la opción está en estado 'Reservado'"
          );
        }
        this.precioPagado = ValidacionComun.validarMontoPositivo(precioPagado, 'precioPagado');
      }
    }
    this.actualizadoEn = new Date().toISOString();
  }

  actualizarPrecios(datos) {
    this.actualizarPreciosBase(datos);
  }

  // eslint-disable-next-line no-unused-vars
  costoPara(preferencias, periodo) {
    throw new Error('Las subclases de OpcionDeViaje deben implementar costoPara(preferencias, periodo)');
  }

  detallesTipo() {
    return {};
  }

  toJSON() {
    return {
      id: this.id,
      viajeId: this.viajeId,
      tipo: this.tipo,
      nombre: this.nombre,
      enlaceProveedor: this.enlaceProveedor,
      notas: this.notas,
      estado: this.estado,
      precioGuardado: this.precioGuardado,
      precioPagado: this.precioPagado,
      precioVigente: this.precioVigente(),
      detalles: this.detallesTipo(),
      creadoPor: this.creadoPor,
      creadoEn: this.creadoEn,
      actualizadoEn: this.actualizadoEn,
    };
  }
}

module.exports = OpcionDeViaje;
