/* eslint-disable no-unused-vars */
/**
 * Interfaz segregada de solo lectura de opciones para el módulo de Presupuesto (ISP).
 */
class ConsultaDeOpciones {
  async listarSeleccionadasOReservadas(viajeId, usuarioId) {
    throw new Error('Método listarSeleccionadasOReservadas() no implementado');
  }
}

function crearConsultaDeOpciones(catalogoDeOpcionesService) {
  return Object.freeze({
    listarSeleccionadasOReservadas: (viajeId, usuarioId) =>
      catalogoDeOpcionesService.listarSeleccionadasOReservadas(viajeId, usuarioId),
  });
}

module.exports = { ConsultaDeOpciones, crearConsultaDeOpciones };
