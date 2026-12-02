const RepositorioDeViajes = require('../../../domain/ports/RepositorioDeViajes');
const Viaje = require('../../../domain/viajes/Viaje');
const { Integrante } = require('../../../domain/viajes/Integrante');

class SqliteRepositorioDeViajes extends RepositorioDeViajes {
  constructor(db) {
    super();
    this.db = db;
  }

  #cargarIntegrantes(viajeId) {
    const filas = this.db
      .prepare(
        `SELECT iv.viaje_id, iv.usuario_id, iv.rol, iv.unido_en,
                u.nombre, u.email, u.foto_url
         FROM integrantes_viaje iv
         INNER JOIN usuarios u ON u.id = iv.usuario_id
         WHERE iv.viaje_id = ?
         ORDER BY CASE WHEN iv.rol = 'PROPIETARIO' THEN 0 ELSE 1 END, iv.unido_en ASC`
      )
      .all(viajeId);

    return filas.map(
      (f) =>
        new Integrante({
          viajeId: f.viaje_id,
          usuarioId: f.usuario_id,
          rol: f.rol,
          nombre: f.nombre,
          email: f.email,
          fotoUrl: f.foto_url,
          unidoEn: f.unido_en,
        })
    );
  }

  #mapViaje(fila) {
    if (!fila) return null;
    const integrantes = this.#cargarIntegrantes(fila.id);
    return new Viaje({
      id: fila.id,
      nombre: fila.nombre,
      destino: fila.destino,
      fechaInicio: fila.fecha_inicio,
      fechaFin: fila.fecha_fin,
      descripcion: fila.descripcion,
      creadoPor: fila.creado_por,
      integrantes,
      creadoEn: fila.creado_en,
      actualizadoEn: fila.actualizado_en,
    });
  }

  async crearConPropietario(viaje, integrantePropietario) {
    const insertar = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO viajes (id, nombre, destino, fecha_inicio, fecha_fin, descripcion, creado_por, creado_en, actualizado_en)
           VALUES (@id, @nombre, @destino, @fechaInicio, @fechaFin, @descripcion, @creadoPor, @creadoEn, @actualizadoEn)`
        )
        .run({
          id: viaje.id,
          nombre: viaje.nombre,
          destino: viaje.destino,
          fechaInicio: viaje.periodo.fechaInicio,
          fechaFin: viaje.periodo.fechaFin,
          descripcion: viaje.descripcion,
          creadoPor: viaje.creadoPor,
          creadoEn: viaje.creadoEn,
          actualizadoEn: viaje.actualizadoEn,
        });

      this.db
        .prepare(
          `INSERT INTO integrantes_viaje (viaje_id, usuario_id, rol, unido_en)
           VALUES (@viajeId, @usuarioId, @rol, @unidoEn)`
        )
        .run({
          viajeId: integrantePropietario.viajeId,
          usuarioId: integrantePropietario.usuarioId,
          rol: integrantePropietario.rol,
          unidoEn: integrantePropietario.unidoEn,
        });
    });

    insertar();
    return viaje;
  }

  async buscarPorId(viajeId) {
    const fila = this.db.prepare('SELECT * FROM viajes WHERE id = ?').get(viajeId);
    return this.#mapViaje(fila);
  }

  async listarPorUsuario(usuarioId) {
    const filas = this.db
      .prepare(
        `SELECT v.*
         FROM viajes v
         INNER JOIN integrantes_viaje iv ON iv.viaje_id = v.id
         WHERE iv.usuario_id = ?
         ORDER BY v.fecha_inicio ASC, v.creado_en DESC`
      )
      .all(usuarioId);

    return filas.map((fila) => this.#mapViaje(fila));
  }

  async actualizar(viaje) {
    this.db
      .prepare(
        `UPDATE viajes
         SET nombre = @nombre,
             destino = @destino,
             fecha_inicio = @fechaInicio,
             fecha_fin = @fechaFin,
             descripcion = @descripcion,
             actualizado_en = @actualizadoEn
         WHERE id = @id`
      )
      .run({
        id: viaje.id,
        nombre: viaje.nombre,
        destino: viaje.destino,
        fechaInicio: viaje.periodo.fechaInicio,
        fechaFin: viaje.periodo.fechaFin,
        descripcion: viaje.descripcion,
        actualizadoEn: viaje.actualizadoEn,
      });
    return viaje;
  }

  async eliminar(viajeId) {
    this.db.prepare('DELETE FROM viajes WHERE id = ?').run(viajeId);
  }

  async agregarIntegrante(integrante) {
    this.db
      .prepare(
        `INSERT INTO integrantes_viaje (viaje_id, usuario_id, rol, unido_en)
         VALUES (@viajeId, @usuarioId, @rol, @unidoEn)`
      )
      .run({
        viajeId: integrante.viajeId,
        usuarioId: integrante.usuarioId,
        rol: integrante.rol,
        unidoEn: integrante.unidoEn,
      });
    return integrante;
  }

  async removerIntegrante(viajeId, usuarioId) {
    const tx = this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM integrantes_viaje WHERE viaje_id = ? AND usuario_id = ?')
        .run(viajeId, usuarioId);
      this.db
        .prepare('DELETE FROM preferencias_viajero WHERE viaje_id = ? AND usuario_id = ?')
        .run(viajeId, usuarioId);
    });
    tx();
  }
}

module.exports = SqliteRepositorioDeViajes;
