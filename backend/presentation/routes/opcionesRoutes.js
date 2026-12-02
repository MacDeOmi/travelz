const express = require('express');

function crearOpcionesRoutes({ opcionesController, protect }) {
  const router = express.Router({ mergeParams: true });

  router.use(protect);

  router.post('/', opcionesController.registrarOpcion);
  router.get('/', opcionesController.listarOpciones);
  router.get('/:opcionId', opcionesController.obtenerOpcion);
  router.patch('/:opcionId/estado', opcionesController.cambiarEstado);
  router.patch('/:opcionId/precios', opcionesController.actualizarPrecios);
  router.delete('/:opcionId', opcionesController.eliminarOpcion);

  return router;
}

module.exports = crearOpcionesRoutes;
