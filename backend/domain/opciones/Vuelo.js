const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');
const { CLASES_CABINA } = require('../presupuesto/PreferenciasDelViajero');
const { ESTADOS_OPCION } = require('./CicloDeEstados');
const OpcionDeViaje = require('./OpcionDeViaje');

function validarClaseCabina(clase, campo = 'claseReferencia') {
  const normalizada = typeof clase === 'string' ? clase.trim().toLowerCase() : '';
  if (!CLASES_CABINA.includes(normalizada)) {
    throw new ValidationError(
      `El campo '${campo}' no es válido ('${clase}'). Valores permitidos: ${CLASES_CABINA.join(', ')}`
    );
  }
  return normalizada;
}

function validarMapaTarifasPagadas(mapa) {
  if (mapa === null) return null;
  if (typeof mapa !== 'object' || Array.isArray(mapa)) {
    throw new ValidationError('tarifasPagadasPorClase debe ser un objeto con clases válidas');
  }
  const resultado = {};
  for (const [clave, valor] of Object.entries(mapa)) {
    const clase = validarClaseCabina(clave, 'tarifasPagadasPorClase');
    if (valor !== undefined && valor !== null && valor !== '') {
      resultado[clase] = ValidacionComun.validarMontoPositivo(valor, `tarifaPagada_${clase}`);
    }
  }
  return Object.keys(resultado).length > 0 ? resultado : null;
}

/**
 * Subtipo Vuelo: calcula el costo individual según clase de cabina y maletas del viajero.
 */
class Vuelo extends OpcionDeViaje {
  constructor(datos) {
    const baseEconomica =
      datos.tarifasPorClase?.economica ?? datos.precio ?? datos.precioGuardado;
    const economica = ValidacionComun.validarMontoPositivo(baseEconomica, 'precioVueloEconomica');

    if (
      datos.tarifasPorClase?.economica !== undefined &&
      datos.precioGuardado !== undefined &&
      ValidacionComun.validarMontoPositivo(datos.precioGuardado, 'precioGuardado') !== economica
    ) {
      throw new ValidationError('precioGuardado no coincide con tarifasPorClase.economica');
    }

    super({
      ...datos,
      tipo: 'vuelo',
      precioGuardado: economica,
    });

    const tarifas = datos.tarifasPorClase || {};
    this.tarifasPorClase = {
      economica,
      ejecutiva:
        tarifas.ejecutiva !== undefined && tarifas.ejecutiva !== null
          ? ValidacionComun.validarMontoPositivo(tarifas.ejecutiva, 'tarifaEjecutiva')
          : economica,
      primera:
        tarifas.primera !== undefined && tarifas.primera !== null
          ? ValidacionComun.validarMontoPositivo(tarifas.primera, 'tarifaPrimera')
          : economica,
    };

    const refPago = datos.claseReferenciaPago ?? datos.claseReferencia;
    this.claseReferenciaPago =
      refPago !== undefined && refPago !== null
        ? validarClaseCabina(refPago, 'claseReferenciaPago')
        : 'economica';

    const tarifasPagadas =
      datos.tarifasPagadasPorClase !== undefined && datos.tarifasPagadasPorClase !== null
        ? validarMapaTarifasPagadas(datos.tarifasPagadasPorClase)
        : null;
    if (tarifasPagadas && this.estado !== ESTADOS_OPCION.RESERVADO) {
      throw new ValidationError(
        "Solo se pueden registrar 'tarifasPagadasPorClase' cuando la opción está en estado 'Reservado'"
      );
    }
    this.tarifasPagadasPorClase = tarifasPagadas;

    this.costoPorMaleta =
      datos.costoPorMaleta !== undefined && datos.costoPorMaleta !== null
        ? ValidacionComun.validarMontoNoNegativo(datos.costoPorMaleta, 'costoPorMaleta')
        : 0;
    this.aerolinea = ValidacionComun.validarTextoOpcional(datos.aerolinea, 'aerolinea', { max: 100 });
    this.origen = ValidacionComun.validarTextoOpcional(datos.origen, 'origen', { max: 80 });
    this.destino = ValidacionComun.validarTextoOpcional(datos.destino, 'destino', { max: 80 });
  }

  aplicarDetallesReserva(opcionesReserva = {}) {
    if (opcionesReserva.claseReferencia !== undefined && opcionesReserva.claseReferencia !== null) {
      this.claseReferenciaPago = validarClaseCabina(
        opcionesReserva.claseReferencia,
        'claseReferencia'
      );
    }
    if (opcionesReserva.tarifasPagadasPorClase !== undefined) {
      this.tarifasPagadasPorClase = validarMapaTarifasPagadas(
        opcionesReserva.tarifasPagadasPorClase
      );
    }
  }

