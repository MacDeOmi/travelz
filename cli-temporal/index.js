const { TravelzApiClient, ApiClientError } = require('./apiClient');
const { ejecutarEscenarioDemo } = require('./demoSeed');
const {
  ANSI,
  TuiApp,
  wrapText,
  formatKeyValues,
  formatTable,
} = require('./tui');

function pesos(v) {
  return `$${Number(v).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fechaFuturaISO(diasDespues) {
  const fecha = new Date(Date.now() + diasDespues * 86400000);
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function colorEstadoOpcion(estado) {
  if (estado === 'Reservado') return ANSI.green;
  if (estado === 'Seleccionado' || estado === 'Favorito') return ANSI.cyan;
  if (estado === 'Descartado') return ANSI.red;
  return ANSI.yellow;
}

function renderSeccionResumenIndividual(resumen, innerWidth, nombre = null) {
  const colorAlerta = resumen.excedePresupuesto ? ANSI.red : ANSI.green;
  const etiqueta = resumen.excedePresupuesto
    ? `EXCEDE POR ${pesos(resumen.excedente)}`
    : `DENTRO DE PRESUPUESTO (Disponible ${pesos(resumen.disponible)})`;

  const lines = [];
  if (nombre) {
    lines.push(`${ANSI.bold}${ANSI.cyan}Viajero: ${nombre}${ANSI.reset}`);
  } else {
    lines.push(`${ANSI.bold}${ANSI.cyan}${resumen.nombreViaje} (${resumen.periodo.noches} noches)${ANSI.reset}`);
  }

  lines.push(
    ...formatKeyValues(
      [
        {
          label: 'Preferencias',
          value: `Cabina ${resumen.preferencias.claseCabina} · ${resumen.preferencias.maletas} maletas · Hab. ${resumen.preferencias.tipoHabitacion}`,
        },
        { label: 'Costo individual', value: `${pesos(resumen.costoTotalIndividual)} MXN`, color: ANSI.bold },
        { label: 'Tope máximo', value: `${pesos(resumen.presupuestoMaximo)} MXN` },
        { label: 'Estado', value: `${etiqueta} [${resumen.alerta}]`, color: colorAlerta },
      ],
      innerWidth
    )
  );
  lines.push('');

  lines.push(
    ...formatTable(
      [
        { header: 'Tipo', key: 'tipo', minWidth: 6 },
        { header: 'Opción', key: 'nombre', minWidth: 10 },
        {
          header: 'Estado',
          key: 'estado',
          minWidth: 8,
          color: (val) => colorEstadoOpcion(val),
        },
        { header: 'Vigente', key: 'vigente', align: 'right', minWidth: 8 },
        { header: 'Mi Costo', key: 'costo', align: 'right', minWidth: 8 },
      ],
      (resumen.desglose || []).map((d) => ({
        tipo: d.tipo,
        nombre: d.nombre,
        estado: d.estado,
        vigente: pesos(d.precioVigente),
        costo: pesos(d.costoIndividual),
      })),
      innerWidth
    )
  );
  return lines;
}

function renderSeccionPresupuestoGrupal(grupal, innerWidth, tituloViaje = null) {
  const resumen = [];
  if (tituloViaje) {
    resumen.push({ label: 'Viaje', value: tituloViaje });
  }
  resumen.push(
    { label: 'Total del viaje', value: `${pesos(grupal.presupuestoTotalViaje)} MXN`, color: ANSI.bold },
    {
      label: 'Con excedente',
      value: String(grupal.integrantesConExcedente),
      color: grupal.integrantesConExcedente > 0 ? ANSI.red : ANSI.green,
    }
  );

  return [
    ...formatKeyValues(resumen, innerWidth),
    '',
    ...formatTable(
      [
        { header: 'Viajero', key: 'nombre', minWidth: 10 },
        { header: 'Rol', key: 'rol', minWidth: 8 },
        { header: 'Cabina', key: 'cabina', minWidth: 8 },
        { header: 'Hab.', key: 'habitacion', minWidth: 8 },
        { header: 'Costo', key: 'costo', align: 'right', minWidth: 8 },
        { header: 'Tope', key: 'tope', align: 'right', minWidth: 8 },
        {
          header: 'Estado',
          key: 'estado',
          minWidth: 6,
          color: (_val, r) => (r.excede ? ANSI.red : ANSI.green),
        },
      ],
      grupal.desglosePorViajero.map((v) => ({
        nombre: v.nombre,
        rol: v.rol,
        cabina: v.preferencias.claseCabina,
        habitacion: v.preferencias.tipoHabitacion,
        costo: pesos(v.costoTotalIndividual),
        tope: pesos(v.presupuestoMaximo),
        estado: v.excedePresupuesto ? `EXCEDE (+${pesos(v.excedente)})` : 'OK',
        excede: v.excedePresupuesto,
      })),
      innerWidth
    ),
  ];
}

function iniciarTuiApp({ client = new TravelzApiClient(), stdin, stdout, forceTTY = false } = {}) {
  const estado = {
    viajeActivoId: null,
    viajeActivoNombre: null,
    viajeActivoRol: null,
  };

  function sincronizarViajeActivo(viaje) {
    if (!viaje) return;
    estado.viajeActivoId = viaje.id;
    estado.viajeActivoNombre = viaje.nombre || estado.viajeActivoNombre;
    estado.viajeActivoRol = viaje.miRol || estado.viajeActivoRol;
  }

  function limpiarViajeActivo() {
    estado.viajeActivoId = null;
    estado.viajeActivoNombre = null;
    estado.viajeActivoRol = null;
  }

  function requireViajeActivo() {
    if (!estado.viajeActivoId) {
      throw new Error('Primero selecciona o crea un viaje activo');
    }
    return estado.viajeActivoId;
  }

  const app = new TuiApp({
    stdin,
    stdout,
    forceTTY,
    getHeaderInfo: () => {
      const usuario = client.sesionActiva?.usuario;
      const sesionTexto = usuario ? `${usuario.nombre} (${usuario.email})` : 'Ninguna';
      const viajeTexto = estado.viajeActivoId
        ? `${estado.viajeActivoNombre || estado.viajeActivoId.slice(0, 8)} [${estado.viajeActivoRol || estado.viajeActivoId.slice(0, 8)}]`
        : 'Ninguno';
      return {
        subtitulo: 'Cliente Terminal REST (MVP)',
        apiUrl: client.baseUrl,
        sesionTexto,
        viajeTexto,
      };
    },
    onExit: () => {
      process.exit(0);
    },
  });

  function mostrarError(err) {
    if (err instanceof ApiClientError) {
      app.setBanner('error', `[HTTP ${err.status} · ${err.codigo}] ${err.message}`);
    } else {
      app.setBanner('error', err.message || 'Ocurrió un error inesperado');
    }
    app.limpiarModoMenu();
  }

  async function ejecutarAccion(tituloCarga, fn, textoCarga = 'Consultando API REST...') {
    try {
      app.mostrarCargando(tituloCarga, textoCarga);
      await fn();
      if (app.modo === 'cargando') {
        app.limpiarModoMenu();
      }
    } catch (err) {
      mostrarError(err);
    }
  }

  async function seleccionarOpcionCatalogo(viajeId, tituloSelector) {
    const lista = await client.listarOpciones(viajeId);
    if (lista.length === 0) {
      throw new Error('No hay opciones registradas en este viaje');
    }
    const elegida = await app.elegirBoton({
      titulo: tituloSelector,
      subtitulo: 'Elige una opción del catálogo con ↑/↓ y pulsa Enter:',
      opciones: lista.map((o) => ({
        label: `[${o.tipo}] ${o.nombre} · ${o.estado} (${pesos(o.precioVigente)})`,
        hint: `Autor/Estado actual: ${o.estado} | Guardado: ${pesos(o.precioGuardado)} | Vigente: ${pesos(o.precioVigente)}`,
        value: o,
      })),
    });
    if (!elegida) {
      app.setBanner('info', 'Operación cancelada.');
      app.render();
    }
    return elegida;
  }

  // ------------------------- MÓDULO CUENTAS -------------------------
  function crearMenuCuentas() {
    return {
      titulo: '1. Cuentas y sesiones',
      botones: [
        {
          label: 'Registrar usuario',
          hint: 'Crear cuenta nueva y guardar sesión JWT activa',
          onSelect: async () => {
            const datos = await app.mostrarFormulario({
              titulo: 'Registrar usuario',
              textoConfirmar: 'Registrar',
              campos: [
                { name: 'nombre', label: 'Nombre completo', type: 'text', required: true },
                { name: 'email', label: 'Correo electrónico', type: 'text', required: true },
                { name: 'password', label: 'Contraseña (mín. 6 caracteres)', type: 'password', required: true },
                { name: 'tokenInvitacion', label: 'Código de invitación', type: 'text', placeholder: 'Opcional si ya tienes invitación' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Registrando cuenta...', async () => {
              const payload = {
                nombre: datos.nombre,
                email: datos.email,
                password: datos.password,
                ...(datos.tokenInvitacion ? { tokenInvitacion: datos.tokenInvitacion } : {}),
              };
              const res = await client.registrar(payload);
              app.setBanner('ok', `Bienvenido ${res.usuario.nombre} (${res.usuario.email})`);
              app.setVistaResultado({
                titulo: 'Cuenta Registrada y Activa',
                renderLines: (w) => [
                  `${ANSI.green}${ANSI.bold}✓ Sesión iniciada automáticamente${ANSI.reset}`,
                  '',
                  ...formatKeyValues(
                    [
                      { label: 'ID', value: res.usuario.id },
                      { label: 'Nombre', value: res.usuario.nombre },
                      { label: 'Correo', value: res.usuario.email },
                      { label: 'Invitación', value: datos.tokenInvitacion || 'No aplicada' },
                    ],
                    w
                  ),
                ],
              });
            });
          },
        },
        {
          label: 'Iniciar sesión',
          hint: 'Autenticar usuario existente y conservar varias sesiones simultáneas',
          onSelect: async () => {
            const datos = await app.mostrarFormulario({
              titulo: 'Iniciar sesión',
              textoConfirmar: 'Entrar',
              campos: [
                { name: 'email', label: 'Correo electrónico', type: 'text', required: true },
                { name: 'password', label: 'Contraseña', type: 'password', required: true },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Iniciando sesión...', async () => {
              const res = await client.login(datos);
              app.setBanner('ok', `Sesión iniciada como ${res.usuario.nombre}`);
              app.setVistaResultado({
                titulo: 'Sesión Iniciada',
                renderLines: (w) => [
                  `${ANSI.green}${ANSI.bold}✓ Autenticación exitosa${ANSI.reset}`,
                  '',
                  ...formatKeyValues(
                    [
                      { label: 'ID', value: res.usuario.id },
                      { label: 'Nombre', value: res.usuario.nombre },
                      { label: 'Correo', value: res.usuario.email },
                      { label: 'Sesiones guardadas', value: client.listarSesionesGuardadas().length },
                    ],
                    w
                  ),
                ],
              });
            });
          },
        },
        {
          label: 'Cambiar sesión activa',
          hint: 'Alternar entre las cuentas autenticadas en esta terminal',
          onSelect: async () => {
            const sesiones = client.listarSesionesGuardadas();
            if (sesiones.length === 0) {
              app.setBanner('info', 'No hay sesiones guardadas todavía. Inicia sesión primero.');
              app.render();
              return;
            }
            const emailElegido = await app.elegirBoton({
              titulo: 'Cambiar sesión activa',
              subtitulo: 'Selecciona la cuenta que enviará el Bearer JWT:',
              opciones: sesiones.map((s) => {
                const esActiva = s.usuario.email === client.sesionActiva?.usuario?.email;
                return {
                  label: `${s.usuario.nombre} (${s.usuario.email})${esActiva ? ' [ACTUAL]' : ''}`,
                  hint: esActiva ? 'Sesión actualmente activa' : `Cambiar a ${s.usuario.email}`,
                  variant: esActiva ? 'primary' : 'default',
                  value: s.usuario.email,
                };
              }),
            });
            if (!emailElegido) return;
            const sesion = client.cambiarSesion(emailElegido);
            app.setBanner('ok', `Sesión activa: ${sesion.usuario.nombre}`);
            app.setVistaResultado({
              titulo: 'Cambio de Sesión',
              renderLines: (w) =>
                formatKeyValues(
                  [
                    { label: 'Usuario activo', value: sesion.usuario.nombre, color: ANSI.green },
                    { label: 'Correo', value: sesion.usuario.email },
                    { label: 'ID', value: sesion.usuario.id },
                  ],
                  w
                ),
            });
          },
        },
        {
          label: 'Ver mi perfil',
          hint: 'Consultar datos actuales de la cuenta autenticada (GET /cuentas/perfil)',
          onSelect: async () => {
            await ejecutarAccion('Consultando perfil...', async () => {
              const perfil = await client.perfil();
              app.setBanner('ok', 'Perfil cargado desde la API');
              app.setVistaResultado({
                titulo: 'Mi Perfil',
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: perfil.id },
                      { label: 'Nombre', value: perfil.nombre, color: ANSI.bold },
                      { label: 'Correo', value: perfil.email },
                      { label: 'URL Foto', value: perfil.fotoUrl || '(Sin foto)' },
                      { label: 'Registrado', value: perfil.creadoEn || '-' },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Editar mi perfil',
          hint: 'Actualizar nombre o URL de foto de perfil',
          onSelect: async () => {
            let perfil;
            try {
              app.mostrarCargando('Cargando perfil actual...');
              perfil = await client.perfil();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Editar mi perfil',
              textoConfirmar: 'Guardar perfil',
              campos: [
                { name: 'nombre', label: 'Nombre completo', type: 'text', required: true, defaultValue: perfil.nombre },
                {
                  name: 'accionFoto',
                  label: 'Foto de perfil',
                  type: 'select',
                  defaultValue: 'conservar',
                  opciones: [
                    { label: 'Conservar actual', value: 'conservar' },
                    { label: 'Cambiar URL', value: 'actualizar' },
                    { label: 'Quitar foto', value: 'quitar', variant: 'danger' },
                  ],
                },
                {
                  name: 'fotoUrl',
                  label: 'Nueva URL de foto',
                  type: 'text',
                  required: true,
                  defaultValue: perfil.fotoUrl || '',
                  visibleWhen: (v) => v.accionFoto === 'actualizar',
                },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Actualizando perfil...', async () => {
              const payload = { nombre: datos.nombre };
              if (datos.accionFoto === 'quitar') payload.fotoUrl = null;
              if (datos.accionFoto === 'actualizar') payload.fotoUrl = datos.fotoUrl;
              const actualizado = await client.editarPerfil(payload);
              app.setBanner('ok', 'Perfil actualizado correctamente');
              app.setVistaResultado({
                titulo: 'Perfil Actualizado',
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: actualizado.id },
                      { label: 'Nombre', value: actualizado.nombre, color: ANSI.green },
                      { label: 'Correo', value: actualizado.email },
                      { label: 'URL Foto', value: actualizado.fotoUrl || '(Sin foto)' },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Cerrar sesión actual',
          variant: 'danger',
          hint: 'Revocar el JWT actual en el servidor y limpiar esta sesión local',
          onSelect: async () => {
            const confirmar = await app.elegirBoton({
              titulo: 'Cerrar sesión actual',
              subtitulo: '¿Deseas revocar el token JWT en el servidor para la cuenta activa?',
              opciones: [
                { label: 'Sí, cerrar sesión y revocar token', variant: 'danger', value: true },
              ],
            });
            if (!confirmar) return;
            await ejecutarAccion('Cerrando sesión...', async () => {
              await client.logout();
              limpiarViajeActivo();
              app.setBanner('ok', 'Sesión cerrada y token revocado en el servidor');
              app.setVistaResultado({
                titulo: 'Sesión Cerrada',
                renderLines: (w) =>
                  wrapText('El token JWT fue revocado en el servidor. Puedes iniciar sesión con otra cuenta desde el menú Cuentas y sesiones.', w),
              });
            });
          },
        },
        {
          label: '← Volver al menú principal',
          variant: 'accent',
          hint: 'Regresar al menú principal (también funciona Esc o ←)',
          onSelect: () => app.popMenu(),
        },
      ],
    };
  }

  // ------------------------- MÓDULO VIAJES -------------------------
  function crearMenuViajes() {
    return {
      titulo: '2. Viajes e invitaciones',
      botones: [
        {
          label: 'Crear nuevo viaje',
          variant: 'primary',
          hint: 'Crear un viaje colaborativo y asignarte rol PROPIETARIO',
          onSelect: async () => {
            const datos = await app.mostrarFormulario({
              titulo: 'Crear nuevo viaje',
              textoConfirmar: 'Crear viaje',
              campos: [
                { name: 'nombre', label: 'Nombre del viaje', type: 'text', required: true },
                { name: 'destino', label: 'Destino', type: 'text', required: true },
                { name: 'fechaInicio', label: 'Fecha inicio (YYYY-MM-DD)', type: 'text', required: true, defaultValue: fechaFuturaISO(15) },
                { name: 'fechaFin', label: 'Fecha fin (YYYY-MM-DD)', type: 'text', required: true, defaultValue: fechaFuturaISO(19) },
                { name: 'descripcion', label: 'Descripción', type: 'text', placeholder: 'Opcional' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Creando viaje...', async () => {
              const viaje = await client.crearViaje({
                nombre: datos.nombre,
                destino: datos.destino,
                fechaInicio: datos.fechaInicio,
                fechaFin: datos.fechaFin,
                ...(datos.descripcion ? { descripcion: datos.descripcion } : {}),
              });
              sincronizarViajeActivo(viaje);
              app.setBanner('ok', `Viaje creado y activado: ${viaje.nombre}`);
              app.setVistaResultado({
                titulo: `Viaje Activo: ${viaje.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: viaje.id },
                      { label: 'Nombre', value: viaje.nombre, color: ANSI.bold },
                      { label: 'Destino', value: viaje.destino },
                      { label: 'Periodo', value: `${viaje.fechaInicio} -> ${viaje.fechaFin} (${viaje.dias} días / ${viaje.noches} noches)` },
                      { label: 'Mi rol', value: viaje.miRol || 'PROPIETARIO', color: ANSI.green },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Mis viajes / Seleccionar activo',
          hint: 'Listar tus viajes en tabla y elegir cuál queda activo con botones',
          onSelect: async () => {
            let viajes;
            try {
              app.mostrarCargando('Cargando mis viajes...');
              viajes = await client.listarViajes();
            } catch (err) {
              mostrarError(err);
              return;
            }

            const renderLista = (w) => {
              if (viajes.length === 0) {
                return wrapText('No perteneces a ningún viaje todavía. Crea uno nuevo o acepta una invitación.', w);
              }
              return formatTable(
                [
                  { header: 'ID', key: 'idCorto', minWidth: 8 },
                  { header: 'Nombre', key: 'nombre', minWidth: 10 },
                  { header: 'Destino', key: 'destino', minWidth: 10 },
                  { header: 'Fechas', key: 'fechas', minWidth: 14 },
                  { header: 'Rol', key: 'rol', minWidth: 8 },
                  { header: 'Integr.', key: 'integrantes', align: 'right', minWidth: 7 },
                ],
                viajes.map((v) => ({
                  idCorto: v.id.slice(0, 8),
                  nombre: v.nombre,
                  destino: v.destino,
                  fechas: `${v.fechaInicio} -> ${v.fechaFin}`,
                  rol: v.miRol,
                  integrantes: v.integrantes.length,
                })),
                w
              );
            };

            app.setVistaResultado({ titulo: `Mis Viajes (${viajes.length})`, renderLines: renderLista, abrirEnCompacto: false });
            if (viajes.length === 0) {
              app.setBanner('info', 'No tienes viajes registrados aún');
              app.render();
              return;
            }

            const elegido = await app.elegirBoton({
              titulo: 'Seleccionar viaje activo',
              subtitulo: 'Elige un viaje con ↑/↓ y pulsa Enter para activarlo:',
              opciones: viajes.map((v) => ({
                label: `${v.nombre} (${v.destino}) [${v.miRol}]`,
                hint: `${v.fechaInicio} -> ${v.fechaFin} · ${v.integrantes.length} integrante(s)`,
                variant: v.id === estado.viajeActivoId ? 'primary' : 'default',
                value: v,
              })),
            });
            if (elegido) {
              sincronizarViajeActivo(elegido);
              app.setBanner('ok', `Viaje activo: ${elegido.nombre}`);
            } else {
              app.setBanner('info', `Se listaron ${viajes.length} viaje(s)`);
            }
            app.render();
          },
        },
        {
          label: 'Ver detalle del viaje activo',
          hint: 'Ver fechas, descripción e integrantes del viaje seleccionado',
          onSelect: async () => {
            await ejecutarAccion('Cargando detalle del viaje...', async () => {
              const id = requireViajeActivo();
              const viaje = await client.obtenerViaje(id);
              sincronizarViajeActivo(viaje);
              app.setBanner('ok', `Detalle de "${viaje.nombre}"`);
              app.setVistaResultado({
                titulo: `Detalle del Viaje: ${viaje.nombre}`,
                renderLines: (w) => [
                  ...formatKeyValues(
                    [
                      { label: 'ID', value: viaje.id },
                      { label: 'Destino', value: viaje.destino },
                      { label: 'Fechas', value: `${viaje.fechaInicio} -> ${viaje.fechaFin}` },
                      { label: 'Duración', value: `${viaje.dias} días / ${viaje.noches} noches` },
                      { label: 'Mi rol', value: viaje.miRol, color: ANSI.cyan },
                      { label: 'Descripción', value: viaje.descripcion || '(Sin descripción)' },
                    ],
                    w
                  ),
                  '',
                  `${ANSI.bold}${ANSI.cyan}Integrantes (${viaje.integrantes.length})${ANSI.reset}`,
                  ...formatTable(
                    [
                      { header: 'Nombre', key: 'nombre', minWidth: 12 },
                      { header: 'Correo', key: 'email', minWidth: 14 },
                      {
                        header: 'Rol',
                        key: 'rol',
                        minWidth: 9,
                        color: (val) => (val === 'PROPIETARIO' ? ANSI.green : ANSI.cyan),
                      },
                    ],
                    viaje.integrantes,
                    w
                  ),
                ],
              });
            });
          },
        },
        {
          label: 'Editar viaje activo',
          hint: 'Solo PROPIETARIO: modificar nombre, destino, fechas o descripción',
          onSelect: async () => {
            let viaje;
            try {
              const id = requireViajeActivo();
              app.mostrarCargando('Cargando datos actuales del viaje...');
              viaje = await client.obtenerViaje(id);
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Editar viaje activo',
              textoConfirmar: 'Guardar cambios',
              campos: [
                { name: 'nombre', label: 'Nombre del viaje', type: 'text', required: true, defaultValue: viaje.nombre },
                { name: 'destino', label: 'Destino', type: 'text', required: true, defaultValue: viaje.destino },
                { name: 'fechaInicio', label: 'Fecha inicio (YYYY-MM-DD)', type: 'text', required: true, defaultValue: viaje.fechaInicio },
                { name: 'fechaFin', label: 'Fecha fin (YYYY-MM-DD)', type: 'text', required: true, defaultValue: viaje.fechaFin },
                { name: 'descripcion', label: 'Descripción', type: 'text', defaultValue: viaje.descripcion || '' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Actualizando viaje...', async () => {
              const actualizado = await client.editarViaje(viaje.id, {
                nombre: datos.nombre,
                destino: datos.destino,
                fechaInicio: datos.fechaInicio,
                fechaFin: datos.fechaFin,
                ...(datos.descripcion ? { descripcion: datos.descripcion } : {}),
              });
              sincronizarViajeActivo(actualizado);
              app.setBanner('ok', `Viaje actualizado: ${actualizado.nombre}`);
              app.setVistaResultado({
                titulo: `Viaje Actualizado: ${actualizado.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Nombre', value: actualizado.nombre },
                      { label: 'Destino', value: actualizado.destino },
                      { label: 'Fechas', value: `${actualizado.fechaInicio} -> ${actualizado.fechaFin}` },
                      { label: 'Duración', value: `${actualizado.dias} días / ${actualizado.noches} noches` },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Generar invitación',
          hint: 'Solo PROPIETARIO: crear enlace abierto o invitación nominal por correo',
          onSelect: async () => {
            try {
              requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Generar invitación',
              textoConfirmar: 'Generar invitación',
              campos: [
                {
                  name: 'modalidad',
                  label: 'Tipo de invitación',
                  type: 'select',
                  defaultValue: 'abierta',
                  opciones: [
                    { label: 'Enlace abierto de grupo', value: 'abierta' },
                    { label: 'Nominal por correo', value: 'correo' },
                  ],
                },
                {
                  name: 'emailInvitado',
                  label: 'Correo del invitado',
                  type: 'text',
                  required: true,
                  visibleWhen: (v) => v.modalidad === 'correo',
                },
                {
                  name: 'diasVigencia',
                  label: 'Días de vigencia (1 a 90)',
                  type: 'number',
                  required: true,
                  defaultValue: '7',
                },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Generando invitación...', async () => {
              const id = requireViajeActivo();
              const res = await client.crearInvitacion(id, {
                diasVigencia: datos.diasVigencia,
                ...(datos.modalidad === 'correo' ? { emailInvitado: datos.emailInvitado } : {}),
              });
              app.setBanner('ok', 'Invitación generada correctamente');
              app.setVistaResultado({
                titulo: 'Invitación Generada',
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Token / Código', value: res.invitacion.token, color: ANSI.bold },
                      { label: 'Enlace', value: res.enlace, color: ANSI.cyan },
                      { label: 'Invitado', value: res.invitacion.emailInvitado || 'Abierta (cualquier usuario)' },
                      { label: 'Estado', value: res.invitacion.estado, color: ANSI.green },
                      { label: 'Expira', value: res.invitacion.expiraEn },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Aceptar invitación con token',
          hint: 'Unirse como VIAJERO a un viaje usando código o token de invitación',
          onSelect: async () => {
            const datos = await app.mostrarFormulario({
              titulo: 'Aceptar invitación',
              textoConfirmar: 'Unirme al viaje',
              campos: [
                { name: 'token', label: 'Token / código de invitación', type: 'text', required: true },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Aceptando invitación...', async () => {
              const viaje = await client.aceptarInvitacion(datos.token);
              sincronizarViajeActivo(viaje);
              app.setBanner('ok', `Te uniste a "${viaje.nombre}" como VIAJERO`);
              app.setVistaResultado({
                titulo: `Unido al Viaje: ${viaje.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Viaje', value: viaje.nombre, color: ANSI.green },
                      { label: 'Destino', value: viaje.destino },
                      { label: 'Fechas', value: `${viaje.fechaInicio} -> ${viaje.fechaFin}` },
                      { label: 'Rol asignado', value: viaje.miRol || 'VIAJERO' },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Listar / Revocar invitaciones',
          hint: 'Solo PROPIETARIO: ver invitaciones del viaje activo y revocar pendientes',
          onSelect: async () => {
            let invs;
            let viajeId;
            try {
              viajeId = requireViajeActivo();
              app.mostrarCargando('Consultando invitaciones...');
              invs = await client.listarInvitaciones(viajeId);
            } catch (err) {
              mostrarError(err);
              return;
            }

            const renderTablaInvs = (lista, w) =>
              formatTable(
                [
                  {
                    header: 'Estado',
                    key: 'estado',
                    minWidth: 9,
                    color: (v) => (v === 'PENDIENTE' ? ANSI.yellow : v === 'ACEPTADA' ? ANSI.green : ANSI.red),
                  },
                  { header: 'Invitado', key: 'destino', minWidth: 12 },
                  { header: 'Token', key: 'token', minWidth: 12 },
                  { header: 'Expira', key: 'expira', minWidth: 10 },
                ],
                lista.map((inv) => ({
                  estado: inv.estado,
                  destino: inv.emailInvitado || 'Enlace abierto',
                  token: inv.token,
                  expira: String(inv.expiraEn || '').slice(0, 10),
                })),
                w
              );

            app.setVistaResultado({
              titulo: `Invitaciones del Viaje (${invs.length})`,
              renderLines: (w) => renderTablaInvs(invs, w),
              abrirEnCompacto: false,
            });

            const pendientes = invs.filter((i) => i.estado === 'PENDIENTE');
            if (pendientes.length === 0) {
              app.setBanner('info', invs.length ? 'No hay invitaciones PENDIENTES para revocar' : 'Sin invitaciones registradas');
              app.render();
              return;
            }

            const elegida = await app.elegirBoton({
              titulo: 'Revocar invitación pendiente',
              subtitulo: 'Selecciona una invitación para revocarla (o Esc para solo ver la tabla):',
              opciones: pendientes.map((inv) => ({
                label: `[PENDIENTE] ${inv.emailInvitado || 'Enlace abierto'} (${inv.token})`,
                hint: `Revocar invitación ID ${inv.id.slice(0, 8)}`,
                variant: 'danger',
                value: inv,
              })),
            });
            if (!elegida) {
              app.setBanner('info', `Mostrando ${invs.length} invitación(es)`);
              app.render();
              return;
            }
            await ejecutarAccion('Revocando invitación...', async () => {
              const rev = await client.revocarInvitacion(viajeId, elegida.id);
              const actualizadas = await client.listarInvitaciones(viajeId);
              app.setBanner('ok', `Invitación revocada (estado: ${rev.estado})`);
              app.setVistaResultado({
                titulo: `Invitaciones Actualizadas (${actualizadas.length})`,
                renderLines: (w) => renderTablaInvs(actualizadas, w),
              });
            });
          },
        },
        {
          label: 'Remover integrante',
          hint: 'Solo PROPIETARIO: retirar a un viajero del viaje activo',
          onSelect: async () => {
            let viaje;
            try {
              const id = requireViajeActivo();
              app.mostrarCargando('Cargando integrantes...');
              viaje = await client.obtenerViaje(id);
            } catch (err) {
              mostrarError(err);
              return;
            }

            const removibles = viaje.integrantes.filter((i) => i.rol !== 'PROPIETARIO');
            if (removibles.length === 0) {
              app.setBanner('info', 'No hay viajeros adicionales para remover');
              app.limpiarModoMenu();
              return;
            }
            const objetivo = await app.elegirBoton({
              titulo: 'Remover integrante',
              subtitulo: 'Elige el viajero que deseas retirar del viaje:',
              opciones: removibles.map((i) => ({
                label: `${i.nombre} (${i.email}) [${i.rol}]`,
                variant: 'danger',
                value: i,
              })),
            });
            if (!objetivo) return;

            await ejecutarAccion('Removiendo integrante...', async () => {
              const actualizado = await client.removerIntegrante(viaje.id, objetivo.usuarioId);
              app.setBanner('ok', `Integrante ${objetivo.nombre} removido`);
              app.setVistaResultado({
                titulo: `Integrantes Actualizados (${actualizado.integrantes.length})`,
                renderLines: (w) =>
                  formatTable(
                    [
                      { header: 'Nombre', key: 'nombre', minWidth: 12 },
                      { header: 'Correo', key: 'email', minWidth: 14 },
                      { header: 'Rol', key: 'rol', minWidth: 9 },
                    ],
                    actualizado.integrantes,
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Eliminar viaje activo',
          variant: 'danger',
          hint: 'Solo PROPIETARIO: eliminar permanentemente el viaje activo',
          onSelect: async () => {
            let id;
            try {
              id = requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const conf = await app.elegirBoton({
              titulo: 'Confirmar eliminación de viaje',
              subtitulo: `Se eliminará permanentemente el viaje ${estado.viajeActivoNombre || id.slice(0, 8)} y todas sus opciones:`,
              opciones: [
                { label: 'Sí, eliminar viaje permanentemente', variant: 'danger', value: true },
              ],
            });
            if (!conf) return;
            await ejecutarAccion('Eliminando viaje...', async () => {
              await client.eliminarViaje(id);
              const nombreBorrado = estado.viajeActivoNombre || id.slice(0, 8);
              limpiarViajeActivo();
              app.setBanner('ok', `Viaje "${nombreBorrado}" eliminado`);
              app.setVistaResultado({
                titulo: 'Viaje Eliminado',
                renderLines: (w) => wrapText(`El viaje "${nombreBorrado}" se eliminó del servidor.`, w),
              });
            });
          },
        },
        {
          label: '← Volver al menú principal',
          variant: 'accent',
          onSelect: () => app.popMenu(),
        },
      ],
    };
  }

  // ------------------------- MÓDULO OPCIONES -------------------------
  function crearMenuOpciones() {
    return {
      titulo: '3. Catálogo de opciones',
      botones: [
        {
          label: 'Registrar Vuelo',
          variant: 'primary',
          hint: 'Agregar vuelo con tarifas por cabina y costo por maleta',
          onSelect: async () => {
            try {
              requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Registrar Vuelo',
              textoConfirmar: 'Guardar vuelo',
              campos: [
                { name: 'nombre', label: 'Nombre del vuelo', type: 'text', required: true },
                { name: 'aerolinea', label: 'Aerolínea', type: 'text', placeholder: 'Opcional' },
                { name: 'origen', label: 'Origen (ej. MID)', type: 'text', placeholder: 'Opcional' },
                { name: 'destino', label: 'Destino (ej. CUN)', type: 'text', placeholder: 'Opcional' },
                { name: 'economica', label: 'Tarifa Económica (MXN)', type: 'number', required: true },
                { name: 'ejecutiva', label: 'Tarifa Ejecutiva (MXN)', type: 'number', placeholder: 'Enter=igual a Económica' },
                { name: 'primera', label: 'Tarifa Primera (MXN)', type: 'number', placeholder: 'Enter=igual a Ejecutiva' },
                { name: 'costoPorMaleta', label: 'Costo por maleta (MXN)', type: 'number', required: true, defaultValue: '0' },
                { name: 'enlaceProveedor', label: 'Enlace proveedor', type: 'text', placeholder: 'https://... (opcional)' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Registrando vuelo...', async () => {
              const viajeId = requireViajeActivo();
              const ejecutiva = datos.ejecutiva ?? datos.economica;
              const primera = datos.primera ?? ejecutiva;
              const creada = await client.registrarOpcion(viajeId, {
                tipo: 'vuelo',
                nombre: datos.nombre,
                ...(datos.aerolinea ? { aerolinea: datos.aerolinea } : {}),
                ...(datos.origen ? { origen: datos.origen } : {}),
                ...(datos.destino ? { destino: datos.destino } : {}),
                enlaceProveedor: datos.enlaceProveedor || null,
                tarifasPorClase: { economica: datos.economica, ejecutiva, primera },
                costoPorMaleta: datos.costoPorMaleta ?? 0,
              });
              app.setBanner('ok', `Vuelo registrado en estado '${creada.estado}'`);
              app.setVistaResultado({
                titulo: `Vuelo Registrado: ${creada.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: creada.id },
                      { label: 'Estado', value: creada.estado, color: ANSI.yellow },
                      { label: 'Económica', value: pesos(datos.economica) },
                      { label: 'Ejecutiva', value: pesos(ejecutiva) },
                      { label: 'Primera', value: pesos(primera) },
                      { label: 'Por maleta', value: pesos(datos.costoPorMaleta ?? 0) },
                      { label: 'Precio vigente', value: pesos(creada.precioVigente) },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Registrar Hospedaje',
          variant: 'primary',
          hint: 'Agregar hotel/alojamiento con tarifas por noche según habitación',
          onSelect: async () => {
            try {
              requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Registrar Hospedaje',
              textoConfirmar: 'Guardar hospedaje',
              campos: [
                { name: 'nombre', label: 'Nombre del hospedaje', type: 'text', required: true },
                { name: 'zona', label: 'Zona / Ubicación', type: 'text', placeholder: 'Opcional' },
                { name: 'sencilla', label: 'Tarifa noche Sencilla (MXN)', type: 'number', required: true },
                { name: 'doble', label: 'Tarifa noche Doble (MXN)', type: 'number', placeholder: 'Enter=igual a Sencilla' },
                { name: 'compartida', label: 'Tarifa noche Compartida (MXN)', type: 'number', placeholder: 'Enter=igual a Doble' },
                { name: 'enlaceProveedor', label: 'Enlace proveedor', type: 'text', placeholder: 'https://... (opcional)' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Registrando hospedaje...', async () => {
              const viajeId = requireViajeActivo();
              const doble = datos.doble ?? datos.sencilla;
              const compartida = datos.compartida ?? doble;
              const creada = await client.registrarOpcion(viajeId, {
                tipo: 'hospedaje',
                nombre: datos.nombre,
                ...(datos.zona ? { zona: datos.zona } : {}),
                enlaceProveedor: datos.enlaceProveedor || null,
                tarifasPorHabitacion: { sencilla: datos.sencilla, doble, compartida },
              });
              app.setBanner('ok', `Hospedaje registrado en estado '${creada.estado}'`);
              app.setVistaResultado({
                titulo: `Hospedaje Registrado: ${creada.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: creada.id },
                      { label: 'Estado', value: creada.estado, color: ANSI.yellow },
                      { label: 'Sencilla/noche', value: pesos(datos.sencilla) },
                      { label: 'Doble/noche', value: pesos(doble) },
                      { label: 'Compartida/noche', value: pesos(compartida) },
                      { label: 'Precio vigente', value: pesos(creada.precioVigente) },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Registrar Actividad',
          variant: 'primary',
          hint: 'Agregar tour o actividad con costo por persona',
          onSelect: async () => {
            try {
              requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const datos = await app.mostrarFormulario({
              titulo: 'Registrar Actividad',
              textoConfirmar: 'Guardar actividad',
              campos: [
                { name: 'nombre', label: 'Nombre de la actividad', type: 'text', required: true },
                { name: 'costoPorPersona', label: 'Costo por persona (MXN)', type: 'number', required: true },
                { name: 'ubicacion', label: 'Ubicación', type: 'text', placeholder: 'Opcional' },
                { name: 'enlaceProveedor', label: 'Enlace proveedor', type: 'text', placeholder: 'https://... (opcional)' },
              ],
            });
            if (!datos) return;
            await ejecutarAccion('Registrando actividad...', async () => {
              const viajeId = requireViajeActivo();
              const creada = await client.registrarOpcion(viajeId, {
                tipo: 'actividad',
                nombre: datos.nombre,
                ...(datos.ubicacion ? { ubicacion: datos.ubicacion } : {}),
                enlaceProveedor: datos.enlaceProveedor || null,
                costoPorPersona: datos.costoPorPersona,
              });
              app.setBanner('ok', `Actividad registrada en estado '${creada.estado}'`);
              app.setVistaResultado({
                titulo: `Actividad Registrada: ${creada.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'ID', value: creada.id },
                      { label: 'Estado', value: creada.estado, color: ANSI.yellow },
                      { label: 'Costo/persona', value: pesos(creada.precioVigente) },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Listar / Filtrar catálogo',
          hint: 'Filtrar opciones del viaje activo por tipo y estado',
          onSelect: async () => {
            try {
              requireViajeActivo();
            } catch (err) {
              mostrarError(err);
              return;
            }
            const filtros = await app.mostrarFormulario({
              titulo: 'Filtrar catálogo de opciones',
              textoConfirmar: 'Consultar catálogo',
              campos: [
                {
                  name: 'tipo',
                  label: 'Tipo de opción',
                  type: 'select',
                  defaultValue: '',
                  opciones: [
                    { label: 'Todos', value: '' },
                    { label: 'Vuelo', value: 'vuelo' },
                    { label: 'Hospedaje', value: 'hospedaje' },
                    { label: 'Actividad', value: 'actividad' },
                  ],
                },
                {
                  name: 'estado',
                  label: 'Estado',
                  type: 'select',
                  defaultValue: '',
                  opciones: [
                    { label: 'Todos', value: '' },
                    { label: 'Idea', value: 'Idea' },
                    { label: 'Considerando', value: 'Considerando' },
                    { label: 'Favorito', value: 'Favorito' },
                    { label: 'Seleccionado', value: 'Seleccionado' },
                    { label: 'Reservado', value: 'Reservado' },
                    { label: 'Descartado', value: 'Descartado' },
                  ],
                },
              ],
            });
            if (!filtros) return;
            await ejecutarAccion('Consultando catálogo...', async () => {
              const viajeId = requireViajeActivo();
              const lista = await client.listarOpciones(viajeId, filtros);
              app.setBanner('ok', `${lista.length} opción(es) encontrada(s)`);
              app.setVistaResultado({
                titulo: `Catálogo (${lista.length} opciones)`,
                renderLines: (w) =>
                  formatTable(
                    [
                      { header: 'Tipo', key: 'tipo', minWidth: 6 },
                      { header: 'Nombre', key: 'nombre', minWidth: 10 },
                      {
                        header: 'Estado',
                        key: 'estado',
                        minWidth: 8,
                        color: (v) => colorEstadoOpcion(v),
                      },
                      { header: 'Guardado', key: 'guardado', align: 'right', minWidth: 8 },
                      { header: 'Pagado', key: 'pagado', align: 'right', minWidth: 8 },
                      { header: 'Vigente', key: 'vigente', align: 'right', minWidth: 8 },
                    ],
                    lista.map((o) => ({
                      tipo: o.tipo,
                      nombre: o.nombre,
                      estado: o.estado,
                      guardado: pesos(o.precioGuardado),
                      pagado: o.precioPagado !== null ? pesos(o.precioPagado) : '-',
                      vigente: pesos(o.precioVigente),
                    })),
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Cambiar estado de opción',
          hint: 'Mover una opción por el ciclo de 6 estados (exige precioPagado al reservar)',
          onSelect: async () => {
            let viajeId;
            let elegida;
            try {
              viajeId = requireViajeActivo();
              app.mostrarCargando('Cargando opciones...');
              elegida = await seleccionarOpcionCatalogo(viajeId, 'Cambiar estado: elige una opción');
            } catch (err) {
              mostrarError(err);
              return;
            }
            if (!elegida) return;

            const datos = await app.mostrarFormulario({
              titulo: `Estado: ${elegida.nombre}`,
              subtitulo: `Tipo: ${elegida.tipo} · Estado actual: ${elegida.estado}`,
              textoConfirmar: 'Aplicar estado',
              campos: [
                {
                  name: 'estado',
                  label: 'Nuevo estado',
                  type: 'select',
                  defaultValue: elegida.estado,
                  opciones: [
                    { label: 'Idea', value: 'Idea' },
                    { label: 'Considerando', value: 'Considerando' },
                    { label: 'Favorito', value: 'Favorito' },
                    { label: 'Seleccionado', value: 'Seleccionado', variant: 'default' },
                    { label: 'Reservado', value: 'Reservado', variant: 'primary' },
                    { label: 'Descartado', value: 'Descartado', variant: 'danger' },
                  ],
                },
                {
                  name: 'precioPagado',
                  label:
                    elegida.tipo === 'hospedaje'
                      ? 'Precio pagado (obligatorio para Reservado)'
                      : 'Precio pagado total (obligatorio para Reservado)',
                  type: 'number',
                  required: true,
                  defaultValue: elegida.precioPagado !== null ? String(elegida.precioPagado) : '',
                  visibleWhen: (v) => v.estado === 'Reservado',
                },
                {
                  name: 'modalidadPrecioPagado',
                  label: 'Modalidad de precio pagado en hospedaje',
                  type: 'select',
                  defaultValue: elegida.modalidadPrecioPagado || 'por_noche',
                  visibleWhen: (v) => v.estado === 'Reservado' && elegida.tipo === 'hospedaje',
                  opciones: [
                    { label: 'Por noche (por_noche)', value: 'por_noche' },
                    { label: 'Total estancia (total_estancia)', value: 'total_estancia' },
                  ],
                },
              ],
            });
            if (!datos) return;

            await ejecutarAccion('Actualizando estado...', async () => {
              const actualizada = await client.cambiarEstadoOpcion(viajeId, elegida.id, {
                estado: datos.estado,
                ...(datos.estado === 'Reservado'
                  ? {
                      precioPagado: datos.precioPagado,
                      ...(elegida.tipo === 'hospedaje' && datos.modalidadPrecioPagado
                        ? { modalidadPrecioPagado: datos.modalidadPrecioPagado }
                        : {}),
                    }
                  : {}),
              });
              app.setBanner('ok', `Estado actualizado a '${actualizada.estado}'`);
              app.setVistaResultado({
                titulo: `Estado Actualizado: ${actualizada.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Opción', value: actualizada.nombre },
                      { label: 'Tipo', value: actualizada.tipo },
                      { label: 'Nuevo estado', value: actualizada.estado, color: colorEstadoOpcion(actualizada.estado) },
                      { label: 'Precio guardado', value: pesos(actualizada.precioGuardado) },
                      { label: 'Precio pagado', value: actualizada.precioPagado !== null ? pesos(actualizada.precioPagado) : '-' },
                      { label: 'Precio vigente', value: pesos(actualizada.precioVigente), color: ANSI.bold },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Actualizar precios de opción',
          hint: 'Editar precioGuardado o precioPagado de una opción existente',
          onSelect: async () => {
            let viajeId;
            let elegida;
            try {
              viajeId = requireViajeActivo();
              app.mostrarCargando('Cargando opciones...');
              elegida = await seleccionarOpcionCatalogo(viajeId, 'Actualizar precios: elige una opción');
            } catch (err) {
              mostrarError(err);
              return;
            }
            if (!elegida) return;

            const datos = await app.mostrarFormulario({
              titulo: `Precios: ${elegida.nombre}`,
              textoConfirmar: 'Guardar precios',
              campos: [
                {
                  name: 'precioGuardado',
                  label: 'Nuevo precio guardado/cotizado (MXN)',
                  type: 'number',
                  defaultValue: String(elegida.precioGuardado ?? ''),
                },
                {
                  name: 'precioPagado',
                  label: 'Nuevo precio pagado (MXN, opcional)',
                  type: 'number',
                  defaultValue: elegida.precioPagado !== null ? String(elegida.precioPagado) : '',
                },
              ],
            });
            if (!datos) return;

            await ejecutarAccion('Actualizando precios...', async () => {
              const payload = {};
              if (datos.precioGuardado !== null) payload.precioGuardado = datos.precioGuardado;
              if (datos.precioPagado !== null) payload.precioPagado = datos.precioPagado;
              const actualizada = await client.actualizarPreciosOpcion(viajeId, elegida.id, payload);
              app.setBanner('ok', `Precios actualizados · Vigente: ${pesos(actualizada.precioVigente)}`);
              app.setVistaResultado({
                titulo: `Precios Actualizados: ${actualizada.nombre}`,
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Opción', value: actualizada.nombre },
                      { label: 'Estado', value: actualizada.estado },
                      { label: 'Guardado', value: pesos(actualizada.precioGuardado) },
                      { label: 'Pagado', value: actualizada.precioPagado !== null ? pesos(actualizada.precioPagado) : '-' },
                      { label: 'Vigente', value: pesos(actualizada.precioVigente), color: ANSI.green },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Eliminar opción',
          variant: 'danger',
          hint: 'Propietario o autor: eliminar una opción del catálogo',
          onSelect: async () => {
            let viajeId;
            let elegida;
            try {
              viajeId = requireViajeActivo();
              app.mostrarCargando('Cargando opciones...');
              elegida = await seleccionarOpcionCatalogo(viajeId, 'Eliminar opción del catálogo');
            } catch (err) {
              mostrarError(err);
              return;
            }
            if (!elegida) return;

            const conf = await app.elegirBoton({
              titulo: 'Confirmar eliminación',
              subtitulo: `¿Seguro que deseas eliminar "${elegida.nombre}" (${elegida.estado})?`,
              opciones: [{ label: 'Sí, eliminar opción', variant: 'danger', value: true }],
            });
            if (!conf) return;

            await ejecutarAccion('Eliminando opción...', async () => {
              await client.eliminarOpcion(viajeId, elegida.id);
              app.setBanner('ok', `Opción "${elegida.nombre}" eliminada`);
              app.setVistaResultado({
                titulo: 'Opción Eliminada',
                renderLines: (w) => wrapText(`La opción "${elegida.nombre}" fue eliminada del catálogo.`, w),
              });
            });
          },
        },
        {
          label: '← Volver al menú principal',
          variant: 'accent',
          onSelect: () => app.popMenu(),
        },
      ],
    };
  }

  // ------------------------- MÓDULO PRESUPUESTO -------------------------
  function crearMenuPresupuesto() {
    return {
      titulo: '4. Preferencias y presupuesto',
      botones: [
        {
          label: 'Configurar mis preferencias',
          variant: 'primary',
          hint: 'Definir presupuesto máximo, clase de cabina, maletas y tipo de habitación',
          onSelect: async () => {
            let viajeId;
            let actual;
            try {
              viajeId = requireViajeActivo();
              app.mostrarCargando('Cargando tus preferencias...');
              actual = await client.obtenerMisPreferencias(viajeId);
            } catch (err) {
              mostrarError(err);
              return;
            }

            const datos = await app.mostrarFormulario({
              titulo: 'Mis Preferencias de Viaje',
              textoConfirmar: 'Guardar preferencias',
              campos: [
                {
                  name: 'presupuestoMaximo',
                  label: 'Presupuesto máximo personal (MXN)',
                  type: 'number',
                  required: true,
                  defaultValue: String(actual.presupuestoMaximo ?? 0),
                },
                {
                  name: 'claseCabina',
                  label: 'Clase de cabina en vuelos',
                  type: 'select',
                  defaultValue: actual.claseCabina || 'economica',
                  opciones: [
                    { label: 'Económica', value: 'economica' },
                    { label: 'Ejecutiva', value: 'ejecutiva' },
                    { label: 'Primera', value: 'primera' },
                  ],
                },
                {
                  name: 'maletas',
                  label: 'Cantidad de maletas documentadas',
                  type: 'number',
                  required: true,
                  defaultValue: String(actual.maletas ?? 0),
                },
                {
                  name: 'tipoHabitacion',
                  label: 'Tipo de habitación preferida',
                  type: 'select',
                  defaultValue: actual.tipoHabitacion || 'doble',
                  opciones: [
                    { label: 'Sencilla (1 ocup.)', value: 'sencilla' },
                    { label: 'Doble (2 ocup.)', value: 'doble' },
                    { label: 'Compartida (4 ocup.)', value: 'compartida' },
                  ],
                },
              ],
            });
            if (!datos) return;

            await ejecutarAccion('Guardando preferencias...', async () => {
              const guardadas = await client.guardarMisPreferencias(viajeId, {
                presupuestoMaximo: datos.presupuestoMaximo,
                claseCabina: datos.claseCabina,
                maletas: datos.maletas,
                tipoHabitacion: datos.tipoHabitacion,
              });
              app.setBanner('ok', 'Preferencias actualizadas');
              app.setVistaResultado({
                titulo: 'Preferencias Guardadas',
                renderLines: (w) =>
                  formatKeyValues(
                    [
                      { label: 'Tope máximo', value: `${pesos(guardadas.presupuestoMaximo)} MXN`, color: ANSI.bold },
                      { label: 'Clase de cabina', value: guardadas.claseCabina },
                      { label: 'Maletas', value: guardadas.maletas },
                      { label: 'Tipo habitación', value: guardadas.tipoHabitacion },
                    ],
                    w
                  ),
              });
            });
          },
        },
        {
          label: 'Ver Mi Presupuesto Individual',
          hint: 'Calcular tu costo individual según tus preferencias y opciones elegidas',
          onSelect: async () => {
            await ejecutarAccion('Calculando tu presupuesto individual...', async () => {
              const viajeId = requireViajeActivo();
              const resumen = await client.obtenerMiPresupuesto(viajeId);
              app.setBanner(
                resumen.excedePresupuesto ? 'error' : 'ok',
                resumen.excedePresupuesto
                  ? `Excedes tu presupuesto por ${pesos(resumen.excedente)} MXN`
                  : `Dentro de presupuesto · Total ${pesos(resumen.costoTotalIndividual)} MXN`
              );
              app.setVistaResultado({
                titulo: 'Mi Presupuesto Individual',
                renderLines: (w) => renderSeccionResumenIndividual(resumen, w),
              });
            });
          },
        },
        {
          label: 'Ver Presupuesto Grupal (Propietario)',
          hint: 'Solo PROPIETARIO: vista consolidada por viajero y total del grupo',
          onSelect: async () => {
            await ejecutarAccion('Calculando presupuesto grupal...', async () => {
              const viajeId = requireViajeActivo();
              const grupal = await client.obtenerPresupuestoGrupal(viajeId);
              app.setBanner(
                'ok',
                `Total grupal: ${pesos(grupal.presupuestoTotalViaje)} MXN · Con excedente: ${grupal.integrantesConExcedente}`
              );
              app.setVistaResultado({
                titulo: 'Presupuesto Grupal Consolidado',
                renderLines: (w) => renderSeccionPresupuestoGrupal(grupal, w),
              });
            });
          },
        },
        {
          label: '← Volver al menú principal',
          variant: 'accent',
          onSelect: () => app.popMenu(),
        },
      ],
    };
  }

  // ------------------------- MENÚ PRINCIPAL -------------------------
  const menuPrincipal = {
    titulo: 'Menú Principal',
    botones: [
      {
        label: '1. Cuentas y sesiones',
        hint: 'Registrar usuarios, iniciar/cambiar sesión JWT, perfil y logout',
        onSelect: () => app.pushMenu(crearMenuCuentas()),
      },
      {
        label: '2. Viajes e invitaciones',
        hint: 'Crear viajes, listar, seleccionar activo, invitar y remover integrantes',
        onSelect: () => app.pushMenu(crearMenuViajes()),
      },
      {
        label: '3. Catálogo de opciones y estados',
        hint: 'Registrar vuelos/hospedajes/actividades, filtrar, cambiar estado y precios',
        onSelect: () => app.pushMenu(crearMenuOpciones()),
      },
      {
        label: '4. Preferencias y presupuesto',
        hint: 'Configurar preferencias individuales y ver cálculo individual o grupal',
        onSelect: () => app.pushMenu(crearMenuPresupuesto()),
      },
      {
        label: '5. Ejecutar Demo Automática',
        variant: 'primary',
        hint: 'Ejecutar escenario completo Omar, Roberto y Bernardo contra la API REST',
        onSelect: async () => {
          await ejecutarAccion(
            'Ejecutando Demo End-to-End...',
            async () => {
              const demo = await ejecutarEscenarioDemo(client, {
                silencioso: true,
                onPaso: (paso) => app.mostrarCargando('Ejecutando Demo End-to-End...', paso),
              });
              sincronizarViajeActivo(demo.viaje);
              app.setBanner(
                'ok',
                `Demo completada · Total grupal: ${pesos(demo.grupal.presupuestoTotalViaje)} MXN`
              );
              app.setVistaResultado({
                titulo: 'Reporte Demo End-to-End (Omar, Roberto y Bernardo)',
                renderLines: (w) => {
                  const out = [
                    `${ANSI.bold}${ANSI.cyan}Validaciones ejecutadas vía HTTP REST${ANSI.reset}`,
                    ...demo.eventos.map((e) => `  ${ANSI.green}✓${ANSI.reset} ${e}`),
                    '',
                  ];

                  for (const item of demo.resumenesIndividuales) {
                    out.push(...renderSeccionResumenIndividual(item.resumen, w, item.nombre));
                    out.push('');
                  }

                  out.push(`${ANSI.bold}${ANSI.cyan}Presupuesto Grupal Consolidado (Propietario)${ANSI.reset}`);
                  out.push(
                    ...renderSeccionPresupuestoGrupal(
                      demo.grupal,
                      w,
                      `${demo.viaje.nombre} (${demo.viaje.dias}d / ${demo.viaje.noches}n)`
                    )
                  );
                  return out;
                },
              });
            },
            'Iniciando escenario automático...'
          );
        },
      },
      {
        label: '0. Salir',
        variant: 'danger',
        hint: 'Cerrar el cliente temporal y restaurar tu terminal',
        onSelect: () => {
          app.stop();
          if (app.onExit) {
            app.onExit();
          }
        },
      },
    ],
  };

  app.start(menuPrincipal);
  return { app, client, estado };
}

if (require.main === module) {
  iniciarTuiApp();
}

module.exports = { iniciarTuiApp };
