const RepositorioDeUsuarios = require('../../../domain/ports/RepositorioDeUsuarios');
const Usuario = require('../../../domain/cuentas/Usuario');

class SqliteRepositorioDeUsuarios extends RepositorioDeUsuarios {
  constructor(db) {
    super();
    this.db = db;
  }

  #mapFila(fila) {
    if (!fila) return null;
    return new Usuario({
      id: fila.id,
      nombre: fila.nombre,
      email: fila.email,
      passwordHash: fila.password_hash,
      fotoUrl: fila.foto_url,
      tokenVersion: fila.token_version ?? 0,
      creadoEn: fila.creado_en,
      actualizadoEn: fila.actualizado_en,
    });
  }

  async guardar(usuario) {
    this.db
      .prepare(
        `INSERT INTO usuarios (id, nombre, email, password_hash, foto_url, token_version, creado_en, actualizado_en)
         VALUES (@id, @nombre, @email, @passwordHash, @fotoUrl, @tokenVersion, @creadoEn, @actualizadoEn)`
      )
      .run({
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        passwordHash: usuario.passwordHash,
        fotoUrl: usuario.fotoUrl,
        tokenVersion: usuario.tokenVersion,
        creadoEn: usuario.creadoEn,
        actualizadoEn: usuario.actualizadoEn,
      });
    return usuario;
  }

  async actualizar(usuario) {
    this.db
      .prepare(
        `UPDATE usuarios
         SET nombre = @nombre,
             foto_url = @fotoUrl,
             token_version = @tokenVersion,
             actualizado_en = @actualizadoEn
         WHERE id = @id`
      )
      .run({
        id: usuario.id,
        nombre: usuario.nombre,
        fotoUrl: usuario.fotoUrl,
        tokenVersion: usuario.tokenVersion,
        actualizadoEn: usuario.actualizadoEn,
      });
    return usuario;
  }

  async buscarPorId(id) {
    const fila = this.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
    return this.#mapFila(fila);
  }

  async buscarPorEmail(email) {
    const fila = this.db
      .prepare('SELECT * FROM usuarios WHERE LOWER(email) = LOWER(?)')
      .get(email);
    return this.#mapFila(fila);
  }
}

module.exports = SqliteRepositorioDeUsuarios;
