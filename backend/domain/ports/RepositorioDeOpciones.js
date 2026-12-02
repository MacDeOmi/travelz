/* eslint-disable no-unused-vars */
/**
 * Puerto de repositorio de opciones de viaje (DIP).
 */
class RepositorioDeOpciones {
  async crear(opcion) {
    throw new Error('Método crear() no implementado');
  }

  async buscarPorId(opcionId) {
    throw new Error('Método buscarPorId() no implementado');
  }

  async listarPorViaje(viajeId, filtros = {}) {
    throw new Error('Método listarPorViaje() no implementado');
  }

  async actualizar(opcion) {
    throw new Error('Método actualizar() no implementado');
  }

  async eliminar(opcionId) {
    throw new Error('Método eliminar() no implementado');
  }
}

module.exports = RepositorioDeOpciones;
