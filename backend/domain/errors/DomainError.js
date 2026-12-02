class DomainError extends Error {
  /**
   * Error base de reglas de negocio para aislar el dominio de códigos HTTP externos.
   */
  constructor(message, statusCode = 400, codigo = 'ERROR_DOMINIO', detalles = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

class ValidationError extends DomainError {
  constructor(message, detalles = null) {
    super(message, 400, 'DATOS_INVALIDOS', detalles);
  }
}

class UnauthorizedError extends DomainError {
  constructor(message = 'Acceso no autorizado') {
    super(message, 401, 'NO_AUTENTICADO');
  }
}

class ForbiddenError extends DomainError {
  constructor(message = 'No tienes permisos para realizar esta acción') {
    super(message, 403, 'ACCESO_DENEGADO');
  }
}

class NotFoundError extends DomainError {
  constructor(message = 'Recurso no encontrado') {
    super(message, 404, 'NO_ENCONTRADO');
  }
}

class ConflictError extends DomainError {
  constructor(message = 'Conflicto con el estado actual del recurso') {
    super(message, 409, 'CONFLICTO');
  }
}

class TooManyRequestsError extends DomainError {
  constructor(message = 'Demasiadas peticiones, intenta de nuevo más tarde') {
    super(message, 429, 'DEMASIADAS_PETICIONES');
  }
}

module.exports = {
  DomainError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  TooManyRequestsError,
};
