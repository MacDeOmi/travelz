const { ValidationError } = require('../errors/DomainError');
const Vuelo = require('./Vuelo');
const Hospedaje = require('./Hospedaje');
const Actividad = require('./Actividad');

const registroSubtipos = new Map([
  ['vuelo', Vuelo],
  ['hospedaje', Hospedaje],
  ['actividad', Actividad],
]);

/**
 * Fábrica extensible de opciones de viaje (OCP: registrar nuevos subtipos sin tocar el cálculo).
 */
class OpcionFactory {
  static registrarSubtipo(tipo, ClaseOpcion) {
    if (typeof tipo !== 'string' || !tipo.trim()) {
      throw new ValidationError('El nombre del subtipo de opción es obligatorio');
    }
    registroSubtipos.set(tipo.trim().toLowerCase(), ClaseOpcion);
  }

  static tiposSoportados() {
    return Array.from(registroSubtipos.keys());
  }

  static crear(tipo, datos) {
    if (typeof tipo !== 'string' || !tipo.trim()) {
      throw new ValidationError('El tipo de opción es obligatorio (vuelo, hospedaje, actividad)');
    }
    const clave = tipo.trim().toLowerCase();
    const ClaseOpcion = registroSubtipos.get(clave);
    if (!ClaseOpcion) {
      throw new ValidationError(
        `Tipo de opción no soportado '${tipo}'. Tipos válidos: ${OpcionFactory.tiposSoportados().join(', ')}`
      );
    }
    return new ClaseOpcion(datos);
  }

  static rehidratar(fila) {
    const detalles =
      typeof fila.detallesJson === 'string'
        ? JSON.parse(fila.detallesJson || '{}')
        : fila.detalles || {};

    return OpcionFactory.crear(fila.tipo, {
      id: fila.id,
      viajeId: fila.viajeId,
      nombre: fila.nombre,
      enlaceProveedor: fila.enlaceProveedor,
      notas: fila.notas,
      estado: fila.estado,
      precioGuardado: fila.precioGuardado,
      precioPagado: fila.precioPagado,
      creadoPor: fila.creadoPor,
      creadoEn: fila.creadoEn,
      actualizadoEn: fila.actualizadoEn,
      ...detalles,
    });
  }
}

module.exports = OpcionFactory;
