const jwt = require('jsonwebtoken');
const ProveedorDeTokens = require('../../domain/ports/ProveedorDeTokens');
const { UnauthorizedError } = require('../../domain/errors/DomainError');

class JwtProveedorDeTokens extends ProveedorDeTokens {
  constructor({ secret, expiresIn = '30d' }) {
    super();
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  generar(payload) {
    return jwt.sign(payload, this.secret, {
      algorithm: 'HS256',
      expiresIn: this.expiresIn,
    });
  }

  verificar(token) {
    try {
      return jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedError('Token de sesión inválido o expirado');
    }
  }
}

module.exports = JwtProveedorDeTokens;
