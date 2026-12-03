const { TravelzApiClient, ApiClientError } = require('./apiClient');

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
};

function formatoPesos(valor) {
  return `$${Number(valor).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} MXN`;
}

async function registrarOLogin(client, { nombre, email, password }) {
  try {
    return await client.registrar({ nombre, email, password });
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 409) {
      return client.login({ email, password });
    }
    throw error;
  }
}

function imprimirResumenIndividual(nombre, resumen) {
  const colorAlerta = resumen.excedePresupuesto ? C.red : C.green;
  const etiqueta = resumen.excedePresupuesto
    ? `[EXCEDE POR ${formatoPesos(resumen.excedente)}]`
    : `[DENTRO DE PRESUPUESTO - DISPONIBLE ${formatoPesos(resumen.disponible)}]`;

  console.log(`\n${C.bold}${C.cyan}=== Mi Presupuesto: ${nombre} ===${C.reset}`);
  console.log(
    `Preferencias: Cabina=${resumen.preferencias.claseCabina}, Maletas=${resumen.preferencias.maletas}, Habitación=${resumen.preferencias.tipoHabitacion}`
  );
  console.table(
    resumen.desglose.map((d) => ({
      Tipo: d.tipo,
      Opción: d.nombre,
      Estado: d.estado,
      'Precio Vigente': formatoPesos(d.precioVigente),
      'Costo Individual': formatoPesos(d.costoIndividual),
    }))
  );
  console.log(
    `Costo total individual: ${C.bold}${formatoPesos(resumen.costoTotalIndividual)}${C.reset} | Tope máximo: ${formatoPesos(resumen.presupuestoMaximo)} -> ${colorAlerta}${C.bold}${etiqueta}${C.reset}`
  );
}

