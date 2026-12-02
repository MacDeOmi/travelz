const { DomainError } = require('../../domain/errors/DomainError');

/**
 * Middleware centralizado de errores HTTP (HU-23: nunca expone stack traces al cliente).
 */
function crearErrorMiddleware({ nodeEnv = 'development' } = {}) {
  // eslint-disable-next-line no-unused-vars
  return (err, _req, res, _next) => {
    if (err instanceof DomainError) {
      return res.status(err.statusCode).json({
        ok: false,
        codigo: err.codigo,
        mensaje: err.message,
        ...(err.detalles ? { detalles: err.detalles } : {}),
      });
    }

    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        ok: false,
        codigo: 'JSON_INVALIDO',
        mensaje: 'El cuerpo JSON de la petición está mal formado',
      });
    }

    if (nodeEnv !== 'test') {
      console.error('[Error Interno Travelz]:', err);
    }

    return res.status(500).json({
      ok: false,
      codigo: 'ERROR_INTERNO',
      mensaje: 'Ocurrió un error interno inesperado en el servidor',
    });
  };
}

module.exports = crearErrorMiddleware;
