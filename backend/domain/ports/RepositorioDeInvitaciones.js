/* eslint-disable no-unused-vars */
/**
 * Puerto de repositorio de invitaciones de viaje (DIP).
 */
class RepositorioDeInvitaciones {
  async crear(invitacion) {
    throw new Error('Método crear() no implementado');
  }

  async buscarPorId(id) {
    throw new Error('Método buscarPorId() no implementado');
  }

  async buscarPorToken(token) {
    throw new Error('Método buscarPorToken() no implementado');
  }

  async listarPorViaje(viajeId) {
    throw new Error('Método listarPorViaje() no implementado');
  }

  async actualizar(invitacion) {
    throw new Error('Método actualizar() no implementado');
  }

  async consumirNominalAtomica(id, usuarioId, ahoraISO) {
    throw new Error('Método consumirNominalAtomica() no implementado');
  }
}

module.exports = RepositorioDeInvitaciones;
