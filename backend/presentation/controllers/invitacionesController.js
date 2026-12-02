const asyncHandler = require('../middleware/asyncHandler');

function crearInvitacionesController(integrantesInvitacionesService) {
  return {
    crearInvitacion: asyncHandler(async (req, res) => {
      const resultado = await integrantesInvitacionesService.crearInvitacion(
        req.params.viajeId,
        req.user.id,
        req.body || {}
      );
      res.status(201).json({ ok: true, datos: resultado });
    }),

    listarInvitaciones: asyncHandler(async (req, res) => {
      const invitaciones = await integrantesInvitacionesService.listarInvitaciones(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({
        ok: true,
        datos: invitaciones.map((inv) => inv.toJSON()),
      });
    }),

    revocarInvitacion: asyncHandler(async (req, res) => {
      const invitacion = await integrantesInvitacionesService.revocarInvitacion(
        req.params.viajeId,
        req.user.id,
        req.params.invitacionId
      );
      res.status(200).json({ ok: true, datos: invitacion.toJSON() });
    }),

    consultarInvitacionPublica: asyncHandler(async (req, res) => {
      const detalle = await integrantesInvitacionesService.consultarInvitacionPublica(
        req.params.token
      );
      res.status(200).json({ ok: true, datos: detalle });
    }),

    aceptarInvitacion: asyncHandler(async (req, res) => {
      const viaje = await integrantesInvitacionesService.aceptarInvitacion(
        req.user.id,
        req.body?.token
      );
      res.status(200).json({ ok: true, datos: viaje.toJSON(req.user.id) });
    }),

    removerIntegrante: asyncHandler(async (req, res) => {
      const resultado = await integrantesInvitacionesService.removerIntegrante(
        req.params.viajeId,
        req.user.id,
        req.params.usuarioId
      );
      res.status(200).json({ ok: true, datos: resultado });
    }),
  };
}

module.exports = crearInvitacionesController;
