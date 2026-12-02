const asyncHandler = require('../middleware/asyncHandler');

function crearViajesController(gestionDeViajesService) {
  return {
    crearViaje: asyncHandler(async (req, res) => {
      const viaje = await gestionDeViajesService.crearViaje(req.user.id, req.body || {});
      res.status(201).json({ ok: true, datos: viaje.toJSON(req.user.id) });
    }),

    listarMisViajes: asyncHandler(async (req, res) => {
      const viajes = await gestionDeViajesService.listarMisViajes(req.user.id);
      res.status(200).json({
        ok: true,
        datos: viajes.map((viaje) => viaje.toJSON(req.user.id)),
      });
    }),

    obtenerViaje: asyncHandler(async (req, res) => {
      const viaje = await gestionDeViajesService.obtenerViajeParaIntegrante(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: viaje.toJSON(req.user.id) });
    }),

    editarViaje: asyncHandler(async (req, res) => {
      const viaje = await gestionDeViajesService.editarViaje(
        req.params.viajeId,
        req.user.id,
        req.body || {}
      );
      res.status(200).json({ ok: true, datos: viaje.toJSON(req.user.id) });
    }),

    eliminarViaje: asyncHandler(async (req, res) => {
      const resultado = await gestionDeViajesService.eliminarViaje(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: resultado });
    }),
  };
}

module.exports = crearViajesController;
