const asyncHandler = require('../middleware/asyncHandler');

function crearPresupuestoController({
  preferenciasDelViajeroService,
  resumenDePresupuestoService,
}) {
  return {
    obtenerMisPreferencias: asyncHandler(async (req, res) => {
      const preferencias = await preferenciasDelViajeroService.obtenerMisPreferencias(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: preferencias.toJSON() });
    }),

    guardarMisPreferencias: asyncHandler(async (req, res) => {
      const preferencias = await preferenciasDelViajeroService.guardarMisPreferencias(
        req.params.viajeId,
        req.user.id,
        req.body || {}
      );
      res.status(200).json({ ok: true, datos: preferencias.toJSON() });
    }),

    obtenerMiPresupuesto: asyncHandler(async (req, res) => {
      const resumen = await resumenDePresupuestoService.obtenerMiResumen(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: resumen });
    }),

    obtenerPresupuestoGrupal: asyncHandler(async (req, res) => {
      const resumenGrupal = await resumenDePresupuestoService.obtenerResumenGrupal(
        req.params.viajeId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: resumenGrupal });
    }),
  };
}

module.exports = crearPresupuestoController;
