const { ValidationError } = require('../../domain/errors/DomainError');
const { PreferenciasDelViajero } = require('../../domain/presupuesto/PreferenciasDelViajero');

/**
 * Casos de uso de preferencias individuales y tope de presupuesto por viajero (TRIP-15, HU-12).
 */
class PreferenciasDelViajeroService {
  constructor({ consultaDeViaje, repositorioDePreferencias }) {
    this.consultaDeViaje = consultaDeViaje;
    this.repositorioDePreferencias = repositorioDePreferencias;
  }

  async guardarMisPreferencias(viajeId, usuarioId, datos = {}) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);

    const existente = await this.repositorioDePreferencias.buscarPorViajeYUsuario(viajeId, usuarioId);
    if (!existente && datos.presupuestoMaximo === undefined) {
      throw new ValidationError(
        "Debes indicar tu 'presupuestoMaximo' al configurar tus preferencias por primera vez"
      );
    }

    const preferencias = new PreferenciasDelViajero({
      viajeId,
      usuarioId,
      presupuestoMaximo:
        datos.presupuestoMaximo !== undefined
          ? datos.presupuestoMaximo
          : existente.presupuestoMaximo,
      claseCabina:
        datos.claseCabina !== undefined
          ? datos.claseCabina
          : existente?.claseCabina ?? 'economica',
      maletas: datos.maletas !== undefined ? datos.maletas : existente?.maletas ?? 0,
      tipoHabitacion:
        datos.tipoHabitacion !== undefined
          ? datos.tipoHabitacion
          : existente?.tipoHabitacion ?? 'doble',
      configuradas: true,
    });

    await this.repositorioDePreferencias.guardar(preferencias);
    return preferencias;
  }

  async obtenerMisPreferencias(viajeId, usuarioId) {
    await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    const encontradas = await this.repositorioDePreferencias.buscarPorViajeYUsuario(viajeId, usuarioId);
    return encontradas || PreferenciasDelViajero.porDefecto(viajeId, usuarioId);
  }

  async listarPreferenciasDelViaje(viajeId) {
    return this.repositorioDePreferencias.listarPorViaje(viajeId);
  }
}

module.exports = PreferenciasDelViajeroService;
