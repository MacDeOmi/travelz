/* eslint-disable no-unused-vars */
/**
 * Puerto para hash y verificación segura de contraseñas (DIP).
 */
class CifradorDeContrasenas {
  async hashear(textoPlano) {
    throw new Error('Método hashear() no implementado');
  }

  async comparar(textoPlano, hash) {
    throw new Error('Método comparar() no implementado');
  }
}

module.exports = CifradorDeContrasenas;
