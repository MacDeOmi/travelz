/* eslint-disable no-unused-vars */
/**
 * Puerto de repositorio de viajes e integrantes (DIP).
 */
class RepositorioDeViajes {
  async crearConPropietario(viaje, integrantePropietario) {
    throw new Error('Método crearConPropietario() no implementado');
  }

  async buscarPorId(viajeId) {
    throw new Error('Método buscarPorId() no implementado');
  }

  async listarPorUsuario(usuarioId) {
    throw new Error('Método listarPorUsuario() no implementado');
  }

  async actualizar(viaje) {
    throw new Error('Método actualizar() no implementado');
  }

  async eliminar(viajeId) {
    throw new Error('Método eliminar() no implementado');
  }

  async agregarIntegrante(integrante) {
    throw new Error('Método agregarIntegrante() no implementado');
  }

  async removerIntegrante(viajeId, usuarioId) {
    throw new Error('Método removerIntegrante() no implementado');
  }
}

module.exports = RepositorioDeViajes;
