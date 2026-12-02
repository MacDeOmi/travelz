const { ValidationError } = require('../errors/DomainError');
const ValidacionComun = require('../shared/ValidacionComun');
const { TIPOS_HABITACION } = require('../presupuesto/PreferenciasDelViajero');
const { ESTADOS_OPCION } = require('./CicloDeEstados');
const OpcionDeViaje = require('./OpcionDeViaje');

const OCUPANTES_DEFAULT = Object.freeze({
  sencilla: 1,
  doble: 2,
  compartida: 4,
});

const MODALIDADES_PRECIO_HOSPEDAJE = Object.freeze(['por_noche', 'total_estancia']);

function validarTipoHabitacion(tipoHab, campo = 'tipoHabitacionReferencia') {
  const normalizada = typeof tipoHab === 'string' ? tipoHab.trim().toLowerCase() : '';
  if (!TIPOS_HABITACION.includes(normalizada)) {
    throw new ValidationError(
      `El campo '${campo}' no es válido ('${tipoHab}'). Valores permitidos: ${TIPOS_HABITACION.join(', ')}`
    );
  }
  return normalizada;
}

function validarModalidadPrecio(modalidad) {
  const normalizada = typeof modalidad === 'string' ? modalidad.trim().toLowerCase() : '';
  if (!MODALIDADES_PRECIO_HOSPEDAJE.includes(normalizada)) {
    throw new ValidationError(
      `La modalidad 'modalidadPrecioPagado' no es válida ('${modalidad}'). Valores permitidos: ${MODALIDADES_PRECIO_HOSPEDAJE.join(', ')}`
    );
  }
  return normalizada;
}

function validarMapaTarifasPagadas(mapa) {
  if (mapa === null) return null;
  if (typeof mapa !== 'object' || Array.isArray(mapa)) {
    throw new ValidationError('tarifasPagadasPorHabitacion debe ser un objeto con tipos válidos');
  }
  const resultado = {};
  for (const [clave, valor] of Object.entries(mapa)) {
    const hab = validarTipoHabitacion(clave, 'tarifasPagadasPorHabitacion');
    if (valor !== undefined && valor !== null && valor !== '') {
      resultado[hab] = ValidacionComun.validarMontoPositivo(valor, `tarifaPagada_${hab}`);
    }
  }
  return Object.keys(resultado).length > 0 ? resultado : null;
}

/**
 * Subtipo Hospedaje: calcula (tarifaPorNocheDeHabitacion * noches) / ocupantes.
 * Soporta precioPagado en modalidad 'por_noche' (default) o 'total_estancia'.
 */
class Hospedaje extends OpcionDeViaje {
  constructor(datos) {
    const precioUnico = datos.precioPorNoche ?? datos.precio ?? datos.precioGuardado;
    const tarifaSencilla = datos.tarifasPorHabitacion?.sencilla ?? precioUnico;
    const base = ValidacionComun.validarMontoPositivo(tarifaSencilla, 'precioPorNoche');

    if (
      datos.tarifasPorHabitacion?.sencilla !== undefined &&
      datos.precioGuardado !== undefined &&
      ValidacionComun.validarMontoPositivo(datos.precioGuardado, 'precioGuardado') !== base
    ) {
      throw new ValidationError('precioGuardado no coincide con tarifasPorHabitacion.sencilla');
    }

    super({
      ...datos,
      tipo: 'hospedaje',
      precioGuardado: base,
    });

    const tarifas = datos.tarifasPorHabitacion || {};
    this.tarifasPorHabitacion = {
      sencilla: base,
      doble:
        tarifas.doble !== undefined && tarifas.doble !== null
          ? ValidacionComun.validarMontoPositivo(tarifas.doble, 'tarifaDoble')
          : base,
      compartida:
        tarifas.compartida !== undefined && tarifas.compartida !== null
          ? ValidacionComun.validarMontoPositivo(tarifas.compartida, 'tarifaCompartida')
          : base,
    };

    const refHab = datos.habitacionReferenciaPago ?? datos.tipoHabitacionReferencia;
    this.habitacionReferenciaPago =
      refHab !== undefined && refHab !== null
        ? validarTipoHabitacion(refHab, 'habitacionReferenciaPago')
        : 'sencilla';

    this.modalidadPrecioPagado =
      datos.modalidadPrecioPagado !== undefined && datos.modalidadPrecioPagado !== null
        ? validarModalidadPrecio(datos.modalidadPrecioPagado)
        : 'por_noche';

    const tarifasPagadas =
      datos.tarifasPagadasPorHabitacion !== undefined && datos.tarifasPagadasPorHabitacion !== null
        ? validarMapaTarifasPagadas(datos.tarifasPagadasPorHabitacion)
        : null;
    if (tarifasPagadas && this.estado !== ESTADOS_OPCION.RESERVADO) {
      throw new ValidationError(
        "Solo se pueden registrar 'tarifasPagadasPorHabitacion' cuando la opción está en estado 'Reservado'"
      );
    }
    this.tarifasPagadasPorHabitacion = tarifasPagadas;

    const ocupantesCustom = datos.ocupantesPorHabitacion || {};
    const ocupanteUnico =
      datos.ocupantes !== undefined && datos.ocupantes !== null
        ? ValidacionComun.validarEnteroPositivo(datos.ocupantes, 'ocupantes')
        : null;

    this.ocupantesPorHabitacion = {
      sencilla:
        ocupantesCustom.sencilla !== undefined
          ? ValidacionComun.validarEnteroPositivo(ocupantesCustom.sencilla, 'ocupantesSencilla')
          : ocupanteUnico ?? OCUPANTES_DEFAULT.sencilla,
      doble:
        ocupantesCustom.doble !== undefined
          ? ValidacionComun.validarEnteroPositivo(ocupantesCustom.doble, 'ocupantesDoble')
          : ocupanteUnico ?? OCUPANTES_DEFAULT.doble,
      compartida:
        ocupantesCustom.compartida !== undefined
          ? ValidacionComun.validarEnteroPositivo(ocupantesCustom.compartida, 'ocupantesCompartida')
          : ocupanteUnico ?? OCUPANTES_DEFAULT.compartida,
    };

    this.zona = ValidacionComun.validarTextoOpcional(datos.zona, 'zona', { max: 120 });
  }

