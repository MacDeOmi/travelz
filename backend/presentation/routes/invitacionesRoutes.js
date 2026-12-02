const express = require('express');

function crearInvitacionesRoutes({ invitacionesController, protect }) {
  const router = express.Router();

  router.get('/:token', invitacionesController.consultarInvitacionPublica);
  router.post('/aceptar', protect, invitacionesController.aceptarInvitacion);

  return router;
}

module.exports = crearInvitacionesRoutes;
