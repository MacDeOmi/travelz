const { TooManyRequestsError } = require('../../domain/errors/DomainError');

/**
 * Limitador de peticiones por IP en ventana fija con limpieza perezosa y cota máxima en memoria.
 */
function crearRateLimiter({
  ventanaMs = 15 * 60 * 1000,
  maxPeticiones = 40,
  maxEntradas = 5000,
  mensaje = 'Demasiadas peticiones desde esta IP, intenta de nuevo más tarde',
} = {}) {
  const registros = new Map();

  function depurarRegistros(ahora) {
    for (const [k, v] of registros.entries()) {
      if (v.expiraEn <= ahora) {
        registros.delete(k);
      }
    }
    while (registros.size >= maxEntradas) {
      const claveMasAntigua = registros.keys().next().value;
      if (claveMasAntigua === undefined) break;
      registros.delete(claveMasAntigua);
    }
  }

  return (req, res, next) => {
    const ahora = Date.now();
    const clave = req.ip || req.socket?.remoteAddress || 'desconocido';

    let entrada = registros.get(clave);
    if (entrada && entrada.expiraEn <= ahora) {
      registros.delete(clave);
      entrada = undefined;
    }

    if (!entrada) {
      if (registros.size >= maxEntradas) {
        depurarRegistros(ahora);
      }
      entrada = { conteo: 0, expiraEn: ahora + ventanaMs };
      registros.set(clave, entrada);
    }

    entrada.conteo += 1;
    const restantes = Math.max(0, maxPeticiones - entrada.conteo);
    res.setHeader('X-RateLimit-Limit', String(maxPeticiones));
    res.setHeader('X-RateLimit-Remaining', String(restantes));

    if (entrada.conteo > maxPeticiones) {
      const segundosEspera = Math.max(1, Math.ceil((entrada.expiraEn - ahora) / 1000));
      res.setHeader('Retry-After', String(segundosEspera));
      return next(new TooManyRequestsError(mensaje));
    }

    return next();
  };
}

module.exports = crearRateLimiter;
