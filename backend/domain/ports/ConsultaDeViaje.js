/* eslint-disable no-unused-vars */
/**
 * Interfaz segregada de solo lectura de viajes (ISP).
 * Utilizada por Opciones, Invitaciones y Presupuesto sin depender de administración.
 */
class ConsultaDeViaje {
  async obtenerViajeParaIntegrante(viajeId, usuarioId) {
    throw new Error('Método obtenerViajeParaIntegrante() no implementado');
  }

  async obtenerPeriodoDelViaje(viajeId, usuarioId) {
    throw new Error('Método obtenerPeriodoDelViaje() no implementado');
  }

  async obtenerResumenPublicoViaje(viajeId) {
    throw new Error('Método obtenerResumenPublicoViaje() no implementado');
  }
}

function crearConsultaDeViaje(gestionDeViajesService) {
  return Object.freeze({
    obtenerViajeParaIntegrante: (viajeId, usuarioId) =>
      gestionDeViajesService.obtenerViajeParaIntegrante(viajeId, usuarioId),
    obtenerPeriodoDelViaje: (viajeId, usuarioId) =>
      gestionDeViajesService.obtenerPeriodoDelViaje(viajeId, usuarioId),
    obtenerResumenPublicoViaje: (viajeId) =>
      gestionDeViajesService.obtenerResumenPublicoViaje(viajeId),
  });
}

module.exports = { ConsultaDeViaje, crearConsultaDeViaje };
