const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');
const OpcionDeViaje = require('./OpcionDeViaje');

/**
 * Subtipo Actividad: costo fijo por persona, independientemente de cabina o habitación (LSP).
 */
class Actividad extends OpcionDeViaje {
  constructor(datos) {
    const costo = datos.costoPorPersona ?? datos.precio ?? datos.precioGuardado;
    const costoValidado = ValidacionComun.validarMontoPositivo(costo, 'costoPorPersona');

    if (
      datos.costoPorPersona !== undefined &&
      datos.precioGuardado !== undefined &&
      ValidacionComun.validarMontoPositivo(datos.precioGuardado, 'precioGuardado') !== costoValidado
    ) {
      throw new ValidationError('precioGuardado no coincide con costoPorPersona');
    }

    super({
      ...datos,
      tipo: 'actividad',
      precioGuardado: costoValidado,
    });

    this.costoPorPersona = costoValidado;
    this.ubicacion = ValidacionComun.validarTextoOpcional(datos.ubicacion, 'ubicacion', { max: 140 });
  }

  actualizarPrecios(datos = {}) {
    const nuevoCosto = datos.costoPorPersona ?? datos.precioGuardado ?? datos.precio;
    if (nuevoCosto !== undefined) {
      this.costoPorPersona = ValidacionComun.validarMontoPositivo(nuevoCosto, 'costoPorPersona');
    }
    super.actualizarPreciosBase({
      precioGuardado: nuevoCosto,
      precioPagado: datos.precioPagado,
    });
  }

  costoPara() {
    return ValidacionComun.redondearMoneda(this.precioVigente());
  }

  detallesTipo() {
    return {
      costoPorPersona: this.costoPorPersona,
      ubicacion: this.ubicacion,
    };
  }
}

module.exports = Actividad;
