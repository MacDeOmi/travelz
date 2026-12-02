const { obtenerConfig } = require('./config/env');
const { createApp } = require('./app');

const env = obtenerConfig();
const app = createApp({ env });

const server = app.listen(env.port, () => {
  console.log(`Travelz Backend API REST escuchando en http://localhost:${env.port}`);
  console.log(`Base de datos SQLite: ${env.dbPath}`);
  console.log(`Healthcheck: http://localhost:${env.port}/api/health`);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Error: El puerto ${env.port} ya está en uso por otro proceso. Cambia PORT en .env.`);
  } else {
    console.error(`Error al iniciar el servidor Travelz: ${error.message}`);
  }
  app.locals.cerrar();
  process.exit(1);
});

function apagarServidor(senal) {
  console.log(`\nRecibida señal ${senal}. Cerrando servidor Travelz...`);
  server.close(() => {
    app.locals.cerrar();
    process.exit(0);
  });
}

process.on('SIGINT', () => apagarServidor('SIGINT'));
process.on('SIGTERM', () => apagarServidor('SIGTERM'));
