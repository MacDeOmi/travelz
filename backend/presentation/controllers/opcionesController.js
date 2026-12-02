const asyncHandler = require('../middleware/asyncHandler');

function crearOpcionesController(catalogoDeOpcionesService) {
  return {
    registrarOpcion: asyncHandler(async (req, res) => {
      const opcion = await catalogoDeOpcionesService.registrarOpcion(
        req.params.viajeId,
        req.user.id,
        req.body || {}
      );
      res.status(201).json({ ok: true, datos: opcion.toJSON() });
    }),

    listarOpciones: asyncHandler(async (req, res) => {
      const opciones = await catalogoDeOpcionesService.listarOpciones(
        req.params.viajeId,
        req.user.id,
        {
          tipo: req.query.tipo,
          estado: req.query.estado,
        }
      );
      res.status(200).json({
        ok: true,
        datos: opciones.map((op) => op.toJSON()),
      });
    }),

    obtenerOpcion: asyncHandler(async (req, res) => {
      const opcion = await catalogoDeOpcionesService.obtenerOpcion(
        req.params.viajeId,
        req.params.opcionId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: opcion.toJSON() });
    }),

    cambiarEstado: asyncHandler(async (req, res) => {
      const opcion = await catalogoDeOpcionesService.cambiarEstadoOpcion(
        req.params.viajeId,
        req.params.opcionId,
        req.user.id,
        req.body || {}
      );
      res.status(200).json({ ok: true, datos: opcion.toJSON() });
    }),

    actualizarPrecios: asyncHandler(async (req, res) => {
      const opcion = await catalogoDeOpcionesService.actualizarPreciosOpcion(
        req.params.viajeId,
        req.params.opcionId,
        req.user.id,
        req.body || {}
      );
      res.status(200).json({ ok: true, datos: opcion.toJSON() });
    }),

    eliminarOpcion: asyncHandler(async (req, res) => {
      const resultado = await catalogoDeOpcionesService.eliminarOpcion(
        req.params.viajeId,
        req.params.opcionId,
        req.user.id
      );
      res.status(200).json({ ok: true, datos: resultado });
    }),
  };
}

module.exports = crearOpcionesController;
