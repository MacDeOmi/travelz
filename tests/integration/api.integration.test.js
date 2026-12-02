const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createApp } = require('../../backend/app');
const { obtenerConfig } = require('../../backend/config/env');

describe('Travelz API REST - Pruebas de Integración End-to-End', () => {
  let app;

  beforeEach(() => {
    app = createApp({
      dbPath: ':memory:',
      nodeEnv: 'test',
      silenciosoCorreo: true,
      jwtSecret: 'test_secret_travelz',
    });
  });

  afterEach(() => {
    if (app?.locals?.cerrar) {
      app.locals.cerrar();
    }
  });

  async function crearUsuario(nombre, email, password = 'Password123', tokenInvitacion = null) {
    const res = await request(app)
      .post('/api/cuentas/registro')
      .send({ nombre, email, password, ...(tokenInvitacion ? { tokenInvitacion } : {}) });
    assert.equal(res.status, 201);
    return res.body.datos;
  }

  it('responde healthcheck y rechaza rutas protegidas sin token o con token inválido', async () => {
    const health = await request(app).get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);

    const sinToken = await request(app).get('/api/viajes');
    assert.equal(sinToken.status, 401);
    assert.equal(sinToken.body.stack, undefined);

    const tokenMalo = await request(app)
      .get('/api/viajes')
      .set('Authorization', 'Bearer token.falso.invalido');
    assert.equal(tokenMalo.status, 401);
    assert.equal(tokenMalo.body.stack, undefined);
  });

  it('maneja registro único, login y edición de perfil sin exponer passwordHash', async () => {
    const omar = await crearUsuario('Omar Alfonso', 'omar@test.com');
    assert.equal(omar.usuario.passwordHash, undefined);

    const duplicado = await request(app)
      .post('/api/cuentas/registro')
      .send({ nombre: 'Otro', email: 'OMAR@test.com', password: 'Password123' });
    assert.equal(duplicado.status, 409);

    const loginMalo = await request(app)
      .post('/api/cuentas/login')
      .send({ email: 'omar@test.com', password: 'incorrecta' });
    assert.equal(loginMalo.status, 401);

    const editado = await request(app)
      .put('/api/cuentas/perfil')
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ nombre: 'Omar A.', fotoUrl: 'https://example.com/avatar.png' });
    assert.equal(editado.status, 200);
    assert.equal(editado.body.datos.nombre, 'Omar A.');
    assert.equal(editado.body.datos.fotoUrl, 'https://example.com/avatar.png');
  });

  it('ejecuta flujo completo MVP: roles, invitaciones, aislamiento, opciones, ciclo de estados y presupuesto individual', async () => {
    const omar = await crearUsuario('Omar Alfonso', 'omar@test.com');
    const roberto = await crearUsuario('Roberto Vargas', 'roberto@test.com');
    const externo = await crearUsuario('Usuario Externo', 'externo@test.com');

    // Crear viaje (Omar queda PROPIETARIO)
    const crearViajeRes = await request(app)
      .post('/api/viajes')
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        nombre: 'Cancún 2027',
        destino: 'Cancún',
        fechaInicio: '2027-06-10',
        fechaFin: '2027-06-13',
      });
    assert.equal(crearViajeRes.status, 201);
    const viaje = crearViajeRes.body.datos;
    assert.equal(viaje.miRol, 'PROPIETARIO');
    assert.equal(viaje.noches, 3);

    // Invitar a Roberto (nominal) y enlace abierto para Bernardo (registro directo con tokenInvitacion)
    const invNominalRes = await request(app)
      .post(`/api/viajes/${viaje.id}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ emailInvitado: 'roberto@test.com' });
    assert.equal(invNominalRes.status, 201);
    const tokenRoberto = invNominalRes.body.datos.invitacion.token;

    // Externo no puede usar invitación nominal ajena
    const externoRobaInv = await request(app)
      .post('/api/invitaciones/aceptar')
      .set('Authorization', `Bearer ${externo.token}`)
      .send({ token: tokenRoberto });
    assert.equal(externoRobaInv.status, 403);

    // Roberto acepta su invitación
    const aceptaRoberto = await request(app)
      .post('/api/invitaciones/aceptar')
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ token: tokenRoberto });
    assert.equal(aceptaRoberto.status, 200);
    assert.equal(aceptaRoberto.body.datos.miRol, 'VIAJERO');

    // Invitación abierta y registro directo de Bernardo
    const invAbiertaRes = await request(app)
      .post(`/api/viajes/${viaje.id}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({});
    assert.equal(invAbiertaRes.status, 201);
    const bernardo = await crearUsuario(
      'Bernardo Noguera',
      'bernardo@test.com',
      'Password123',
      invAbiertaRes.body.datos.invitacion.token
    );
    assert.equal(bernardo.viajeUnido.id, viaje.id);
    assert.equal(bernardo.viajeUnido.miRol, 'VIAJERO');

    // Aislamiento: externo no ve el viaje ni puede acceder
    const viajesExterno = await request(app)
      .get('/api/viajes')
      .set('Authorization', `Bearer ${externo.token}`);
    assert.equal(viajesExterno.body.datos.length, 0);

    const accesoExterno = await request(app)
      .get(`/api/viajes/${viaje.id}`)
      .set('Authorization', `Bearer ${externo.token}`);
    assert.equal(accesoExterno.status, 403);

    // Control de acceso: viajero no puede editar viaje, invitar ni ver presupuesto grupal
    const viajeroEdita = await request(app)
      .put(`/api/viajes/${viaje.id}`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ destino: 'Mérida' });
    assert.equal(viajeroEdita.status, 403);

    const viajeroInvita = await request(app)
      .post(`/api/viajes/${viaje.id}/invitaciones`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({});
    assert.equal(viajeroInvita.status, 403);

    const viajeroGrupal = await request(app)
      .get(`/api/viajes/${viaje.id}/presupuesto/grupal`)
      .set('Authorization', `Bearer ${roberto.token}`);
    assert.equal(viajeroGrupal.status, 403);

    // Registrar opciones manuales
    const vueloRes = await request(app)
      .post(`/api/viajes/${viaje.id}/opciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        tipo: 'vuelo',
        nombre: 'Vuelo Aeroméxico',
        tarifasPorClase: { economica: 4000, ejecutiva: 7500, primera: 11000 },
        costoPorMaleta: 500,
      });
    assert.equal(vueloRes.status, 201);
    assert.equal(vueloRes.body.datos.estado, 'Idea');
    const vueloId = vueloRes.body.datos.id;

    const hotelRes = await request(app)
      .post(`/api/viajes/${viaje.id}/opciones`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({
        tipo: 'hospedaje',
        nombre: 'Hotel Playa',
        tarifasPorHabitacion: { sencilla: 3000, doble: 2000, compartida: 1600 },
        ocupantesPorHabitacion: { sencilla: 1, doble: 2, compartida: 4 },
      });
    assert.equal(hotelRes.status, 201);
    const hotelId = hotelRes.body.datos.id;

    // Filtros combinables (HU-10)
    const filtroVueloIdea = await request(app)
      .get(`/api/viajes/${viaje.id}/opciones?tipo=vuelo&estado=Idea`)
      .set('Authorization', `Bearer ${bernardo.token}`);
    assert.equal(filtroVueloIdea.status, 200);
    assert.equal(filtroVueloIdea.body.datos.length, 1);
    assert.equal(filtroVueloIdea.body.datos[0].id, vueloId);

    // Encapsulamiento: Reservado exige precioPagado
    const reservaSinPrecio = await request(app)
      .patch(`/api/viajes/${viaje.id}/opciones/${hotelId}/estado`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ estado: 'Reservado' });
    assert.equal(reservaSinPrecio.status, 400);

    // Cambiar estados válidos
    await request(app)
      .patch(`/api/viajes/${viaje.id}/opciones/${vueloId}/estado`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ estado: 'Seleccionado' })
      .expect(200);

    await request(app)
      .patch(`/api/viajes/${viaje.id}/opciones/${hotelId}/estado`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ estado: 'Reservado', precioPagado: 3000 })
      .expect(200);

    // Preferencias individuales
    await request(app)
      .put(`/api/viajes/${viaje.id}/preferencias/mias`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        presupuestoMaximo: 8000,
        claseCabina: 'economica',
        maletas: 1,
        tipoHabitacion: 'doble',
      })
      .expect(200);

    await request(app)
      .put(`/api/viajes/${viaje.id}/preferencias/mias`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({
        presupuestoMaximo: 10000,
        claseCabina: 'ejecutiva',
        maletas: 1,
        tipoHabitacion: 'sencilla',
      })
      .expect(200);

    // Presupuesto Omar: vuelo (4000 + 500) + hotel doble 3 noches / 2 ocupantes (2000 * 3 / 2 = 3000) = 7500 (<= 8000)
    const mioOmar = await request(app)
      .get(`/api/viajes/${viaje.id}/presupuesto/mio`)
      .set('Authorization', `Bearer ${omar.token}`);
    assert.equal(mioOmar.status, 200);
    assert.equal(mioOmar.body.datos.costoTotalIndividual, 7500);
    assert.equal(mioOmar.body.datos.excedePresupuesto, false);

    // Presupuesto Roberto: vuelo (7500 + 500) + hotel sencilla 3 noches / 1 (3000 * 3 = 9000) = 17000 (> 10000)
    const mioRoberto = await request(app)
      .get(`/api/viajes/${viaje.id}/presupuesto/mio`)
      .set('Authorization', `Bearer ${roberto.token}`);
    assert.equal(mioRoberto.status, 200);
    assert.equal(mioRoberto.body.datos.costoTotalIndividual, 17000);
    assert.equal(mioRoberto.body.datos.excedePresupuesto, true);
    assert.equal(mioRoberto.body.datos.excedente, 7000);

    // Actualizar precio pagado del hotel y verificar recálculo inmediato (HU-15)
    await request(app)
      .patch(`/api/viajes/${viaje.id}/opciones/${hotelId}/precios`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ precioPagado: 2400 }) // factor 2400 / 3000 = 0.8
      .expect(200);

    const mioOmarRecalculado = await request(app)
      .get(`/api/viajes/${viaje.id}/presupuesto/mio`)
      .set('Authorization', `Bearer ${omar.token}`);
    // vuelo 4500 + hotel (2000*0.8*3/2 = 2400) = 6900
    assert.equal(mioOmarRecalculado.body.datos.costoTotalIndividual, 6900);

    // Presupuesto grupal (Propietario)
    const grupalRes = await request(app)
      .get(`/api/viajes/${viaje.id}/presupuesto/grupal`)
      .set('Authorization', `Bearer ${omar.token}`);
    assert.equal(grupalRes.status, 200);
    const sumaIndividuales = grupalRes.body.datos.desglosePorViajero.reduce(
      (acc, v) => acc + v.costoTotalIndividual,
      0
    );
    assert.equal(grupalRes.body.datos.presupuestoTotalViaje, sumaIndividuales);

    // Propietario remueve a Bernardo
    const removerRes = await request(app)
      .delete(`/api/viajes/${viaje.id}/integrantes/${bernardo.usuario.id}`)
      .set('Authorization', `Bearer ${omar.token}`);
    assert.equal(removerRes.status, 200);

    const bernardoYaNoEntra = await request(app)
      .get(`/api/viajes/${viaje.id}`)
      .set('Authorization', `Bearer ${bernardo.token}`);
    assert.equal(bernardoYaNoEntra.status, 403);
  });

  it('nunca expone trazas técnicas ni siquiera ante JSON malformado o rutas inexistentes (HU-23)', async () => {
    const jsonMalo = await request(app)
      .post('/api/cuentas/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    assert.equal(jsonMalo.status, 400);
    assert.equal(jsonMalo.body.ok, false);
    assert.equal(jsonMalo.body.stack, undefined);

    const notFound = await request(app).get('/api/ruta-inexistente');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.stack, undefined);
    assert.equal(notFound.body.message, undefined);
    assert.equal(typeof notFound.body.mensaje, 'string');
  });

  it('endurecimiento de seguridad: logout revoca JWT, headers HTTP, producción exige JWT_SECRET y rate limiting', async () => {
    assert.throws(() => obtenerConfig({ nodeEnv: 'production', jwtSecret: '' }), /JWT_SECRET/);

    const omar = await crearUsuario('Omar Alfonso', 'omar-sec@test.com');

    const health = await request(app).get('/api/health');
    assert.equal(health.headers['x-powered-by'], undefined);
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'DENY');

    // Logout real invalida inmediatamente el JWT actual
    await request(app)
      .post('/api/cuentas/logout')
      .set('Authorization', `Bearer ${omar.token}`)
      .expect(200);

    const trasLogout = await request(app)
      .get('/api/cuentas/perfil')
      .set('Authorization', `Bearer ${omar.token}`);
    assert.equal(trasLogout.status, 401);

    // Rate limiter bloquea con 429 al superar el límite configurado
    const appLimitada = createApp({
      dbPath: ':memory:',
      nodeEnv: 'test',
      silenciosoCorreo: true,
      jwtSecret: 'test_secret_rate_limit',
      rateLimitMax: 2,
      rateLimitVentanaMs: 60000,
    });
    try {
      await request(appLimitada)
        .post('/api/cuentas/login')
        .send({ email: 'noexiste@test.com', password: 'Password123' })
        .expect(401);
      await request(appLimitada)
        .post('/api/cuentas/login')
        .send({ email: 'noexiste@test.com', password: 'Password123' })
        .expect(401);
      const bloqueada = await request(appLimitada)
        .post('/api/cuentas/login')
        .send({ email: 'noexiste@test.com', password: 'Password123' });
      assert.equal(bloqueada.status, 429);
      assert.equal(bloqueada.body.codigo, 'DEMASIADAS_PETICIONES');

      // Presupuesto de registro independiente del de login
      await request(appLimitada)
        .post('/api/cuentas/registro')
        .send({ nombre: 'Independiente', email: 'indep@test.com', password: 'Password123' })
        .expect(201);
    } finally {
      appLimitada.locals.cerrar();
    }
  });

  it('garantiza privacidad de correos, permisos en opciones reservadas, ruta pública de invitación, expiración y atomicidad', async () => {
    const omar = await crearUsuario('Omar Alfonso', 'omar-priv@test.com');
    const roberto = await crearUsuario('Roberto Vargas', 'roberto-priv@test.com');
    const bernardo = await crearUsuario('Bernardo Noguera', 'bernardo-priv@test.com');

    const viajeRes = await request(app)
      .post('/api/viajes')
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        nombre: 'Viaje Seguro',
        destino: 'Mérida',
        fechaInicio: '2027-06-10',
        fechaFin: '2027-06-12',
      })
      .expect(201);
    const viajeId = viajeRes.body.datos.id;

    // Invitación nominal para Roberto + consulta pública GET /api/invitaciones/:token
    const invRobRes = await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ emailInvitado: 'roberto-priv@test.com' })
      .expect(201);
    const tokenRob = invRobRes.body.datos.invitacion.token;

    const preview = await request(app).get(`/api/invitaciones/${tokenRob}`).expect(200);
    assert.equal(preview.body.datos.viaje.nombre, 'Viaje Seguro');
    assert.equal(preview.body.datos.emailInvitado, undefined);
    assert.equal(preview.body.datos.requiereEmailEspecifico, true);

    // Concurrencia sobre invitación nominal: solo una aceptación triunfa
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/invitaciones/aceptar')
        .set('Authorization', `Bearer ${roberto.token}`)
        .send({ token: tokenRob }),
      request(app)
        .post('/api/invitaciones/aceptar')
        .set('Authorization', `Bearer ${roberto.token}`)
        .send({ token: tokenRob }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    // Invitación abierta para Bernardo + atomicidad si alguien intenta registrarse con invitación ajena
    const invAbierta = await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({})
      .expect(201);

    await request(app)
      .post('/api/invitaciones/aceptar')
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ token: invAbierta.body.datos.invitacion.token })
      .expect(200);

    // Registro con tokenInvitacion inválido no deja usuario huérfano
    await request(app)
      .post('/api/cuentas/registro')
      .send({
        nombre: 'Fallido',
        email: 'huerfano@test.com',
        password: 'Password123',
        tokenInvitacion: 'token-inexistente',
      })
      .expect(404);

    await request(app)
      .post('/api/cuentas/registro')
      .send({
        nombre: 'Recuperado',
        email: 'huerfano@test.com',
        password: 'Password123',
      })
      .expect(201);

    // Privacidad: PROPIETARIO ve correos completos, VIAJERO ve otros enmascarados
    const vistaOmar = await request(app)
      .get(`/api/viajes/${viajeId}`)
      .set('Authorization', `Bearer ${omar.token}`)
      .expect(200);
    const robParaOmar = vistaOmar.body.datos.integrantes.find((i) => i.usuarioId === roberto.usuario.id);
    assert.equal(robParaOmar.email, 'roberto-priv@test.com');

    const vistaBernardo = await request(app)
      .get(`/api/viajes/${viajeId}`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .expect(200);
    const omarParaBernardo = vistaBernardo.body.datos.integrantes.find(
      (i) => i.usuarioId === omar.usuario.id
    );
    const selfBernardo = vistaBernardo.body.datos.integrantes.find(
      (i) => i.usuarioId === bernardo.usuario.id
    );
    assert.equal(omarParaBernardo.email, 'om***@test.com');
    assert.equal(selfBernardo.email, 'bernardo-priv@test.com');

    // Permisos en opciones: Roberto crea hotel, Omar lo reserva; Bernardo (ni creador ni propietario) NO puede borrar ni modificar Reservado
    const hotelRes = await request(app)
      .post(`/api/viajes/${viajeId}/opciones`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({
        tipo: 'hospedaje',
        nombre: 'Hotel Protegido',
        tarifasPorHabitacion: { sencilla: 3200, doble: 2400, compartida: 2000 },
      })
      .expect(201);
    const hotelId = hotelRes.body.datos.id;

    await request(app)
      .delete(`/api/viajes/${viajeId}/opciones/${hotelId}`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .expect(403);

    // Incluso antes de reservar, un VIAJERO que no creó la opción no puede mutar su estado ni precios
    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/estado`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ estado: 'Descartado' })
      .expect(403);

    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/precios`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ precioPorNoche: 100 })
      .expect(403);

    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/estado`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ estado: 'Reservado', precioPagado: 2400, tipoHabitacionReferencia: 'doble' })
      .expect(200);

    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/precios`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ precioPagado: 100 })
      .expect(403);

    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/estado`)
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ estado: 'Descartado' })
      .expect(403);

    // Propietario sí puede actualizar opción reservada
    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotelId}/precios`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ precioPagado: 2200 })
      .expect(200);

    // Invitación expirada en BD transiciona a EXPIRADA al listar
    const invExp = await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({})
      .expect(201);
    app.locals.container.db
      .prepare('UPDATE invitaciones SET expira_en = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', invExp.body.datos.invitacion.id);

    const listaInvs = await request(app)
      .get(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .expect(200);
    const encontrada = listaInvs.body.datos.find((i) => i.id === invExp.body.datos.invitacion.id);
    assert.equal(encontrada.estado, 'EXPIRADA');
  });

  it('valida revocación de invitaciones, bloqueo de duplicados nominales, fechas pasadas, total_estancia y presupuestoMaximo inicial', async () => {
    const omar = await crearUsuario('Omar Alfonso', 'omar-op@test.com');
    const roberto = await crearUsuario('Roberto Vargas', 'roberto-op@test.com');
    const bernardo = await crearUsuario('Bernardo Noguera', 'bernardo-op@test.com');

    // No se puede crear viaje con fecha de inicio en el pasado
    await request(app)
      .post('/api/viajes')
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        nombre: 'Viaje Pasado',
        destino: 'CDMX',
        fechaInicio: '2020-01-01',
        fechaFin: '2020-01-05',
      })
      .expect(400);

    const viajeRes = await request(app)
      .post('/api/viajes')
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        nombre: 'Viaje Operacional',
        destino: 'Oaxaca',
        fechaInicio: '2027-07-10',
        fechaFin: '2027-07-14',
      })
      .expect(201);
    const viajeId = viajeRes.body.datos.id;

    // Invitación nominal duplicada pendiente se rechaza con 409
    const invNominal = await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ emailInvitado: 'roberto-op@test.com' })
      .expect(201);

    await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({ emailInvitado: 'roberto-op@test.com' })
      .expect(409);

    // Invitación abierta puede ser revocada por el propietario y luego rechazada al aceptarla
    const invAbierta = await request(app)
      .post(`/api/viajes/${viajeId}/invitaciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({})
      .expect(201);

    // Un viajero/externo no puede revocar invitaciones
    await request(app)
      .post('/api/invitaciones/aceptar')
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ token: invNominal.body.datos.invitacion.token })
      .expect(200);

    await request(app)
      .delete(`/api/viajes/${viajeId}/invitaciones/${invAbierta.body.datos.invitacion.id}`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .expect(403);

    const revocada = await request(app)
      .delete(`/api/viajes/${viajeId}/invitaciones/${invAbierta.body.datos.invitacion.id}`)
      .set('Authorization', `Bearer ${omar.token}`)
      .expect(200);
    assert.equal(revocada.body.datos.estado, 'REVOCADA');

    await request(app)
      .post('/api/invitaciones/aceptar')
      .set('Authorization', `Bearer ${bernardo.token}`)
      .send({ token: invAbierta.body.datos.invitacion.token })
      .expect(400);

    // Guardar preferencias por primera vez sin presupuestoMaximo falla con 400
    await request(app)
      .put(`/api/viajes/${viajeId}/preferencias/mias`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ claseCabina: 'ejecutiva' })
      .expect(400);

    // Guardar con presupuestoMaximo inicial sí permite actualizaciones parciales posteriores
    await request(app)
      .put(`/api/viajes/${viajeId}/preferencias/mias`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ presupuestoMaximo: 6000, tipoHabitacion: 'doble' })
      .expect(200);

    await request(app)
      .put(`/api/viajes/${viajeId}/preferencias/mias`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .send({ claseCabina: 'ejecutiva' })
      .expect(200);

    // Hospedaje reservado con modalidad total_estancia (4 noches, $8,000 total habitación doble / 2 = $4,000)
    const hotel = await request(app)
      .post(`/api/viajes/${viajeId}/opciones`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        tipo: 'hospedaje',
        nombre: 'Hotel Centro Oaxaca',
        tarifasPorHabitacion: { sencilla: 2500, doble: 2000, compartida: 1800 },
        ocupantesPorHabitacion: { sencilla: 1, doble: 2, compartida: 4 },
      })
      .expect(201);

    await request(app)
      .patch(`/api/viajes/${viajeId}/opciones/${hotel.body.datos.id}/estado`)
      .set('Authorization', `Bearer ${omar.token}`)
      .send({
        estado: 'Reservado',
        precioPagado: 8000,
        tipoHabitacionReferencia: 'doble',
        modalidadPrecioPagado: 'total_estancia',
      })
      .expect(200);

    const resumenRob = await request(app)
      .get(`/api/viajes/${viajeId}/presupuesto/mio`)
      .set('Authorization', `Bearer ${roberto.token}`)
      .expect(200);
    assert.equal(resumenRob.body.datos.costoTotalIndividual, 4000);
    assert.equal(resumenRob.body.datos.disponible, 2000);
  });
});