  limpiarDetallesReserva() {
    this.claseReferenciaPago = 'economica';
    this.tarifasPagadasPorClase = null;
  }

  actualizarPrecios(datos = {}) {
    if (datos.tarifasPorClase) {
      const { economica, ejecutiva, primera } = datos.tarifasPorClase;
      if (economica !== undefined) {
        this.tarifasPorClase.economica = ValidacionComun.validarMontoPositivo(
          economica,
          'tarifaEconomica'
        );
      }
      if (ejecutiva !== undefined) {
        this.tarifasPorClase.ejecutiva = ValidacionComun.validarMontoPositivo(
          ejecutiva,
          'tarifaEjecutiva'
        );
      }
      if (primera !== undefined) {
        this.tarifasPorClase.primera = ValidacionComun.validarMontoPositivo(
          primera,
          'tarifaPrimera'
        );
      }
      super.actualizarPreciosBase({
        precioGuardado: this.tarifasPorClase.economica,
        precioPagado: datos.precioPagado,
      });
    } else {
      const nuevoPrecio = datos.precioGuardado ?? datos.precio;
      if (nuevoPrecio !== undefined) {
        const validado = ValidacionComun.validarMontoPositivo(nuevoPrecio, 'precioGuardado');
        const proporcionEjecutiva =
          this.tarifasPorClase.economica > 0
            ? this.tarifasPorClase.ejecutiva / this.tarifasPorClase.economica
            : 1;
        const proporcionPrimera =
          this.tarifasPorClase.economica > 0
            ? this.tarifasPorClase.primera / this.tarifasPorClase.economica
            : 1;
        this.tarifasPorClase.economica = validado;
        this.tarifasPorClase.ejecutiva = ValidacionComun.redondearMoneda(
          validado * proporcionEjecutiva
        );
        this.tarifasPorClase.primera = ValidacionComun.redondearMoneda(
          validado * proporcionPrimera
        );
      }
      super.actualizarPreciosBase({
        precioGuardado: nuevoPrecio,
        precioPagado: datos.precioPagado,
      });
    }

    const tieneRefPago =
      Object.prototype.hasOwnProperty.call(datos, 'claseReferenciaPago') ||
      Object.prototype.hasOwnProperty.call(datos, 'claseReferencia');
    if (tieneRefPago) {
      const refPago =
        datos.claseReferenciaPago !== undefined ? datos.claseReferenciaPago : datos.claseReferencia;
      this.claseReferenciaPago =
        refPago === null || refPago === undefined
          ? 'economica'
          : validarClaseCabina(refPago, 'claseReferencia');
    }

    if (datos.tarifasPagadasPorClase !== undefined) {
      if (datos.tarifasPagadasPorClase !== null && this.estado !== ESTADOS_OPCION.RESERVADO) {
        throw new ValidationError(
          "Solo se pueden registrar 'tarifasPagadasPorClase' cuando la opción está en estado 'Reservado'"
        );
      }
      this.tarifasPagadasPorClase = validarMapaTarifasPagadas(datos.tarifasPagadasPorClase);
    }

    if (datos.costoPorMaleta !== undefined) {
      this.costoPorMaleta = ValidacionComun.validarMontoNoNegativo(
        datos.costoPorMaleta,
        'costoPorMaleta'
      );
    }
  }

  costoPara(preferencias) {
    const clase = preferencias?.claseCabina || 'economica';
    const maletas = preferencias?.maletas ?? 0;
    const tarifaBase = this.tarifasPorClase[clase] ?? this.tarifasPorClase.economica;

    let tarifaVigente = tarifaBase;
    if (this.estado === ESTADOS_OPCION.RESERVADO) {
      if (this.tarifasPagadasPorClase && this.tarifasPagadasPorClase[clase] !== undefined) {
        tarifaVigente = this.tarifasPagadasPorClase[clase];
      } else {
        const tarifaRef = this.tarifasPorClase[this.claseReferenciaPago] ?? this.precioGuardado;
        tarifaVigente =
          tarifaBase === tarifaRef
            ? this.precioVigente()
            : tarifaBase * (tarifaRef > 0 ? this.precioVigente() / tarifaRef : 1);
      }
    }

    return ValidacionComun.redondearMoneda(tarifaVigente + maletas * this.costoPorMaleta);
  }

  detallesTipo() {
    return {
      tarifasPorClase: { ...this.tarifasPorClase },
      claseReferenciaPago: this.claseReferenciaPago,
      tarifasPagadasPorClase: this.tarifasPagadasPorClase
        ? { ...this.tarifasPagadasPorClase }
        : null,
      costoPorMaleta: this.costoPorMaleta,
      aerolinea: this.aerolinea,
      origen: this.origen,
      destino: this.destino,
    };
  }
}

module.exports = Vuelo;
