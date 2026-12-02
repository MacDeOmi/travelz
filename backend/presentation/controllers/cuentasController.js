const asyncHandler = require('../middleware/asyncHandler');

function crearCuentasController(autenticacionService) {
  return {
    registrar: asyncHandler(async (req, res) => {
      const resultado = await autenticacionService.registrar(req.body || {});
      res.status(201).json({ ok: true, datos: resultado });
    }),

    iniciarSesion: asyncHandler(async (req, res) => {
      const resultado = await autenticacionService.iniciarSesion(req.body || {});
      res.status(200).json({ ok: true, datos: resultado });
    }),

    cerrarSesion: asyncHandler(async (req, res) => {
      const resultado = await autenticacionService.cerrarSesion(req.user.id);
      res.status(200).json({ ok: true, datos: resultado });
    }),

    obtenerPerfil: asyncHandler(async (req, res) => {
      const perfil = await autenticacionService.obtenerPerfil(req.user.id);
      res.status(200).json({ ok: true, datos: perfil });
    }),

    editarPerfil: asyncHandler(async (req, res) => {
      const perfil = await autenticacionService.editarPerfil(req.user.id, req.body || {});
      res.status(200).json({ ok: true, datos: perfil });
    }),
  };
}

module.exports = crearCuentasController;
