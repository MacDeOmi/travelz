const readline = require('node:readline/promises');
const { stdin: input, stdout: output } = require('node:process');
const { TravelzApiClient, ApiClientError } = require('./apiClient');
const { ejecutarEscenarioDemo } = require('./demoSeed');

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
};

function pesos(v) {
  return `$${Number(v).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function preguntar(rl, texto, defecto = null) {
  const sufijo = defecto !== null ? ` [${defecto}]` : '';
  const resp = (await rl.question(`${texto}${sufijo}: `)).trim();
  return resp === '' && defecto !== null ? String(defecto) : resp;
}

async function preguntarNumero(rl, texto, defecto = null) {
  const valor = await preguntar(rl, texto, defecto);
  const num = Number(valor);
  if (!Number.isFinite(num)) {
    throw new Error(`'${valor}' no es un número válido`);
  }
  return num;
}

async function menuCuentas(rl, client) {
  console.log(`\n${C.cyan}--- Cuentas y Sesión ---${C.reset}`);
  console.log('1. Registrar usuario');
  console.log('2. Iniciar sesión');
  console.log('3. Cambiar entre sesiones abiertas');
  console.log('4. Ver / editar mi perfil');
  console.log('5. Cerrar sesión actual (revocar token)');
  console.log('0. Volver');

  const op = await preguntar(rl, 'Elige una opción');
  if (op === '1') {
    const nombre = await preguntar(rl, 'Nombre completo');
    const email = await preguntar(rl, 'Correo electrónico');
    const password = await preguntar(rl, 'Contraseña (mín. 6 caracteres)');
    const tokenInvitacion = await preguntar(rl, 'Código de invitación (Enter para omitir)', '');
    const res = await client.registrar({
      nombre,
      email,
      password,
      ...(tokenInvitacion ? { tokenInvitacion } : {}),
    });
    console.log(`${C.green}✓ Bienvenido ${res.usuario.nombre} (${res.usuario.email})${C.reset}`);
  } else if (op === '2') {
    const email = await preguntar(rl, 'Correo electrónico');
    const password = await preguntar(rl, 'Contraseña');
    const res = await client.login({ email, password });
    console.log(`${C.green}✓ Sesión iniciada como ${res.usuario.nombre}${C.reset}`);
  } else if (op === '3') {
    const sesiones = client.listarSesionesGuardadas();
    if (sesiones.length === 0) {
      console.log(`${C.yellow}No hay sesiones guardadas todavía.${C.reset}`);
      return;
    }
    sesiones.forEach((s, idx) => {
      console.log(`${idx + 1}. ${s.usuario.nombre} (${s.usuario.email})`);
    });
    const idx = (await preguntarNumero(rl, 'Número de sesión')) - 1;
    if (!sesiones[idx]) throw new Error('Selección inválida');
    client.cambiarSesion(sesiones[idx].usuario.email);
    console.log(`${C.green}✓ Sesión activa: ${sesiones[idx].usuario.nombre}${C.reset}`);
  } else if (op === '4') {
    const perfil = await client.perfil();
    console.log('Perfil actual:', perfil);
    const editar = await preguntar(rl, '¿Deseas editarlo? (s/N)', 'n');
    if (editar.toLowerCase() === 's') {
      const nombre = await preguntar(rl, 'Nuevo nombre', perfil.nombre);
      const fotoUrlInput = await preguntar(
        rl,
        'Nueva URL de foto (Enter=conservar, -=quitar)',
        ''
      );
      const payload = { nombre };
      if (fotoUrlInput === '-') {
        payload.fotoUrl = null;
      } else if (fotoUrlInput !== '') {
        payload.fotoUrl = fotoUrlInput;
      }
      const actualizado = await client.editarPerfil(payload);
      console.log(`${C.green}✓ Perfil actualizado:${C.reset}`, actualizado);
    }
  } else if (op === '5') {
    await client.logout();
    console.log(`${C.green}✓ Sesión cerrada y token revocado en el servidor${C.reset}`);
  }
}

async function menuViajes(rl, client, estado) {
  console.log(`\n${C.cyan}--- Viajes e Integrantes ---${C.reset}`);
  console.log('1. Crear viaje');
  console.log('2. Listar mis viajes y seleccionar viaje activo');
  console.log('3. Ver detalle del viaje activo');
  console.log('4. Editar viaje activo (Solo Propietario)');
  console.log('5. Generar invitación (correo o código abierto)');
  console.log('6. Aceptar invitación con código/token');
  console.log('7. Revocar invitación pendiente (Solo Propietario)');
  console.log('8. Remover integrante (Solo Propietario)');
  console.log('9. Eliminar viaje activo (Solo Propietario)');
  console.log('0. Volver');

  const op = await preguntar(rl, 'Elige una opción');
  if (op === '1') {
    const nombre = await preguntar(rl, 'Nombre del viaje');
    const destino = await preguntar(rl, 'Destino');
    const fechaInicio = await preguntar(rl, 'Fecha inicio (YYYY-MM-DD)');
    const fechaFin = await preguntar(rl, 'Fecha fin (YYYY-MM-DD)');
    const descripcion = await preguntar(rl, 'Descripción (opcional)', '');
    const viaje = await client.crearViaje({
      nombre,
      destino,
      fechaInicio,
      fechaFin,
      ...(descripcion ? { descripcion } : {}),
    });
    estado.viajeActivoId = viaje.id;
    console.log(`${C.green}✓ Viaje creado y seleccionado:${C.reset} ${viaje.nombre} (${viaje.noches} noches)`);
  } else if (op === '2') {
    const viajes = await client.listarViajes();
    if (viajes.length === 0) {
      console.log(`${C.yellow}No perteneces a ningún viaje todavía.${C.reset}`);
      return;
    }
    console.table(
      viajes.map((v, i) => ({
        '#': i + 1,
        ID: v.id.slice(0, 8),
        Nombre: v.nombre,
        Destino: v.destino,
        Fechas: `${v.fechaInicio} -> ${v.fechaFin}`,
        MiRol: v.miRol,
        Integrantes: v.integrantes.length,
      }))
    );
    const num = await preguntar(rl, 'Número de viaje a activar (Enter para omitir)', '');
    if (num) {
      const elegido = viajes[Number(num) - 1];
      if (!elegido) throw new Error('Índice de viaje inválido');
      estado.viajeActivoId = elegido.id;
      console.log(`${C.green}✓ Viaje activo: ${elegido.nombre}${C.reset}`);
    }
  } else if (op === '6') {
    const token = await preguntar(rl, 'Token / código de invitación');
    const viaje = await client.aceptarInvitacion(token);
    estado.viajeActivoId = viaje.id;
    console.log(`${C.green}✓ Te uniste al viaje '${viaje.nombre}' como VIAJERO${C.reset}`);
  } else {
    if (!estado.viajeActivoId) {
      throw new Error('Primero selecciona o crea un viaje activo');
    }
    const id = estado.viajeActivoId;
    if (op === '3') {
      const viaje = await client.obtenerViaje(id);
      console.log(viaje);
    } else if (op === '4') {
      const nombre = await preguntar(rl, 'Nuevo nombre (Enter para omitir)', '');
      const destino = await preguntar(rl, 'Nuevo destino (Enter para omitir)', '');
      const fechaInicio = await preguntar(rl, 'Nueva fecha inicio YYYY-MM-DD (Enter omitir)', '');
      const fechaFin = await preguntar(rl, 'Nueva fecha fin YYYY-MM-DD (Enter omitir)', '');
      const payload = {};
      if (nombre) payload.nombre = nombre;
      if (destino) payload.destino = destino;
      if (fechaInicio) payload.fechaInicio = fechaInicio;
      if (fechaFin) payload.fechaFin = fechaFin;
      const actualizado = await client.editarViaje(id, payload);
      console.log(`${C.green}✓ Viaje actualizado:${C.reset} ${actualizado.nombre} (${actualizado.destino})`);
    } else if (op === '5') {
      const emailInvitado = await preguntar(
        rl,
        'Correo del invitado (Enter para enlace abierto de grupo)',
        ''
      );
      const res = await client.crearInvitacion(
        id,
        emailInvitado ? { emailInvitado } : {}
      );
      console.log(`${C.green}✓ Invitación creada:${C.reset}`);
      console.log(`  Token/Código: ${C.bold}${res.invitacion.token}${C.reset}`);
      console.log(`  Enlace:       ${res.enlace}`);
    } else if (op === '7') {
      const invs = await client.listarInvitaciones(id);
      if (invs.length === 0) {
        console.log(`${C.yellow}No hay invitaciones registradas.${C.reset}`);
        return;
      }
      invs.forEach((inv, idx) => {
        console.log(
          `${idx + 1}. [${inv.estado}] ${inv.emailInvitado || 'Enlace abierto'} (Token: ${inv.token})`
        );
      });
      const num = (await preguntarNumero(rl, 'Número de invitación a revocar')) - 1;
      const elegida = invs[num];
      if (!elegida) throw new Error('Invitación inválida');
      const rev = await client.revocarInvitacion(id, elegida.id);
      console.log(`${C.green}✓ Invitación revocada (estado: ${rev.estado})${C.reset}`);
    } else if (op === '8') {
      const viaje = await client.obtenerViaje(id);
      viaje.integrantes.forEach((i, idx) => {
        console.log(`${idx + 1}. ${i.nombre} (${i.email}) [${i.rol}]`);
      });
      const num = (await preguntarNumero(rl, 'Número de integrante a remover')) - 1;
      const objetivo = viaje.integrantes[num];
      if (!objetivo) throw new Error('Integrante inválido');
      await client.removerIntegrante(id, objetivo.usuarioId);
      console.log(`${C.green}✓ Integrante ${objetivo.nombre} removido${C.reset}`);
    } else if (op === '9') {
      const conf = await preguntar(rl, '¿Seguro que deseas eliminar este viaje? (s/N)', 'n');
      if (conf.toLowerCase() === 's') {
        await client.eliminarViaje(id);
        estado.viajeActivoId = null;
        console.log(`${C.green}✓ Viaje eliminado${C.reset}`);
      }
    }
  }
}

async function menuOpciones(rl, client, estado) {
  if (!estado.viajeActivoId) {
    throw new Error('Primero selecciona o crea un viaje activo');
  }
  const viajeId = estado.viajeActivoId;

  console.log(`\n${C.cyan}--- Catálogo de Opciones y Estados ---${C.reset}`);
  console.log('1. Registrar Vuelo');
  console.log('2. Registrar Hospedaje');
  console.log('3. Registrar Actividad');
  console.log('4. Listar / Filtrar opciones');
  console.log('5. Cambiar estado de una opción (Ciclo de 6 estados)');
  console.log('6. Actualizar precios de una opción');
  console.log('7. Eliminar una opción');
  console.log('0. Volver');

  const op = await preguntar(rl, 'Elige una opción');
  if (op === '1') {
    const nombre = await preguntar(rl, 'Nombre del vuelo');
    const economica = await preguntarNumero(rl, 'Tarifa Económica');
    const ejecutiva = await preguntarNumero(rl, 'Tarifa Ejecutiva', economica);
    const primera = await preguntarNumero(rl, 'Tarifa Primera', ejecutiva);
    const costoPorMaleta = await preguntarNumero(rl, 'Costo por maleta', 0);
    const enlaceProveedor = await preguntar(rl, 'Enlace al proveedor (opcional)', '');
    const creada = await client.registrarOpcion(viajeId, {
      tipo: 'vuelo',
      nombre,
      enlaceProveedor: enlaceProveedor || null,
      tarifasPorClase: { economica, ejecutiva, primera },
      costoPorMaleta,
    });
    console.log(`${C.green}✓ Vuelo registrado en estado '${creada.estado}' (ID: ${creada.id.slice(0, 8)})${C.reset}`);
  } else if (op === '2') {
    const nombre = await preguntar(rl, 'Nombre del hospedaje');
    const sencilla = await preguntarNumero(rl, 'Tarifa por noche (Sencilla)');
    const doble = await preguntarNumero(rl, 'Tarifa por noche (Doble)', sencilla);
    const compartida = await preguntarNumero(rl, 'Tarifa por noche (Compartida)', doble);
    const enlaceProveedor = await preguntar(rl, 'Enlace al proveedor (opcional)', '');
    const creada = await client.registrarOpcion(viajeId, {
      tipo: 'hospedaje',
      nombre,
      enlaceProveedor: enlaceProveedor || null,
      tarifasPorHabitacion: { sencilla, doble, compartida },
    });
    console.log(`${C.green}✓ Hospedaje registrado en estado '${creada.estado}'${C.reset}`);
  } else if (op === '3') {
    const nombre = await preguntar(rl, 'Nombre de la actividad');
    const costoPorPersona = await preguntarNumero(rl, 'Costo por persona');
    const enlaceProveedor = await preguntar(rl, 'Enlace al proveedor (opcional)', '');
    const creada = await client.registrarOpcion(viajeId, {
      tipo: 'actividad',
      nombre,
      enlaceProveedor: enlaceProveedor || null,
      costoPorPersona,
    });
    console.log(`${C.green}✓ Actividad registrada en estado '${creada.estado}'${C.reset}`);
  } else if (op === '4') {
    const tipo = await preguntar(rl, 'Filtrar por tipo (vuelo/hospedaje/actividad, Enter=todos)', '');
    const estadoFiltro = await preguntar(
      rl,
      'Filtrar por estado (Idea/Considerando/Favorito/Seleccionado/Reservado/Descartado, Enter=todos)',
      ''
    );
    const lista = await client.listarOpciones(viajeId, { tipo, estado: estadoFiltro });
    if (lista.length === 0) {
      console.log(`${C.yellow}No hay opciones que coincidan.${C.reset}`);
      return;
    }
    console.table(
      lista.map((o, i) => ({
        '#': i + 1,
        ID: o.id.slice(0, 8),
        Tipo: o.tipo,
        Nombre: o.nombre,
        Estado: o.estado,
        Guardado: pesos(o.precioGuardado),
        Pagado: o.precioPagado !== null ? pesos(o.precioPagado) : '-',
        Vigente: pesos(o.precioVigente),
      }))
    );
  } else if (op === '5' || op === '6' || op === '7') {
    const lista = await client.listarOpciones(viajeId);
    if (lista.length === 0) throw new Error('No hay opciones en este viaje');
    lista.forEach((o, i) => {
      console.log(`${i + 1}. [${o.tipo}] ${o.nombre} -> Estado: ${o.estado} | Vigente: ${pesos(o.precioVigente)}`);
    });
    const idx = (await preguntarNumero(rl, 'Selecciona número de opción')) - 1;
    const elegida = lista[idx];
    if (!elegida) throw new Error('Opción inválida');

    if (op === '5') {
      const nuevoEstado = await preguntar(
        rl,
        'Nuevo estado (Idea/Considerando/Favorito/Seleccionado/Reservado/Descartado)'
      );
      let precioPagado = null;
      let modalidadPrecioPagado = null;
      if (nuevoEstado.trim().toLowerCase() === 'reservado') {
        const etiquetaPrecio =
          elegida.tipo === 'hospedaje'
            ? 'Precio pagado (obligatorio para Reservado)'
            : 'Precio pagado total (obligatorio para Reservado)';
        const resp = await preguntar(rl, etiquetaPrecio, '');
        precioPagado = resp === '' ? null : Number(resp);
        if (elegida.tipo === 'hospedaje') {
          modalidadPrecioPagado = await preguntar(
            rl,
            'Modalidad en hospedaje (por_noche / total_estancia)',
            'por_noche'
          );
        }
      }
      const actualizada = await client.cambiarEstadoOpcion(viajeId, elegida.id, {
        estado: nuevoEstado,
        ...(precioPagado !== null ? { precioPagado } : {}),
        ...(modalidadPrecioPagado ? { modalidadPrecioPagado } : {}),
      });
      console.log(`${C.green}✓ Estado actualizado a '${actualizada.estado}'${C.reset}`);
    } else if (op === '6') {
      const nuevoPrecio = await preguntar(rl, 'Nuevo precio guardado/actual (Enter para omitir)', '');
      const nuevoPagado = await preguntar(rl, 'Nuevo precio pagado (Enter para omitir)', '');
      const payload = {};
      if (nuevoPrecio !== '') payload.precioGuardado = Number(nuevoPrecio);
      if (nuevoPagado !== '') payload.precioPagado = Number(nuevoPagado);
      const actualizada = await client.actualizarPreciosOpcion(viajeId, elegida.id, payload);
      console.log(`${C.green}✓ Precios actualizados. Vigente: ${pesos(actualizada.precioVigente)}${C.reset}`);
    } else {
      await client.eliminarOpcion(viajeId, elegida.id);
      console.log(`${C.green}✓ Opción eliminada${C.reset}`);
    }
  }
}

async function menuPresupuesto(rl, client, estado) {
  if (!estado.viajeActivoId) {
    throw new Error('Primero selecciona o crea un viaje activo');
  }
  const viajeId = estado.viajeActivoId;

  console.log(`\n${C.cyan}--- Preferencias y Presupuesto Individual ---${C.reset}`);
  console.log('1. Configurar mis preferencias y presupuesto máximo');
  console.log('2. Ver Mi Presupuesto Individual');
  console.log('3. Ver Presupuesto Grupal Consolidado (Solo Propietario)');
  console.log('0. Volver');

  const op = await preguntar(rl, 'Elige una opción');
  if (op === '1') {
    const actual = await client.obtenerMisPreferencias(viajeId);
    const presupuestoMaximo = await preguntarNumero(
      rl,
      'Presupuesto máximo (MXN)',
      actual.presupuestoMaximo
    );
    const claseCabina = await preguntar(
      rl,
      'Clase de cabina (economica/ejecutiva/primera)',
      actual.claseCabina
    );
    const maletas = await preguntarNumero(rl, 'Cantidad de maletas', actual.maletas);
    const tipoHabitacion = await preguntar(
      rl,
      'Tipo de habitación (sencilla/doble/compartida)',
      actual.tipoHabitacion
    );

    const guardadas = await client.guardarMisPreferencias(viajeId, {
      presupuestoMaximo,
      claseCabina,
      maletas,
      tipoHabitacion,
    });
    console.log(`${C.green}✓ Preferencias guardadas:${C.reset}`, guardadas);
  } else if (op === '2') {
    const resumen = await client.obtenerMiPresupuesto(viajeId);
    console.log(`\n${C.bold}${resumen.nombreViaje} (${resumen.periodo.noches} noches)${C.reset}`);
    console.table(
      resumen.desglose.map((d) => ({
        Tipo: d.tipo,
        Opción: d.nombre,
        Estado: d.estado,
        'Precio Vigente': pesos(d.precioVigente),
        'Mi Costo': pesos(d.costoIndividual),
      }))
    );
    const color = resumen.excedePresupuesto ? C.red : C.green;
    console.log(
      `Total: ${C.bold}${pesos(resumen.costoTotalIndividual)}${C.reset} | Tope: ${pesos(resumen.presupuestoMaximo)} | Estado: ${color}${resumen.alerta}${C.reset}` +
        (resumen.excedePresupuesto ? ` ${C.red}(Excedente: ${pesos(resumen.excedente)})${C.reset}` : '')
    );
  } else if (op === '3') {
    const grupal = await client.obtenerPresupuestoGrupal(viajeId);
    console.table(
      grupal.desglosePorViajero.map((v) => ({
        Viajero: v.nombre,
        Rol: v.rol,
        'Costo Individual': pesos(v.costoTotalIndividual),
        'Tope Máximo': pesos(v.presupuestoMaximo),
        Alerta: v.alerta,
      }))
    );
    console.log(`${C.bold}Total Consolidado del Viaje:${C.reset} ${pesos(grupal.presupuestoTotalViaje)}`);
  }
}

async function iniciarCLI() {
  const rl = readline.createInterface({ input, output });
  const client = new TravelzApiClient();
  const estado = { viajeActivoId: null };

  console.log(`${C.bold}${C.cyan}==================================================${C.reset}`);
  console.log(`${C.bold}${C.cyan}  TRAVELZ - Cliente Temporal de Terminal (REST)   ${C.reset}`);
  console.log(`${C.bold}${C.cyan}==================================================${C.reset}`);
  console.log(`${C.gray}API destino: ${client.baseUrl}${C.reset}`);

  try {
    let continuar = true;
    while (continuar) {
      const usuario = client.sesionActiva?.usuario;
      console.log(
        `\n${C.gray}Sesión: ${usuario ? `${usuario.nombre} (${usuario.email})` : 'Ninguna'} | Viaje activo: ${estado.viajeActivoId ? estado.viajeActivoId.slice(0, 8) : 'Ninguno'}${C.reset}`
      );
      console.log('1. Cuentas y sesiones');
      console.log('2. Viajes e invitaciones');
      console.log('3. Catálogo de opciones y estados');
      console.log('4. Preferencias y presupuesto individual');
      console.log('5. Ejecutar Demo Automática (Omar, Roberto y Bernardo)');
      console.log('0. Salir');

      const opcion = await preguntar(rl, 'Selecciona módulo');
      try {
        if (opcion === '1') {
          await menuCuentas(rl, client);
        } else if (opcion === '2') {
          await menuViajes(rl, client, estado);
        } else if (opcion === '3') {
          await menuOpciones(rl, client, estado);
        } else if (opcion === '4') {
          await menuPresupuesto(rl, client, estado);
        } else if (opcion === '5') {
          const demo = await ejecutarEscenarioDemo(client);
          estado.viajeActivoId = demo.viajeId;
        } else if (opcion === '0') {
          continuar = false;
        } else {
          console.log(`${C.yellow}Opción no reconocida.${C.reset}`);
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          console.log(`${C.red}[HTTP ${err.status} · ${err.codigo}] ${err.message}${C.reset}`);
        } else {
          console.log(`${C.red}[Error] ${err.message}${C.reset}`);
        }
      }
    }
  } finally {
    rl.close();
  }
}

iniciarCLI().catch((error) => {
  console.error(`${C.red}Fallo inesperado en CLI:${C.reset}`, error.message);
  process.exit(1);
});
