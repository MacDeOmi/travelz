const ControlDeAcceso = require('../../domain/viajes/ControlDeAcceso');
const { PreferenciasDelViajero } = require('../../domain/presupuesto/PreferenciasDelViajero');
const CalculadoraDeCostos = require('../../domain/presupuesto/CalculadoraDeCostos');

/**
 * Orquesta los datos de ConsultaDeViaje, ConsultaDeOpciones y Preferencias para calcular costos (TRIP-16, HU-14, HU-16).
 */
class ResumenDePresupuestoService {
  constructor({
    consultaDeViaje,
    consultaDeOpciones,
    preferenciasDelViajeroService,
    calculadoraDeCostos = CalculadoraDeCostos,
  }) {
    this.consultaDeViaje = consultaDeViaje;
    this.consultaDeOpciones = consultaDeOpciones;
    this.preferenciasDelViajeroService = preferenciasDelViajeroService;
    this.calculadoraDeCostos = calculadoraDeCostos;
  }

  async obtenerMiResumen(viajeId, usuarioId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, usuarioId);
    const opciones = await this.consultaDeOpciones.listarSeleccionadasOReservadas(viajeId, usuarioId);
    const preferencias = await this.preferenciasDelViajeroService.obtenerMisPreferencias(
      viajeId,
      usuarioId
    );

    const resumen = this.calculadoraDeCostos.calcularResumenIndividual(
      opciones,
      preferencias,
      viaje.periodo
    );

    return {
      viajeId: viaje.id,
      nombreViaje: viaje.nombre,
      destino: viaje.destino,
      ...resumen,
    };
  }

  async obtenerResumenGrupal(viajeId, solicitanteId) {
    const viaje = await this.consultaDeViaje.obtenerViajeParaIntegrante(viajeId, solicitanteId);
    ControlDeAcceso.verificarPropietario(viaje, solicitanteId);

    const opciones = await this.consultaDeOpciones.listarSeleccionadasOReservadas(
      viajeId,
      solicitanteId
    );
    const preferenciasLista = await this.preferenciasDelViajeroService.listarPreferenciasDelViaje(
      viajeId
    );

    const mapaPreferencias = new Map(
      preferenciasLista.map((pref) => [pref.usuarioId, pref])
    );

    const integrantesConPreferencias = viaje.integrantes.map((integrante) => ({
      integrante,
      preferencias:
        mapaPreferencias.get(integrante.usuarioId) ||
        PreferenciasDelViajero.porDefecto(viajeId, integrante.usuarioId),
    }));

    const resumenGrupal = this.calculadoraDeCostos.calcularResumenGrupal(
      opciones,
      integrantesConPreferencias,
      viaje.periodo
    );

    return {
      viajeId: viaje.id,
      nombreViaje: viaje.nombre,
      destino: viaje.destino,
      ...resumenGrupal,
    };
  }
}

module.exports = ResumenDePresupuestoService;
