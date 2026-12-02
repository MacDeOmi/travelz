const EnviadorDeInvitaciones = require('../../domain/ports/EnviadorDeInvitaciones');

/**
 * Adaptador local de envío de invitaciones (implementa EnviadorDeInvitaciones).
 * Almacena el registro en memoria y muestra el enlace en consola en desarrollo.
 */
class ConsolaEnviadorDeInvitaciones extends EnviadorDeInvitaciones {
  constructor({ silencioso = false } = {}) {
    super();
    this.silencioso = silencioso;
    this.enviados = [];
  }

  async enviarInvitacion({ emailDestino, nombreViaje, destino, invitadoPor, token, enlace }) {
    const registro = {
      emailDestino,
      nombreViaje,
      destino,
      invitadoPor,
      token,
      enlace,
      enviadoEn: new Date().toISOString(),
    };
    this.enviados.push(registro);

    if (!this.silencioso) {
      console.log(
        `[Correo Simulado] Para: ${emailDestino} | Viaje: ${nombreViaje} (${destino}) | Invita: ${invitadoPor} | Token: ${token} | Enlace: ${enlace}`
      );
    }

    return registro;
  }
}

module.exports = ConsolaEnviadorDeInvitaciones;
