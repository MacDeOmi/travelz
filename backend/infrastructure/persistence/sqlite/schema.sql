CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  foto_url TEXT,
  token_version INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS viajes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  destino TEXT NOT NULL,
  fecha_inicio TEXT NOT NULL,
  fecha_fin TEXT NOT NULL,
  descripcion TEXT,
  creado_por TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integrantes_viaje (
  viaje_id TEXT NOT NULL REFERENCES viajes(id) ON DELETE CASCADE,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  rol TEXT NOT NULL CHECK (rol IN ('PROPIETARIO', 'VIAJERO')),
  unido_en TEXT NOT NULL,
  PRIMARY KEY (viaje_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS invitaciones (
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

CREATE TABLE IF NOT EXISTS opciones_viaje (
  id TEXT PRIMARY KEY,
  viaje_id TEXT NOT NULL REFERENCES viajes(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  nombre TEXT NOT NULL,
  enlace_proveedor TEXT,
  notas TEXT,
  estado TEXT NOT NULL,
  precio_guardado REAL NOT NULL,
  precio_pagado REAL,
  detalles_json TEXT NOT NULL,
  creado_por TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS preferencias_viajero (
  viaje_id TEXT NOT NULL REFERENCES viajes(id) ON DELETE CASCADE,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  presupuesto_maximo REAL NOT NULL DEFAULT 0,
  clase_cabina TEXT NOT NULL DEFAULT 'economica',
  maletas INTEGER NOT NULL DEFAULT 0,
  tipo_habitacion TEXT NOT NULL DEFAULT 'doble',
  actualizado_en TEXT NOT NULL,
  PRIMARY KEY (viaje_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_integrantes_usuario ON integrantes_viaje(usuario_id);
CREATE INDEX IF NOT EXISTS idx_invitaciones_token ON invitaciones(token);
CREATE INDEX IF NOT EXISTS idx_invitaciones_viaje ON invitaciones(viaje_id);
CREATE INDEX IF NOT EXISTS idx_opciones_viaje_filtro ON opciones_viaje(viaje_id, estado, tipo);
