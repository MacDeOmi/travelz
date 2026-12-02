const RepositorioDeInvitaciones = require('../../../domain/ports/RepositorioDeInvitaciones');
const { Invitacion } = require('../../../domain/viajes/Invitacion');

class SqliteRepositorioDeInvitaciones extends RepositorioDeInvitaciones {
  constructor(db) {
    super();
    this.db = db;
  }

  #marcarVencidas(ahoraISO = new Date().toISOString()) {
    this.db
      .prepare(
        `UPDATE invitaciones
         SET estado = 'EXPIRADA'
         WHERE estado = 'PENDIENTE' AND expira_en < ?`
      )
      .run(ahoraISO);
  }

  #mapFila(fila) {
    if (!fila) return null;
    return new Invitacion({
      id: fila.id,
      viajeId: fila.viaje_id,
      token: fila.token,
      emailInvitado: fila.email_invitado,
      estado: fila.estado,
      creadoPor: fila.creado_por,
      aceptadoPor: fila.aceptado_por,
      expiraEn: fila.expira_en,
      creadoEn: fila.creado_en,
    });
  }

  async crear(invitacion) {
    this.db
      .prepare(
        `INSERT INTO invitaciones (id, viaje_id, token, email_invitado, estado, creado_por, aceptado_por, expira_en, creado_en)
         VALUES (@id, @viajeId, @token, @emailInvitado, @estado, @creadoPor, @aceptadoPor, @expiraEn, @creadoEn)`
      )
      .run({
        id: invitacion.id,
        viajeId: invitacion.viajeId,
        token: invitacion.token,
        emailInvitado: invitacion.emailInvitado,
        estado: invitacion.estado,
        creadoPor: invitacion.creadoPor,
        aceptadoPor: invitacion.aceptadoPor,
        expiraEn: invitacion.expiraEn,
        creadoEn: invitacion.creadoEn,
      });
    return invitacion;
  }

  async buscarPorId(id) {
    this.#marcarVencidas();
    const fila = this.db.prepare('SELECT * FROM invitaciones WHERE id = ?').get(id);
    return this.#mapFila(fila);
  }

  async buscarPorToken(token) {
    this.#marcarVencidas();
    const fila = this.db.prepare('SELECT * FROM invitaciones WHERE token = ?').get(token);
    return this.#mapFila(fila);
  }

  async listarPorViaje(viajeId) {
    this.#marcarVencidas();
    const filas = this.db
      .prepare('SELECT * FROM invitaciones WHERE viaje_id = ? ORDER BY creado_en DESC')
      .all(viajeId);
    return filas.map((f) => this.#mapFila(f));
  }

  async actualizar(invitacion) {
    this.db
      .prepare(
        `UPDATE invitaciones
         SET estado = @estado, aceptado_por = @aceptadoPor
         WHERE id = @id`
      )
      .run({
        id: invitacion.id,
        estado: invitacion.estado,
        aceptadoPor: invitacion.aceptadoPor,
      });
    return invitacion;
  }

  async consumirNominalAtomica(id, usuarioId, ahoraISO = new Date().toISOString()) {
    const resultado = this.db
      .prepare(
        `UPDATE invitaciones
         SET estado = 'ACEPTADA', aceptado_por = @usuarioId
         WHERE id = @id AND estado = 'PENDIENTE' AND expira_en >= @ahoraISO`
      )
      .run({ id, usuarioId, ahoraISO });
    return resultado.changes === 1;
  }
}

module.exports = SqliteRepositorioDeInvitaciones;
