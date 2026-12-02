const { UnauthorizedError } = require('../../domain/errors/DomainError');
const asyncHandler = require('./asyncHandler');

function crearAuthMiddleware({ proveedorDeTokens, repositorioDeUsuarios }) {
  return asyncHandler(async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
      throw new UnauthorizedError('Acceso no autorizado: debes enviar un token Bearer');
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      throw new UnauthorizedError('Acceso no autorizado: token vacío');
    }

    const payload = proveedorDeTokens.verificar(token);
    const usuario = await repositorioDeUsuarios.buscarPorId(payload.id);
    if (!usuario) {
      throw new UnauthorizedError('Acceso no autorizado: usuario no encontrado');
    }

    if ((payload.tv ?? 0) !== usuario.tokenVersion) {
      throw new UnauthorizedError('Acceso no autorizado: la sesión fue cerrada, inicia sesión nuevamente');
    }

    // La identidad confiable proviene exclusivamente del token verificado, nunca del body.
    req.user = usuario.toPublicJSON();
    next();
  });
}

module.exports = crearAuthMiddleware;
