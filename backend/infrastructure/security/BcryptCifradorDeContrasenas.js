const bcrypt = require('bcrypt');
const CifradorDeContrasenas = require('../../domain/ports/CifradorDeContrasenas');

class BcryptCifradorDeContrasenas extends CifradorDeContrasenas {
  constructor(saltRounds = 10) {
    super();
    this.saltRounds = saltRounds;
  }

  async hashear(textoPlano) {
    const salt = await bcrypt.genSalt(this.saltRounds);
    return bcrypt.hash(textoPlano, salt);
  }

  async comparar(textoPlano, hash) {
    return bcrypt.compare(textoPlano, hash);
  }
}

module.exports = BcryptCifradorDeContrasenas;
