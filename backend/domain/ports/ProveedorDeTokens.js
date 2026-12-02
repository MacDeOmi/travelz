/* eslint-disable no-unused-vars */
/**
 * Puerto para generación y verificación de tokens de sesión (DIP).
 */
class ProveedorDeTokens {
  generar(payload) {
    throw new Error('Método generar() no implementado');
  }

  verificar(token) {
    throw new Error('Método verificar() no implementado');
  }
}

module.exports = ProveedorDeTokens;
