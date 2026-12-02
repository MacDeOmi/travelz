const { randomUUID } = require('node:crypto');
const { ConflictError, NotFoundError, ValidationError } = require('../../domain/errors/DomainError');
const Viaje = require('../../domain/viajes/Viaje');
const { Integrante, ROLES_VIAJE } = require('../../domain/viajes/Integrante');
const ControlDeAcceso = require('../../domain/viajes/ControlDeAcceso');

/**
 * Casos de uso de creación, consulta, edición y eliminación de viajes (TRIP-7, TRIP-9, HU-07).
 * Expone operaciones para segregar ConsultaDeViaje y AdministracionDeViaje (ISP).
 */
class GestionDeViajesService {
  constructor({ repositorioDeViajes, reloj = () => new Date() }) {
    this.repositorioDeViajes = repositorioDeViajes;
    this.reloj = reloj;
  }

  async crearViaje(usuarioId, { nombre, destino, fechaInicio, fechaFin, descripcion = null }) {
    const viajeId = randomUUID();
    const propietario = new Integrante({
      viajeId,
      usuarioId,
      rol: ROLES_VIAJE.PROPIETARIO,
    });

    const viaje = new Viaje({
      id: viajeId,
      nombre,
      destino,
      fechaInicio,
      fechaFin,
      descripcion,
      creadoPor: usuarioId,
      integrantes: [propietario],
    });
    viaje.periodo.validarNoEnElPasado(this.reloj());

    await this.repositorioDeViajes.crearConPropietario(viaje, propietario);
    return this.repositorioDeViajes.buscarPorId(viajeId);
  }

  async listarMisViajes(usuarioId) {
    return this.repositorioDeViajes.listarPorUsuario(usuarioId);
  }

  async obtenerViajeParaIntegrante(viajeId, usuarioId) {
    const viaje = await this.repositorioDeViajes.buscarPorId(viajeId);
    if (!viaje) {
      throw new NotFoundError('Viaje no encontrado');
    }
    ControlDeAcceso.verificarIntegrante(viaje, usuarioId);
    return viaje;
  }

  async obtenerPeriodoDelViaje(viajeId, usuarioId) {
    const viaje = await this.obtenerViajeParaIntegrante(viajeId, usuarioId);
    return viaje.periodo;
  }

  async obtenerResumenPublicoViaje(viajeId) {
    const viaje = await this.repositorioDeViajes.buscarPorId(viajeId);
    if (!viaje) {
      throw new NotFoundError('Viaje no encontrado');
    }
    return {
      id: viaje.id,
      nombre: viaje.nombre,
      destino: viaje.destino,
      fechaInicio: viaje.periodo.fechaInicio,
      fechaFin: viaje.periodo.fechaFin,
      dias: viaje.periodo.dias,
      noches: viaje.periodo.noches,
    };
  }

  async editarViaje(viajeId, usuarioId, { nombre, destino, fechaInicio, fechaFin, descripcion } = {}) {
    if (
      nombre === undefined &&
      destino === undefined &&
      fechaInicio === undefined &&
      fechaFin === undefined &&
      descripcion === undefined
    ) {
      throw new ValidationError('Debes indicar al menos un campo para editar el viaje');
    }

    const viaje = await this.repositorioDeViajes.buscarPorId(viajeId);
    if (!viaje) {
      throw new NotFoundError('Viaje no encontrado');
    }

    ControlDeAcceso.verificarPropietario(viaje, usuarioId);
    viaje.actualizarDatos({ nombre, destino, fechaInicio, fechaFin, descripcion });
    if (fechaInicio !== undefined) {
      viaje.periodo.validarNoEnElPasado(this.reloj());
    }
    await this.repositorioDeViajes.actualizar(viaje);
    return this.repositorioDeViajes.buscarPorId(viajeId);
  }

  async eliminarViaje(viajeId, usuarioId) {
    const viaje = await this.repositorioDeViajes.buscarPorId(viajeId);
    if (!viaje) {
      throw new NotFoundError('Viaje no encontrado');
    }

    ControlDeAcceso.verificarPropietario(viaje, usuarioId);
    await this.repositorioDeViajes.eliminar(viajeId);
    return { id: viajeId, eliminado: true };
  }

  async agregarIntegranteInterno(viajeId, usuarioId, rol = ROLES_VIAJE.VIAJERO) {
    const viaje = await this.repositorioDeViajes.buscarPorId(viajeId);
    if (!viaje) {
      throw new NotFoundError('Viaje no encontrado');
    }

    if (viaje.esIntegrante(usuarioId)) {
      throw new ConflictError('Ya formas parte de este viaje');
    }

    const integrante = new Integrante({ viajeId, usuarioId, rol });
    await this.repositorioDeViajes.agregarIntegrante(integrante);
    return this.repositorioDeViajes.buscarPorId(viajeId);
  }

  async removerIntegranteInterno(viajeId, usuarioId) {
    await this.repositorioDeViajes.removerIntegrante(viajeId, usuarioId);
  }
}

module.exports = GestionDeViajesService;