  aplicarDetallesReserva(opcionesReserva = {}) {
    if (
      opcionesReserva.tipoHabitacionReferencia !== undefined &&
      opcionesReserva.tipoHabitacionReferencia !== null
    ) {
      this.habitacionReferenciaPago = validarTipoHabitacion(
        opcionesReserva.tipoHabitacionReferencia,
        'tipoHabitacionReferencia'
      );
    }
    if (
      opcionesReserva.modalidadPrecioPagado !== undefined &&
      opcionesReserva.modalidadPrecioPagado !== null
    ) {
      this.modalidadPrecioPagado = validarModalidadPrecio(opcionesReserva.modalidadPrecioPagado);
    }
    if (opcionesReserva.tarifasPagadasPorHabitacion !== undefined) {
      this.tarifasPagadasPorHabitacion = validarMapaTarifasPagadas(
        opcionesReserva.tarifasPagadasPorHabitacion
      );
    }
  }

  limpiarDetallesReserva() {
    this.habitacionReferenciaPago = 'sencilla';
    this.tarifasPagadasPorHabitacion = null;
    this.modalidadPrecioPagado = 'por_noche';
  }

  actualizarPrecios(datos = {}) {
    if (datos.tarifasPorHabitacion) {
      const { sencilla, doble, compartida } = datos.tarifasPorHabitacion;
      if (sencilla !== undefined) {
        this.tarifasPorHabitacion.sencilla = ValidacionComun.validarMontoPositivo(
          sencilla,
          'tarifaSencilla'
        );
      }
      if (doble !== undefined) {
        this.tarifasPorHabitacion.doble = ValidacionComun.validarMontoPositivo(doble, 'tarifaDoble');
      }
      if (compartida !== undefined) {
        this.tarifasPorHabitacion.compartida = ValidacionComun.validarMontoPositivo(
          compartida,
          'tarifaCompartida'
        );
      }
      super.actualizarPreciosBase({
        precioGuardado: this.tarifasPorHabitacion.sencilla,
        precioPagado: datos.precioPagado,
      });
    } else {
      const nuevoPrecio = datos.precioPorNoche ?? datos.precioGuardado ?? datos.precio;
      if (nuevoPrecio !== undefined) {
        const validado = ValidacionComun.validarMontoPositivo(nuevoPrecio, 'precioPorNoche');
        const propDoble =
          this.tarifasPorHabitacion.sencilla > 0
            ? this.tarifasPorHabitacion.doble / this.tarifasPorHabitacion.sencilla
            : 1;
        const propCompartida =
          this.tarifasPorHabitacion.sencilla > 0
            ? this.tarifasPorHabitacion.compartida / this.tarifasPorHabitacion.sencilla
            : 1;
        this.tarifasPorHabitacion.sencilla = validado;
        this.tarifasPorHabitacion.doble = ValidacionComun.redondearMoneda(validado * propDoble);
        this.tarifasPorHabitacion.compartida = ValidacionComun.redondearMoneda(
          validado * propCompartida
        );
      }
      super.actualizarPreciosBase({
        precioGuardado: nuevoPrecio,
        precioPagado: datos.precioPagado,
      });
    }

    const tieneRefHab =
      Object.prototype.hasOwnProperty.call(datos, 'habitacionReferenciaPago') ||
      Object.prototype.hasOwnProperty.call(datos, 'tipoHabitacionReferencia');
    if (tieneRefHab) {
      const refHab =
        datos.habitacionReferenciaPago !== undefined
          ? datos.habitacionReferenciaPago
          : datos.tipoHabitacionReferencia;
      this.habitacionReferenciaPago =
        refHab === null || refHab === undefined
          ? 'sencilla'
          : validarTipoHabitacion(refHab, 'tipoHabitacionReferencia');
    }

    if (Object.prototype.hasOwnProperty.call(datos, 'modalidadPrecioPagado')) {
      this.modalidadPrecioPagado =
        datos.modalidadPrecioPagado === null || datos.modalidadPrecioPagado === undefined
          ? 'por_noche'
          : validarModalidadPrecio(datos.modalidadPrecioPagado);
    }

    if (datos.tarifasPagadasPorHabitacion !== undefined) {
      if (datos.tarifasPagadasPorHabitacion !== null && this.estado !== ESTADOS_OPCION.RESERVADO) {
        throw new ValidationError(
          "Solo se pueden registrar 'tarifasPagadasPorHabitacion' cuando la opción está en estado 'Reservado'"
        );
      }
      this.tarifasPagadasPorHabitacion = validarMapaTarifasPagadas(
        datos.tarifasPagadasPorHabitacion
      );
    }

    if (datos.ocupantes !== undefined && datos.ocupantes !== null) {
      const ocupanteUnico = ValidacionComun.validarEnteroPositivo(datos.ocupantes, 'ocupantes');
      this.ocupantesPorHabitacion = {
        sencilla: ocupanteUnico,
        doble: ocupanteUnico,
        compartida: ocupanteUnico,
      };
    }

    if (datos.ocupantesPorHabitacion) {
      for (const clave of TIPOS_HABITACION) {
        if (datos.ocupantesPorHabitacion[clave] !== undefined) {
          this.ocupantesPorHabitacion[clave] = ValidacionComun.validarEnteroPositivo(
            datos.ocupantesPorHabitacion[clave],
            `ocupantes_${clave}`
          );
        }
      }
    }
  }

