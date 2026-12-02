const RepositorioDePreferencias = require('../../../domain/ports/RepositorioDePreferencias');
const { PreferenciasDelViajero } = require('../../../domain/presupuesto/PreferenciasDelViajero');

class SqliteRepositorioDePreferencias extends RepositorioDePreferencias {
  constructor(db) {
    super();
    this.db = db;
  }

  #mapFila(fila) {
    if (!fila) return null;
    return new PreferenciasDelViajero({
      viajeId: fila.viaje_id,
      usuarioId: fila.usuario_id,
      presupuestoMaximo: fila.presupuesto_maximo,
      claseCabina: fila.clase_cabina,
      maletas: fila.maletas,
      tipoHabitacion: fila.tipo_habitacion,
      configuradas: true,
      actualizadoEn: fila.actualizado_en,
    });
  }

  async guardar(preferencias) {
    this.db
      .prepare(
        `INSERT INTO preferencias_viajero (
           viaje_id, usuario_id, presupuesto_maximo, clase_cabina, maletas, tipo_habitacion, actualizado_en
         ) VALUES (
           @viajeId, @usuarioId, @presupuestoMaximo, @claseCabina, @maletas, @tipoHabitacion, @actualizadoEn
         )
         ON CONFLICT(viaje_id, usuario_id) DO UPDATE SET
           presupuesto_maximo = excluded.presupuesto_maximo,
           clase_cabina = excluded.clase_cabina,
           maletas = excluded.maletas,
           tipo_habitacion = excluded.tipo_habitacion,
           actualizado_en = excluded.actualizado_en`
      )
      .run({
        viajeId: preferencias.viajeId,
        usuarioId: preferencias.usuarioId,
        presupuestoMaximo: preferencias.presupuestoMaximo,
        claseCabina: preferencias.claseCabina,
        maletas: preferencias.maletas,
        tipoHabitacion: preferencias.tipoHabitacion,
        actualizadoEn: preferencias.actualizadoEn,
      });
    return preferencias;
  }

  async buscarPorViajeYUsuario(viajeId, usuarioId) {
    const fila = this.db
      .prepare('SELECT * FROM preferencias_viajero WHERE viaje_id = ? AND usuario_id = ?')
      .get(viajeId, usuarioId);
    return this.#mapFila(fila);
  }

  async listarPorViaje(viajeId) {
    const filas = this.db
      .prepare('SELECT * FROM preferencias_viajero WHERE viaje_id = ?')
      .all(viajeId);
    return filas.map((f) => this.#mapFila(f));
  }
}

module.exports = SqliteRepositorioDePreferencias;
