/* eslint-disable no-unused-vars */
/**
 * Interfaz segregada de administración de integrantes del viaje (ISP).
 * Utilizada exclusivamente por el módulo de Integrantes e Invitaciones.
 */
class AdministracionDeViaje {
  async agregarIntegranteInterno(viajeId, usuarioId, rol) {
    throw new Error('Método agregarIntegranteInterno() no implementado');
  }

  async removerIntegranteInterno(viajeId, usuarioId) {
    throw new Error('Método removerIntegranteInterno() no implementado');
  }
}

function crearAdministracionDeViaje(gestionDeViajesService) {
  return Object.freeze({
    agregarIntegranteInterno: (viajeId, usuarioId, rol) =>
      gestionDeViajesService.agregarIntegranteInterno(viajeId, usuarioId, rol),
    removerIntegranteInterno: (viajeId, usuarioId) =>
      gestionDeViajesService.removerIntegranteInterno(viajeId, usuarioId),
  });
}

module.exports = { AdministracionDeViaje, crearAdministracionDeViaje };
