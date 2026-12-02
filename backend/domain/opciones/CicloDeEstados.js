const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');

const ESTADOS_OPCION = Object.freeze({
  IDEA: 'Idea',
  CONSIDERANDO: 'Considerando',
  FAVORITO: 'Favorito',
  SELECCIONADO: 'Seleccionado',
  RESERVADO: 'Reservado',
  DESCARTADO: 'Descartado',
});

const ESTADOS_COMPUTABLES_PRESUPUESTO = Object.freeze([
  ESTADOS_OPCION.SELECCIONADO,
  ESTADOS_OPCION.RESERVADO,
]);

const TRANSICIONES_PERMITIDAS = Object.freeze({
  [ESTADOS_OPCION.IDEA]: [
    ESTADOS_OPCION.CONSIDERANDO,
    ESTADOS_OPCION.FAVORITO,
    ESTADOS_OPCION.SELECCIONADO,
    ESTADOS_OPCION.RESERVADO,
    ESTADOS_OPCION.DESCARTADO,
  ],
  [ESTADOS_OPCION.CONSIDERANDO]: [
    ESTADOS_OPCION.IDEA,
    ESTADOS_OPCION.FAVORITO,
    ESTADOS_OPCION.SELECCIONADO,
    ESTADOS_OPCION.RESERVADO,
    ESTADOS_OPCION.DESCARTADO,
  ],
  [ESTADOS_OPCION.FAVORITO]: [
    ESTADOS_OPCION.CONSIDERANDO,
    ESTADOS_OPCION.SELECCIONADO,
    ESTADOS_OPCION.RESERVADO,
    ESTADOS_OPCION.DESCARTADO,
  ],
  [ESTADOS_OPCION.SELECCIONADO]: [
    ESTADOS_OPCION.CONSIDERANDO,
    ESTADOS_OPCION.FAVORITO,
    ESTADOS_OPCION.RESERVADO,
    ESTADOS_OPCION.DESCARTADO,
  ],
  [ESTADOS_OPCION.RESERVADO]: [ESTADOS_OPCION.DESCARTADO],
  [ESTADOS_OPCION.DESCARTADO]: [ESTADOS_OPCION.IDEA, ESTADOS_OPCION.CONSIDERANDO],
});

/**
 * Reglas del ciclo de vida de una opción mediante tabla declarativa de transiciones (KISS).
 */
class CicloDeEstados {
  static normalizarEstado(estado) {
    if (typeof estado !== 'string') {
      throw new ValidationError('El estado de la opción es obligatorio');
    }
    const limpio = estado.trim().toLowerCase();
    const encontrado = Object.values(ESTADOS_OPCION).find((e) => e.toLowerCase() === limpio);
    if (!encontrado) {
      throw new ValidationError(
        `Estado no válido '${estado}'. Estados permitidos: ${Object.values(ESTADOS_OPCION).join(', ')}`
      );
    }
    return encontrado;
  }

  static esEstadoValido(estado) {
    if (typeof estado !== 'string') return false;
    const limpio = estado.trim().toLowerCase();
    return Object.values(ESTADOS_OPCION).some((e) => e.toLowerCase() === limpio);
  }

  static transicionesDesde(estadoActual) {
    const canonico = CicloDeEstados.normalizarEstado(estadoActual);
    return [...TRANSICIONES_PERMITIDAS[canonico]];
  }

  static validarTransicion(estadoActual, nuevoEstado, precioPagado = null) {
    const actual = CicloDeEstados.normalizarEstado(estadoActual);
    const destino = CicloDeEstados.normalizarEstado(nuevoEstado);

    if (actual === destino) {
      throw new ValidationError(`La opción ya se encuentra en estado '${actual}'`);
    }

    const permitidos = TRANSICIONES_PERMITIDAS[actual] || [];
    if (!permitidos.includes(destino)) {
      throw new ValidationError(
        `Transición no permitida de '${actual}' a '${destino}'. Transiciones válidas: ${permitidos.join(', ')}`
      );
    }

    if (destino === ESTADOS_OPCION.RESERVADO) {
      if (
        precioPagado === undefined ||
        precioPagado === null ||
        precioPagado === '' ||
        typeof precioPagado === 'boolean' ||
        !Number.isFinite(Number(precioPagado)) ||
        Number(precioPagado) <= 0
      ) {
        throw new ValidationError(
          "No se puede cambiar una opción a 'Reservado' sin registrar un precio pagado mayor a cero"
        );
      }
      ValidacionComun.validarMontoPositivo(precioPagado, 'precioPagado');
    }

    return destino;
  }
}

module.exports = {
  CicloDeEstados,
  ESTADOS_OPCION,
  ESTADOS_COMPUTABLES_PRESUPUESTO,
  TRANSICIONES_PERMITIDAS,
};