  costoPara(preferencias, periodo) {
    const tipoHab = preferencias?.tipoHabitacion || 'doble';
    const noches = periodo ? periodo.noches : 0;
    if (noches <= 0) {
      return 0;
    }

    const ocupantes = this.ocupantesPorHabitacion[tipoHab] ?? 1;
    const tarifaNocheBase = this.tarifasPorHabitacion[tipoHab] ?? this.tarifasPorHabitacion.doble;

    if (this.estado !== ESTADOS_OPCION.RESERVADO) {
      return ValidacionComun.redondearMoneda((tarifaNocheBase * noches) / ocupantes);
    }

    if (
      this.tarifasPagadasPorHabitacion &&
      this.tarifasPagadasPorHabitacion[tipoHab] !== undefined
    ) {
      const tarifaPagada = this.tarifasPagadasPorHabitacion[tipoHab];
      const totalHabitacion =
        this.modalidadPrecioPagado === 'total_estancia' ? tarifaPagada : tarifaPagada * noches;
      return ValidacionComun.redondearMoneda(totalHabitacion / ocupantes);
    }

    const tarifaRef =
      this.tarifasPorHabitacion[this.habitacionReferenciaPago] ?? this.precioGuardado;

    if (this.modalidadPrecioPagado === 'total_estancia') {
      const totalHabitacion =
        tarifaNocheBase === tarifaRef
          ? this.precioVigente()
          : this.precioVigente() * (tarifaRef > 0 ? tarifaNocheBase / tarifaRef : 1);
      return ValidacionComun.redondearMoneda(totalHabitacion / ocupantes);
    }

    const tarifaNocheVigente =
      tarifaNocheBase === tarifaRef
        ? this.precioVigente()
        : tarifaNocheBase * (tarifaRef > 0 ? this.precioVigente() / tarifaRef : 1);

    return ValidacionComun.redondearMoneda((tarifaNocheVigente * noches) / ocupantes);
  }

  detallesTipo() {
    return {
      unidadPrecioGuardado: 'por_noche',
      tarifasPorHabitacion: { ...this.tarifasPorHabitacion },
      habitacionReferenciaPago: this.habitacionReferenciaPago,
      modalidadPrecioPagado: this.modalidadPrecioPagado,
      tarifasPagadasPorHabitacion: this.tarifasPagadasPorHabitacion
        ? { ...this.tarifasPagadasPorHabitacion }
        : null,
      ocupantesPorHabitacion: { ...this.ocupantesPorHabitacion },
      zona: this.zona,
    };
  }
}

module.exports = Hospedaje;
