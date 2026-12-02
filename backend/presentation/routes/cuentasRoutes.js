const express = require('express');

function crearCuentasRoutes({ cuentasController, protect }) {
  const router = express.Router();

  router.post('/registro', cuentasController.registrar);
  router.post('/login', cuentasController.iniciarSesion);
  router.post('/logout', protect, cuentasController.cerrarSesion);
  router.get('/perfil', protect, cuentasController.obtenerPerfil);
  router.put('/perfil', protect, cuentasController.editarPerfil);

  return router;
}

module.exports = crearCuentasRoutes;
