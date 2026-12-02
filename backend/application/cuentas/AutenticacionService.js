const { randomUUID } = require('node:crypto');
const { ConflictError, NotFoundError, UnauthorizedError, ValidationError } = require('../../domain/errors/DomainError');
const ValidacionComun = require('../../domain/shared/ValidacionComun');
const Usuario = require('../../domain/cuentas/Usuario');

/**
 * Casos de uso de registro, inicio/cierre de sesión y perfil de usuario (TRIP-5, TRIP-6, HU-03).
 */
class AutenticacionService {
  constructor({
    repositorioDeUsuarios,
    cifradorDeContrasenas,
    proveedorDeTokens,
    integrantesInvitacionesService = null,
    ejecutarEnTransaccion = (fn) => fn(),
  }) {
    this.repositorioDeUsuarios = repositorioDeUsuarios;
    this.cifradorDeContrasenas = cifradorDeContrasenas;
    this.proveedorDeTokens = proveedorDeTokens;
    this.integrantesInvitacionesService = integrantesInvitacionesService;
    this.ejecutarEnTransaccion = ejecutarEnTransaccion;
  }

  async registrar({ nombre, email, password, fotoUrl = null, tokenInvitacion = null }) {
    const nombreValido = ValidacionComun.validarTextoRequerido(nombre, 'nombre', { min: 2, max: 120 });
    const emailValido = ValidacionComun.validarEmail(email);
    const passwordValido = ValidacionComun.validarPassword(password);
    const fotoValida = ValidacionComun.validarEnlaceOpcional(fotoUrl, 'fotoUrl');

    const existente = await this.repositorioDeUsuarios.buscarPorEmail(emailValido);
    if (existente) {
      throw new ConflictError('Ya existe una cuenta registrada con ese correo electrónico');
    }

    if (tokenInvitacion && this.integrantesInvitacionesService) {
      await this.integrantesInvitacionesService.prevalidarInvitacion(tokenInvitacion, emailValido);
    }

    const passwordHash = await this.cifradorDeContrasenas.hashear(passwordValido);
    const usuario = new Usuario({
      id: randomUUID(),
      nombre: nombreValido,
      email: emailValido,
      passwordHash,
      fotoUrl: fotoValida,
    });

    const viajeUnido = await this.ejecutarEnTransaccion(async () => {
      await this.repositorioDeUsuarios.guardar(usuario);

      if (tokenInvitacion && this.integrantesInvitacionesService) {
        return this.integrantesInvitacionesService.aceptarInvitacion(
          usuario.id,
          tokenInvitacion
        );
      }
      return null;
    });

    const token = this.proveedorDeTokens.generar({
      id: usuario.id,
      email: usuario.email,
      tv: usuario.tokenVersion,
    });

    return {
      usuario: usuario.toPublicJSON(),
      token,
      ...(viajeUnido ? { viajeUnido: viajeUnido.toJSON(usuario.id) } : {}),
    };
  }

  async iniciarSesion({ email, password }) {
    const emailValido = ValidacionComun.validarEmail(email);
    if (typeof password !== 'string' || !password) {
      throw new ValidationError('Debes ingresar tu contraseña');
    }

    const usuario = await this.repositorioDeUsuarios.buscarPorEmail(emailValido);
    if (!usuario) {
      throw new UnauthorizedError('Correo electrónico o contraseña incorrectos');
    }

    const coincide = await this.cifradorDeContrasenas.comparar(password, usuario.passwordHash);
    if (!coincide) {
      throw new UnauthorizedError('Correo electrónico o contraseña incorrectos');
    }

    const token = this.proveedorDeTokens.generar({
      id: usuario.id,
      email: usuario.email,
      tv: usuario.tokenVersion,
    });
    return {
      usuario: usuario.toPublicJSON(),
      token,
    };
  }

  async cerrarSesion(usuarioId) {
    const usuario = await this.repositorioDeUsuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NotFoundError('Usuario no encontrado');
    }
    usuario.revocarSesiones();
    await this.repositorioDeUsuarios.actualizar(usuario);
    return { sesionCerrada: true };
  }

  async obtenerPerfil(usuarioId) {
    const usuario = await this.repositorioDeUsuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NotFoundError('Usuario no encontrado');
    }
    return usuario.toPublicJSON();
  }

  async editarPerfil(usuarioId, { nombre, fotoUrl } = {}) {
    if (nombre === undefined && fotoUrl === undefined) {
      throw new ValidationError('Debes proporcionar al menos nombre o fotoUrl para actualizar');
    }

    const usuario = await this.repositorioDeUsuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NotFoundError('Usuario no encontrado');
    }

    usuario.actualizarPerfil({ nombre, fotoUrl });
    await this.repositorioDeUsuarios.actualizar(usuario);
    return usuario.toPublicJSON();
  }
}

module.exports = AutenticacionService;
