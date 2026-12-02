const express = require('express');

function crearViajesRoutes({ viajesController, invitacionesController, protect }) {
  const router = express.Router();

  router.use(protect);

  router.post('/', viajesController.crearViaje);
  router.get('/', viajesController.listarMisViajes);
  router.get('/:viajeId', viajesController.obtenerViaje);
  router.put('/:viajeId', viajesController.editarViaje);
  router.delete('/:viajeId', viajesController.eliminarViaje);

  router.post('/:viajeId/invitaciones', invitacionesController.crearInvitacion);
  router.get('/:viajeId/invitaciones', invitacionesController.listarInvitaciones);
  router.delete('/:viajeId/invitaciones/:invitacionId', invitacionesController.revocarInvitacion);
  router.delete('/:viajeId/integrantes/:usuarioId', invitacionesController.removerIntegrante);

  return router;
}

module.exports = crearViajesRoutes;
