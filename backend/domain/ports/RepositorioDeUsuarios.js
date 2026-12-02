/* eslint-disable no-unused-vars */
/**
 * Puerto de repositorio de usuarios (DIP).
 */
class RepositorioDeUsuarios {
  async guardar(usuario) {
    throw new Error('Método guardar() no implementado');
  }

  async actualizar(usuario) {
    throw new Error('Método actualizar() no implementado');
  }

  async buscarPorId(id) {
    throw new Error('Método buscarPorId() no implementado');
  }

  async buscarPorEmail(email) {
    throw new Error('Método buscarPorEmail() no implementado');
  }
}

module.exports = RepositorioDeUsuarios;
