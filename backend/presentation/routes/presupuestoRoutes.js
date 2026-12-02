const express = require('express');

function crearPreferenciasRoutes({ presupuestoController, protect }) {
  const router = express.Router({ mergeParams: true });

  router.use(protect);
  router.get('/mias', presupuestoController.obtenerMisPreferencias);
  router.put('/mias', presupuestoController.guardarMisPreferencias);

  return router;
}

function crearPresupuestoRoutes({ presupuestoController, protect }) {
  const router = express.Router({ mergeParams: true });

  router.use(protect);
  router.get('/mio', presupuestoController.obtenerMiPresupuesto);
  router.get('/grupal', presupuestoController.obtenerPresupuestoGrupal);

  return router;
}

module.exports = {
  crearPreferenciasRoutes,
  crearPresupuestoRoutes,
};