function fechaFuturaISO(diasDespues) {
  const fecha = new Date(Date.now() + diasDespues * 86400000);
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Ejecuta el escenario completo de demostración del equipo Travelz por API REST.
 */
async function ejecutarEscenarioDemo(client = new TravelzApiClient(), opciones = {}) {
  const { silencioso = false, onPaso = null } = opciones;
  const log = (...args) => {
    if (!silencioso) console.log(...args);
  };
  const tabla = (rows) => {
    if (!silencioso) console.table(rows);
  };
  const notificar = (texto) => {
    if (typeof onPaso === 'function') onPaso(texto);
  };
  const eventos = [];
  const resumenesIndividuales = [];

  log(`\n${C.bold}${C.cyan}>>> INICIANDO DEMO END-TO-END TRAVELZ MVP (VÍA API REST) <<<${C.reset}`);

  notificar('Verificando servidor...');
  const salud = await client.health();
  eventos.push(`Servidor activo: ${salud.servicio} (${salud.version})`);
  log(`${C.green}✓ Servidor activo:${C.reset} ${salud.servicio} (${salud.version})`);

  notificar('Preparando cuentas...');
  const omar = await registrarOLogin(client, {
    nombre: 'Omar Alfonso',
    email: 'omar@travelz.test',
    password: 'Password123',
  });
  const roberto = await registrarOLogin(client, {
    nombre: 'Roberto Vargas',
    email: 'roberto@travelz.test',
    password: 'Password123',
  });
  const bernardo = await registrarOLogin(client, {
    nombre: 'Bernardo Noguera',
    email: 'bernardo@travelz.test',
    password: 'Password123',
  });
  eventos.push('Cuentas listas: Omar (Propietario), Roberto y Bernardo (Viajeros)');
  log(`${C.green}✓ Cuentas listas:${C.reset} Omar (Propietario), Roberto y Bernardo (Viajeros)`);

  notificar('Creando viaje e invitaciones...');
  client.cambiarSesion(omar.usuario.email);
  const viaje = await client.crearViaje({
    nombre: 'Graduación Travelz Cancún',
    destino: 'Cancún, Quintana Roo',
    fechaInicio: fechaFuturaISO(15),
    fechaFin: fechaFuturaISO(19),
    descripcion: 'Demo oficial del MVP de Ingeniería de Software I',
  });
  eventos.push(`Viaje creado: "${viaje.nombre}" (${viaje.dias} días / ${viaje.noches} noches)`);
  log(
    `${C.green}✓ Viaje creado:${C.reset} "${viaje.nombre}" (${viaje.dias} días / ${viaje.noches} noches)`
  );

  const invRoberto = await client.crearInvitacion(viaje.id, {
    emailInvitado: roberto.usuario.email,
  });
  const invAbierta = await client.crearInvitacion(viaje.id);

  client.cambiarSesion(roberto.usuario.email);
  await client.aceptarInvitacion(invRoberto.invitacion.token);

  client.cambiarSesion(bernardo.usuario.email);
  await client.aceptarInvitacion(invAbierta.invitacion.token);
  eventos.push('Integrantes unidos por invitación: Roberto (nominal) y Bernardo (código)');
  log(`${C.green}✓ Integrantes unidos por invitación:${C.reset} Roberto (nominal) y Bernardo (código)`);

  // Prueba negativa de control de acceso (HU-22)
  client.cambiarSesion(roberto.usuario.email);
  try {
    await client.editarViaje(viaje.id, { destino: 'Tulum' });
  } catch (err) {
    eventos.push(`Bloqueo de rol (Viajero edita viaje): HTTP ${err.status} -> ${err.message}`);
    log(
      `${C.yellow}✓ Bloqueo de rol verificado (Viajero intenta editar viaje):${C.reset} HTTP ${err.status} -> ${err.message}`
    );
  }

  notificar('Registrando opciones y validando estados...');
  // Registro manual de opciones (TRIP-10, 11, 12)
  client.cambiarSesion(omar.usuario.email);
  const vuelo = await client.registrarOpcion(viaje.id, {
    tipo: 'vuelo',
    nombre: 'Vuelo Redondo Aeroméxico MID-CUN',
    enlaceProveedor: 'https://www.aeromexico.com',
    aerolinea: 'Aeroméxico',
    origen: 'MID',
    destino: 'CUN',
    tarifasPorClase: { economica: 4500, ejecutiva: 8500, primera: 14000 },
    costoPorMaleta: 600,
  });

  client.cambiarSesion(roberto.usuario.email);
  const hotel = await client.registrarOpcion(viaje.id, {
    tipo: 'hospedaje',
    nombre: 'Resort Zona Hotelera',
    enlaceProveedor: 'https://www.booking.com',
    zona: 'Zona Hotelera',
    tarifasPorHabitacion: { sencilla: 3200, doble: 2400, compartida: 2000 },
    ocupantesPorHabitacion: { sencilla: 1, doble: 2, compartida: 4 },
  });

  client.cambiarSesion(bernardo.usuario.email);
  const tour = await client.registrarOpcion(viaje.id, {
    tipo: 'actividad',
    nombre: 'Tour Chichén Itzá y Cenote',
    enlaceProveedor: 'https://www.xcaret.com',
    costoPorPersona: 1400,
    ubicacion: 'Yucatán',
  });

  await client.registrarOpcion(viaje.id, {
    tipo: 'actividad',
    nombre: 'Yate Privado (descartado para presupuesto)',
    costoPorPersona: 3000,
  });
  eventos.push("Opciones registradas en estado inicial 'Idea'");
  log(`${C.green}✓ Opciones registradas en estado inicial 'Idea'${C.reset}`);

  // Prueba negativa de control de acceso en opciones (ni propietario ni autor)
  try {
    await client.cambiarEstadoOpcion(viaje.id, vuelo.id, { estado: 'Descartado' });
  } catch (err) {
    eventos.push(`Bloqueo de autoría en opción ajena: HTTP ${err.status} -> ${err.message}`);
    log(
      `${C.yellow}✓ Bloqueo de autoría en opción ajena:${C.reset} HTTP ${err.status} -> ${err.message}`
    );
  }

  // Prueba negativa de encapsulamiento (TRIP-13): no permitir Reservado sin precioPagado
  client.cambiarSesion(omar.usuario.email);
  try {
    await client.cambiarEstadoOpcion(viaje.id, hotel.id, { estado: 'Reservado' });
  } catch (err) {
    eventos.push(`Bloqueo Reservado sin precioPagado: HTTP ${err.status} -> ${err.message}`);
    log(
      `${C.yellow}✓ Regla de encapsulamiento verificada (Reservado sin precioPagado):${C.reset} HTTP ${err.status} -> ${err.message}`
    );
  }

  await client.cambiarEstadoOpcion(viaje.id, vuelo.id, { estado: 'Seleccionado' });
  await client.cambiarEstadoOpcion(viaje.id, hotel.id, {
    estado: 'Reservado',
    precioPagado: 2800,
  });
  client.cambiarSesion(bernardo.usuario.email);
  await client.cambiarEstadoOpcion(viaje.id, tour.id, { estado: 'Seleccionado' });
  eventos.push('Estados actualizados: Vuelo=Seleccionado, Hotel=Reservado ($2,800 base), Tour=Seleccionado');
  log(`${C.green}✓ Estados actualizados:${C.reset} Vuelo=Seleccionado, Hotel=Reservado ($2,800 base), Tour=Seleccionado`);

  notificar('Calculando presupuestos individuales y grupal...');
  // Preferencias individuales distintas (TRIP-15)
  client.cambiarSesion(omar.usuario.email);
  await client.guardarMisPreferencias(viaje.id, {
    presupuestoMaximo: 12000,
    claseCabina: 'economica',
    maletas: 1,
    tipoHabitacion: 'doble',
  });

  client.cambiarSesion(roberto.usuario.email);
  await client.guardarMisPreferencias(viaje.id, {
    presupuestoMaximo: 11000,
    claseCabina: 'ejecutiva',
    maletas: 2,
    tipoHabitacion: 'sencilla',
  });

  client.cambiarSesion(bernardo.usuario.email);
  await client.guardarMisPreferencias(viaje.id, {
    presupuestoMaximo: 9000,
    claseCabina: 'economica',
    maletas: 0,
    tipoHabitacion: 'compartida',
  });

  // Cálculo individual por cada integrante (TRIP-16)
  for (const persona of [omar.usuario, roberto.usuario, bernardo.usuario]) {
    client.cambiarSesion(persona.email);
    const resumen = await client.obtenerMiPresupuesto(viaje.id);
    resumenesIndividuales.push({
      nombre: persona.nombre,
      email: persona.email,
      resumen,
    });
    if (!silencioso) {
      imprimirResumenIndividual(persona.nombre, resumen);
    }
  }

  // Vista consolidada solo para propietario (HU-16)
  client.cambiarSesion(omar.usuario.email);
  const grupal = await client.obtenerPresupuestoGrupal(viaje.id);
  log(`\n${C.bold}${C.cyan}=== Presupuesto Grupal Consolidado (Solo Propietario) ===${C.reset}`);
  tabla(
    grupal.desglosePorViajero.map((v) => ({
      Viajero: v.nombre,
      Rol: v.rol,
      Cabina: v.preferencias.claseCabina,
      Habitación: v.preferencias.tipoHabitacion,
      'Costo Individual': formatoPesos(v.costoTotalIndividual),
      'Tope Máximo': formatoPesos(v.presupuestoMaximo),
      Estado: v.excedePresupuesto ? `EXCEDE (+${formatoPesos(v.excedente)})` : 'OK',
    }))
  );
  log(
    `${C.bold}Presupuesto Total del Viaje:${C.reset} ${formatoPesos(grupal.presupuestoTotalViaje)} | Integrantes con excedente: ${grupal.integrantesConExcedente}`
  );

  return {
    viajeId: viaje.id,
    viaje,
    salud,
    eventos,
    resumenesIndividuales,
    grupal,
  };
}

if (require.main === module) {
  ejecutarEscenarioDemo().catch((error) => {
    console.error(`\n${C.red}Error en demo:${C.reset} ${error.message}`);
    process.exit(1);
  });
}

module.exports = { ejecutarEscenarioDemo };
