/* eslint-disable no-unused-vars */
/**
 * Puerto de repositorio de preferencias individuales por viajero y viaje (DIP).
 */
class RepositorioDePreferencias {
  async guardar(preferencias) {
    throw new Error('Método guardar() no implementado');
  }

  async buscarPorViajeYUsuario(viajeId, usuarioId) {
    throw new Error('Método buscarPorViajeYUsuario() no implementado');
  }

  async listarPorViaje(viajeId) {
    throw new Error('Método listarPorViaje() no implementado');
  }
}

module.exports = RepositorioDePreferencias;
