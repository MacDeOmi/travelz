const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const Database = require('better-sqlite3');

/**
 * Serializa transacciones concurrentes de nivel superior y soporta reentrancia anidada.
 */
function crearEjecutorTransaccional(db) {
  const txContext = new AsyncLocalStorage();
  let cola = Promise.resolve();

  return function ejecutarEnTransaccion(operacionAsync) {
    if (txContext.getStore()?.activa) {
      return Promise.resolve().then(() => operacionAsync());
    }

    const ejecucion = cola.then(() =>
      txContext.run({ activa: true }, async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const resultado = await operacionAsync();
          db.exec('COMMIT');
          return resultado;
        } catch (error) {
          if (db.inTransaction) {
            db.exec('ROLLBACK');
          }
          throw error;
        }
      })
    );

    cola = ejecucion.catch(() => {});
    return ejecucion;
  };
}

/**
 * Inicializa la conexión relacional SQLite, activa llaves foráneas y aplica el esquema.
 */
function conectarDB(dbPath = './data/travelz.sqlite') {
  let rutaResuelta = dbPath;

  if (dbPath !== ':memory:') {
    rutaResuelta = path.isAbsolute(dbPath)
      ? dbPath
      : path.resolve(__dirname, '..', '..', dbPath);
    fs.mkdirSync(path.dirname(rutaResuelta), { recursive: true });
  }

  const db = new Database(rutaResuelta);
  db.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }

  const schemaPath = path.join(
    __dirname,
    '..',
    'infrastructure',
    'persistence',
    'sqlite',
    'schema.sql'
  );
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  const columnasUsuarios = db.prepare('PRAGMA table_info(usuarios)').all();
  if (!columnasUsuarios.some((col) => col.name === 'token_version')) {
    db.exec('ALTER TABLE usuarios ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }

  const defInvitaciones = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'invitaciones'")
    .get();
  if (defInvitaciones?.sql && !defInvitaciones.sql.includes("'REVOCADA'")) {
    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        db.exec(`
          ALTER TABLE invitaciones RENAME TO invitaciones_old;
          CREATE TABLE invitaciones (
            id TEXT PRIMARY KEY,
            viaje_id TEXT NOT NULL REFERENCES viajes(id) ON DELETE CASCADE,
            token TEXT NOT NULL UNIQUE,
            email_invitado TEXT,
            estado TEXT NOT NULL CHECK (estado IN ('PENDIENTE', 'ACEPTADA', 'EXPIRADA', 'REVOCADA')),
            creado_por TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
            aceptado_por TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
            expira_en TEXT NOT NULL,
            creado_en TEXT NOT NULL
          );
          INSERT INTO invitaciones SELECT * FROM invitaciones_old;
          DROP TABLE invitaciones_old;
          CREATE INDEX IF NOT EXISTS idx_invitaciones_token ON invitaciones(token);
          CREATE INDEX IF NOT EXISTS idx_invitaciones_viaje ON invitaciones(viaje_id);
        `);
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }

  db.ejecutarEnTransaccion = crearEjecutorTransaccional(db);

  return db;
}

module.exports = { conectarDB, crearEjecutorTransaccional };
