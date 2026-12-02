const { randomUUID } = require('node:crypto');
const { NotFoundError, ValidationError } = require('../../domain/errors/DomainError');
const ControlDeAcceso = require('../../domain/viajes/ControlDeAcceso');
const OpcionFactory = require('../../domain/opciones/OpcionFactory');
const {
  CicloDeEstados,
  ESTADOS_OPCION,
  ESTADOS_COMPUTABLES_PRESUPUESTO,
} = require('../../domain/opciones/CicloDeEstados');

const CAMPOS_PRECIO_VALIDOS = [
  'precio',
  'precioGuardado',
  'precioPagado',
  'precioPorNoche',
  'costoPorPersona',
  'costoPorMaleta',
  'ocupantes',
  'tarifasPorClase',
  'tarifasPorHabitacion',
  'ocupantesPorHabitacion',
  'tarifasPagadasPorClase',
  'tarifasPagadasPorHabitacion',
  'claseReferencia',
  'tipoHabitacionReferencia',
  'modalidadPrecioPagado',
];

/**
 * Casos de uso del catálogo manual de opciones y su ciclo de estados (TRIP-10..13, HU-08..10, HU-15).
 */
class CatalogoDeOpcionesService {
  constructor({ consultaDeViaje, repositorioDeOpciones }) {
    this.consultaDeViaje = consultaDeViaje;
    this.repositorioDeOpciones = repositorioDeOpciones;
  }

  async #buscarOpcionEnViaje(viajeId, opcionId) {
    const opcion = await this.repositorioDeOpciones.buscarPorId(opcionId);
    if (!opcion || opcion.viajeId !== viajeId) {
      throw new NotFoundError('Opción de viaje no encontrada');
    }
    return opcion;
  }

  async registrarOpcion(viajeId, usuarioId, datos) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);

    const opcion = OpcionFactory.crear(datos?.tipo, {
      ...datos,
      id: randomUUID(),
      viajeId,
      estado: datos?.estado ?? ESTADOS_OPCION.IDEA,
      creadoPor: usuarioId,
    });

    await this.repositorioDeOpciones.crear(opcion);
    return opcion;
  }

  async listarOpciones(viajeId, usuarioId, filtros = {}) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);

    const filtroNormalizado = {};
    if (filtros.tipo !== undefined && filtros.tipo !== null && String(filtros.tipo).trim() !== '') {
      const tipoLimpio = String(filtros.tipo).trim().toLowerCase();
      if (!OpcionFactory.tiposSoportados().includes(tipoLimpio)) {
        throw new ValidationError(
          `Filtro de tipo no válido '${filtros.tipo}'. Tipos permitidos: ${OpcionFactory.tiposSoportados().join(', ')}`
        );
      }
      filtroNormalizado.tipo = tipoLimpio;
    }

    if (
      filtros.estado !== undefined &&
      filtros.estado !== null &&
      String(filtros.estado).trim() !== ''
    ) {
      filtroNormalizado.estado = CicloDeEstados.normalizarEstado(filtros.estado);
    }

    return this.repositorioDeOpciones.listarPorViaje(viajeId, filtroNormalizado);
  }

  async listarSeleccionadasOReservadas(viajeId, usuarioId) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    return this.repositorioDeOpciones.listarPorViaje(viajeId, {
      estados: ESTADOS_COMPUTABLES_PRESUPUESTO,
    });
  }

  async obtenerOpcion(viajeId, opcionId, usuarioId) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    return this.#buscarOpcionEnViaje(viajeId, opcionId);
  }

  async cambiarEstadoOpcion(
    viajeId,
    opcionId,
    usuarioId,
    {
      estado,
      precioPagado = null,
      claseReferencia,
      tipoHabitacionReferencia,
      modalidadPrecioPagado,
      tarifasPagadasPorClase,
      tarifasPagadasPorHabitacion,
    } = {}
  ) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    const opcion = await this.#buscarOpcionEnViaje(viajeId, opcionId);
    ControlDeAcceso.verificarAutoriaOPropietarioOpcion(viaje, opcion, usuarioId);

    opcion.cambiarEstado(estado, precioPagado, {
      claseReferencia,
      tipoHabitacionReferencia,
      modalidadPrecioPagado,
      tarifasPagadasPorClase,
      tarifasPagadasPorHabitacion,
    });
    await this.repositorioDeOpciones.actualizar(opcion);
    return opcion;
  }

  async actualizarPreciosOpcion(viajeId, opcionId, usuarioId, datosPrecio = {}) {
    const tieneCampoPrecio = CAMPOS_PRECIO_VALIDOS.some(
      (campo) => datosPrecio[campo] !== undefined
    );
    if (!tieneCampoPrecio) {
      throw new ValidationError('Debes enviar al menos un campo de precio para actualizar');
    }

    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    const opcion = await this.#buscarOpcionEnViaje(viajeId, opcionId);
    ControlDeAcceso.verificarAutoriaOPropietarioOpcion(viaje, opcion, usuarioId);

    opcion.actualizarPrecios(datosPrecio);
    await this.repositorioDeOpciones.actualizar(opcion);
    return opcion;
  }

  async eliminarOpcion(viajeId, opcionId, usuarioId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    const opcion = await this.#buscarOpcionEnViaje(viajeId, opcionId);
    ControlDeAcceso.verificarAutoriaOPropietarioOpcion(viaje, opcion, usuarioId);
    await this.repositorioDeOpciones.eliminar(opcion.id);
    return { id: opcion.id, eliminado: true };
  }
}

module.exports = CatalogoDeOpcionesService;
