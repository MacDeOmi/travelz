const RepositorioDeOpciones = require('../../../domain/ports/RepositorioDeOpciones');
const OpcionFactory = require('../../../domain/opciones/OpcionFactory');

class SqliteRepositorioDeOpciones extends RepositorioDeOpciones {
  constructor(db) {
    super();
    this.db = db;
  }

  #mapFila(fila) {
    if (!fila) return null;
    return OpcionFactory.rehidratar({
      id: fila.id,
      viajeId: fila.viaje_id,
      tipo: fila.tipo,
      nombre: fila.nombre,
      enlaceProveedor: fila.enlace_proveedor,
      notas: fila.notas,
      estado: fila.estado,
      precioGuardado: fila.precio_guardado,
      precioPagado: fila.precio_pagado,
      detallesJson: fila.detalles_json,
      creadoPor: fila.creado_por,
      creadoEn: fila.creado_en,
      actualizadoEn: fila.actualizado_en,
    });
  }

  async crear(opcion) {
    this.db
      .prepare(
        `INSERT INTO opciones_viaje (
           id, viaje_id, tipo, nombre, enlace_proveedor, notas, estado,
           precio_guardado, precio_pagado, detalles_json, creado_por, creado_en, actualizado_en
         ) VALUES (
           @id, @viajeId, @tipo, @nombre, @enlaceProveedor, @notas, @estado,
           @precioGuardado, @precioPagado, @detallesJson, @creadoPor, @creadoEn, @actualizadoEn
         )`
      )
      .run({
        id: opcion.id,
        viajeId: opcion.viajeId,
        tipo: opcion.tipo,
        nombre: opcion.nombre,
        enlaceProveedor: opcion.enlaceProveedor,
        notas: opcion.notas,
        estado: opcion.estado,
        precioGuardado: opcion.precioGuardado,
        precioPagado: opcion.precioPagado,
        detallesJson: JSON.stringify(opcion.detallesTipo()),
        creadoPor: opcion.creadoPor,
        creadoEn: opcion.creadoEn,
        actualizadoEn: opcion.actualizadoEn,
      });
    return opcion;
  }

  async buscarPorId(opcionId) {
    const fila = this.db.prepare('SELECT * FROM opciones_viaje WHERE id = ?').get(opcionId);
    return this.#mapFila(fila);
  }

  async listarPorViaje(viajeId, filtros = {}) {
    const condiciones = ['viaje_id = ?'];
    const params = [viajeId];

    if (filtros.tipo) {
      condiciones.push('tipo = ?');
      params.push(filtros.tipo);
    }

    if (filtros.estado) {
      condiciones.push('estado = ?');
      params.push(filtros.estado);
    }

    if (Array.isArray(filtros.estados) && filtros.estados.length > 0) {
      const placeholders = filtros.estados.map(() => '?').join(', ');
      condiciones.push(`estado IN (${placeholders})`);
      params.push(...filtros.estados);
    }

    const sql = `SELECT * FROM opciones_viaje WHERE ${condiciones.join(' AND ')} ORDER BY creado_en ASC`;
    const filas = this.db.prepare(sql).all(...params);
    return filas.map((f) => this.#mapFila(f));
  }

  async actualizar(opcion) {
    this.db
      .prepare(
        `UPDATE opciones_viaje
         SET nombre = @nombre,
             enlace_proveedor = @enlaceProveedor,
             notas = @notas,
             estado = @estado,
             precio_guardado = @precioGuardado,
             precio_pagado = @precioPagado,
             detalles_json = @detallesJson,
             actualizado_en = @actualizadoEn
         WHERE id = @id`
      )
      .run({
        id: opcion.id,
        nombre: opcion.nombre,
        enlaceProveedor: opcion.enlaceProveedor,
        notas: opcion.notas,
        estado: opcion.estado,
        precioGuardado: opcion.precioGuardado,
        precioPagado: opcion.precioPagado,
        detallesJson: JSON.stringify(opcion.detallesTipo()),
        actualizadoEn: opcion.actualizadoEn,
      });
    return opcion;
  }

  async eliminar(opcionId) {
    this.db.prepare('DELETE FROM opciones_viaje WHERE id = ?').run(opcionId);
  }
}

module.exports = SqliteRepositorioDeOpciones;
