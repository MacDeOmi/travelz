/* eslint-disable no-unused-vars */
/**
 * Puerto de envío de invitaciones (DIP: oculta el proveedor de correo concreto).
 */
class EnviadorDeInvitaciones {
  async enviarInvitacion({ emailDestino, nombreViaje, destino, invitadoPor, token, enlace }) {
    throw new Error('Método enviarInvitacion() no implementado');
  }
}

module.exports = EnviadorDeInvitaciones;
