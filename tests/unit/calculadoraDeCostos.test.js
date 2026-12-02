const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const PeriodoDelViaje = require('../../backend/domain/shared/PeriodoDelViaje');
const OpcionDeViaje = require('../../backend/domain/opciones/OpcionDeViaje');
const Vuelo = require('../../backend/domain/opciones/Vuelo');
const Hospedaje = require('../../backend/domain/opciones/Hospedaje');
const Actividad = require('../../backend/domain/opciones/Actividad');
const { ValidationError } = require('../../backend/domain/errors/DomainError');
const { Integrante, ROLES_VIAJE } = require('../../backend/domain/viajes/Integrante');
const { PreferenciasDelViajero } = require('../../backend/domain/presupuesto/PreferenciasDelViajero');
const CalculadoraDeCostos = require('../../backend/domain/presupuesto/CalculadoraDeCostos');
const crearRateLimiter = require('../../backend/presentation/middleware/rateLimitMiddleware');

describe('CalculadoraDeCostos (pruebas unitarias)', () => {
  const periodo1Noche = new PeriodoDelViaje('2026-12-10', '2026-12-11');
  const periodo4Noches = new PeriodoDelViaje('2026-12-10', '2026-12-14');
  const periodo0Noches = new PeriodoDelViaje('2026-12-10', '2026-12-10');

  it('retorna costo 0 cuando no existen opciones seleccionadas o reservadas', () => {
    const prefs = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 5000,
    });
    const resumen = CalculadoraDeCostos.calcularResumenIndividual([], prefs, periodo4Noches);
    assert.equal(resumen.costoTotalIndividual, 0);
    assert.equal(resumen.excedente, 0);
    assert.equal(resumen.disponible, 5000);
    assert.equal(resumen.excedePresupuesto, false);
    assert.equal(resumen.alerta, 'DENTRO_DE_PRESUPUESTO');
  });

  it('calcula vuelo según clase de cabina y maletas, y excluye estados no computables', () => {
    const vuelo = new Vuelo({
      id: 'op1',
      viajeId: 'v1',
      nombre: 'Vuelo AM',
      estado: 'Seleccionado',
      tarifasPorClase: { economica: 4000, ejecutiva: 8000, primera: 12000 },
      costoPorMaleta: 500,
      creadoPor: 'u1',
    });
    const descartada = new Actividad({
      id: 'op2',
      viajeId: 'v1',
      nombre: 'Actividad en Idea',
      estado: 'Idea',
      costoPorPersona: 9999,
      creadoPor: 'u1',
    });

    const prefsEjecutiva = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 8500,
      claseCabina: 'ejecutiva',
      maletas: 2,
      tipoHabitacion: 'doble',
    });

    const resumen = CalculadoraDeCostos.calcularResumenIndividual(
      [vuelo, descartada],
      prefsEjecutiva,
      periodo4Noches
    );

    assert.equal(resumen.desglose.length, 1);
    assert.equal(resumen.costoTotalIndividual, 9000); // 8000 + 2 * 500
    assert.equal(resumen.excedePresupuesto, true);
    assert.equal(resumen.excedente, 500);
    assert.equal(resumen.alerta, 'EXCEDE_PRESUPUESTO');
  });

  it('calcula hospedaje por noches entre ocupantes (1200 / 4 = 300) y soporta 0 noches', () => {
    const hotel = new Hospedaje({
      id: 'op-h',
      viajeId: 'v1',
      nombre: 'Hotel Compartido',
      estado: 'Seleccionado',
      precioPorNoche: 1200,
      ocupantes: 4,
      creadoPor: 'u1',
    });
    const prefs = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 1000,
      tipoHabitacion: 'compartida',
    });

    const resumen1Noche = CalculadoraDeCostos.calcularResumenIndividual(
      [hotel],
      prefs,
      periodo1Noche
    );
    assert.equal(resumen1Noche.costoTotalIndividual, 300);

    const resumen0Noches = CalculadoraDeCostos.calcularResumenIndividual(
      [hotel],
      prefs,
      periodo0Noches
    );
    assert.equal(resumen0Noches.costoTotalIndividual, 0);
  });

  it('usa precioPagado al pasar a Reservado e ignora preferencias incompatibles en Actividad (LSP)', () => {
    const actividad = new Actividad({
      id: 'op-a',
      viajeId: 'v1',
      nombre: 'Tour Cenote',
      estado: 'Seleccionado',
      costoPorPersona: 1500,
      creadoPor: 'u1',
    });

    const prefs = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 1300,
      claseCabina: 'primera',
      maletas: 3,
      tipoHabitacion: 'sencilla',
    });

    let resumen = CalculadoraDeCostos.calcularResumenIndividual([actividad], prefs, periodo4Noches);
    assert.equal(resumen.costoTotalIndividual, 1500);
    assert.equal(resumen.excedePresupuesto, true);

    actividad.cambiarEstado('Reservado', 1200);
    resumen = CalculadoraDeCostos.calcularResumenIndividual([actividad], prefs, periodo4Noches);
    assert.equal(resumen.costoTotalIndividual, 1200);
    assert.equal(resumen.excedePresupuesto, false);
    assert.equal(resumen.disponible, 100);
  });

  it('cuadra el presupuesto grupal como la suma exacta de cada viajero', () => {
    const vuelo = new Vuelo({
      id: 'op-v',
      viajeId: 'v1',
      nombre: 'Vuelo',
      estado: 'Seleccionado',
      tarifasPorClase: { economica: 3000, ejecutiva: 6000, primera: 9000 },
      costoPorMaleta: 500,
      creadoPor: 'u1',
    });
    const act = new Actividad({
      id: 'op-a',
      viajeId: 'v1',
      nombre: 'Tour',
      estado: 'Reservado',
      costoPorPersona: 1000,
      precioPagado: 800,
      creadoPor: 'u1',
    });

    const grupo = CalculadoraDeCostos.calcularResumenGrupal(
      [vuelo, act],
      [
        {
          integrante: new Integrante({
            viajeId: 'v1',
            usuarioId: 'u1',
            rol: ROLES_VIAJE.PROPIETARIO,
            nombre: 'Omar',
          }),
          preferencias: new PreferenciasDelViajero({
            viajeId: 'v1',
            usuarioId: 'u1',
            presupuestoMaximo: 5000,
            claseCabina: 'economica',
            maletas: 1,
          }),
        },
        {
          integrante: new Integrante({
            viajeId: 'v1',
            usuarioId: 'u2',
            rol: ROLES_VIAJE.VIAJERO,
            nombre: 'Roberto',
          }),
          preferencias: new PreferenciasDelViajero({
            viajeId: 'v1',
            usuarioId: 'u2',
            presupuestoMaximo: 5000,
            claseCabina: 'ejecutiva',
            maletas: 0,
          }),
        },
      ],
      periodo4Noches
    );

    // Omar: 3000 + 500 + 800 = 4300; Roberto: 6000 + 800 = 6800; Total = 11100
    assert.equal(grupo.presupuestoTotalViaje, 11100);
    assert.equal(grupo.integrantesConExcedente, 1);
  });

  it('mantiene abierto/cerrado (OCP) permitiendo nuevos subtipos sin modificar la calculadora', () => {
    class RentaDeAuto extends OpcionDeViaje {
      constructor(datos) {
        super({ ...datos, tipo: 'auto' });
      }
      costoPara(_prefs, periodo) {
        return this.precioVigente() * Math.max(1, periodo.dias);
      }
    }

    const auto = new RentaDeAuto({
      id: 'op-auto',
      viajeId: 'v1',
      nombre: 'SUV Económica',
      estado: 'Seleccionado',
      precioGuardado: 700,
      creadoPor: 'u1',
    });
    const prefs = PreferenciasDelViajero.porDefecto('v1', 'u1');
    const resumen = CalculadoraDeCostos.calcularResumenIndividual([auto], prefs, periodo1Noche);
    assert.equal(resumen.costoTotalIndividual, 1400); // 2 días * 700
    assert.equal(resumen.alerta, 'SIN_PREFERENCIAS');
    assert.equal(resumen.excedePresupuesto, false);
  });

  it('calcula precioPagado exacto en Hospedaje con tipoHabitacionReferencia o tarifasPagadasPorHabitacion', () => {
    const hotel = new Hospedaje({
      id: 'op-h2',
      viajeId: 'v1',
      nombre: 'Hotel Multi-Tarifa',
      estado: 'Seleccionado',
      tarifasPorHabitacion: { sencilla: 3200, doble: 2400, compartida: 2000 },
      ocupantesPorHabitacion: { sencilla: 1, doble: 2, compartida: 4 },
      creadoPor: 'u1',
    });

    // Reserva la habitación doble exactamente en 2400/noche (sin sesgo respecto a sencilla=3200)
    hotel.cambiarEstado('Reservado', 2400, { tipoHabitacionReferencia: 'doble' });

    const prefsDoble = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 5000,
      tipoHabitacion: 'doble',
    });

    const resumenDoble = CalculadoraDeCostos.calcularResumenIndividual(
      [hotel],
      prefsDoble,
      periodo1Noche
    );
    // 2400 * 1 noche / 2 ocupantes = 1200 (antes daba 900 por factor 0.75)
    assert.equal(resumenDoble.costoTotalIndividual, 1200);

    // Tarifas pagadas explícitas por habitación
    hotel.actualizarPrecios({
      tarifasPagadasPorHabitacion: { sencilla: 2900, doble: 2200, compartida: 1800 },
    });
    const prefsCompartida = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u2',
      presupuestoMaximo: 5000,
      tipoHabitacion: 'compartida',
    });
    const resumenComp = CalculadoraDeCostos.calcularResumenIndividual(
      [hotel],
      prefsCompartida,
      periodo1Noche
    );
    assert.equal(resumenComp.costoTotalIndividual, 450); // 1800 / 4
  });

  it('calcula precioPagado exacto en Vuelo con claseReferencia o tarifasPagadasPorClase', () => {
    const vuelo = new Vuelo({
      id: 'op-v2',
      viajeId: 'v1',
      nombre: 'Vuelo Multi-Cabina',
      estado: 'Seleccionado',
      tarifasPorClase: { economica: 4000, ejecutiva: 8500, primera: 14000 },
      costoPorMaleta: 500,
      creadoPor: 'u1',
    });

    vuelo.cambiarEstado('Reservado', 8500, { claseReferencia: 'ejecutiva' });

    const prefsEj = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 10000,
      claseCabina: 'ejecutiva',
      maletas: 1,
    });
    const resumenEj = CalculadoraDeCostos.calcularResumenIndividual(
      [vuelo],
      prefsEj,
      periodo1Noche
    );
    assert.equal(resumenEj.costoTotalIndividual, 9000); // 8500 + 500

    vuelo.actualizarPrecios({
      tarifasPagadasPorClase: { economica: 3900, ejecutiva: 8200 },
    });
    const resumenEjExacto = CalculadoraDeCostos.calcularResumenIndividual(
      [vuelo],
      prefsEj,
      periodo1Noche
    );
    assert.equal(resumenEjExacto.costoTotalIndividual, 8700); // 8200 + 500
  });

  it('restablece valores por defecto al enviar null en referencias de pago y acota maxEntradas del rate limiter', () => {
    const vuelo = new Vuelo({
      id: 'op-v3',
      viajeId: 'v1',
      nombre: 'Vuelo Ref Null',
      estado: 'Reservado',
      tarifasPorClase: { economica: 4000, ejecutiva: 8000, primera: 12000 },
      precioPagado: 4000,
      claseReferencia: 'ejecutiva',
      creadoPor: 'u1',
    });
    vuelo.actualizarPrecios({ claseReferencia: null });
    assert.equal(vuelo.claseReferenciaPago, 'economica');

    const hotel = new Hospedaje({
      id: 'op-h3',
      viajeId: 'v1',
      nombre: 'Hotel Ref Null',
      estado: 'Reservado',
      tarifasPorHabitacion: { sencilla: 3000, doble: 2000, compartida: 1500 },
      precioPagado: 2000,
      tipoHabitacionReferencia: 'doble',
      creadoPor: 'u1',
    });
    hotel.actualizarPrecios({ tipoHabitacionReferencia: null });
    assert.equal(hotel.habitacionReferenciaPago, 'sencilla');

    // Verificar cota máxima del rate limiter con múltiples IPs vigentes
    const limiter = crearRateLimiter({ ventanaMs: 60000, maxPeticiones: 1, maxEntradas: 2 });
    const hacerReq = (ip) => {
      let resultado = 'next';
      limiter(
        { ip },
        { setHeader() {} },
        (err) => {
          if (err) resultado = err.statusCode;
        }
      );
      return resultado;
    };

    assert.equal(hacerReq('10.0.0.1'), 'next');
    assert.equal(hacerReq('10.0.0.2'), 'next');
    assert.equal(hacerReq('10.0.0.3'), 'next'); // expulsa 10.0.0.1 para respetar maxEntradas=2
    assert.equal(hacerReq('10.0.0.3'), 429);
    assert.equal(hacerReq('10.0.0.1'), 'next'); // 10.0.0.1 fue expulsada y vuelve a tener cupo
  });

  it('soporta modalidad total_estancia en Hospedaje reservado, limpia precioPagado al descartar y evita divergencias al crear', () => {
    const hotelEstancia = new Hospedaje({
      id: 'op-h4',
      viajeId: 'v1',
      nombre: 'Hotel Estancia Completa',
      estado: 'Seleccionado',
      tarifasPorHabitacion: { sencilla: 3200, doble: 2400, compartida: 2000 },
      ocupantesPorHabitacion: { sencilla: 1, doble: 2, compartida: 4 },
      creadoPor: 'u1',
    });

    // 4 noches, paga $8,000 por el total de la estancia en habitación doble (2 ocupantes => $4,000 c/u)
    hotelEstancia.cambiarEstado('Reservado', 8000, {
      tipoHabitacionReferencia: 'doble',
      modalidadPrecioPagado: 'total_estancia',
    });

    const prefsDoble = new PreferenciasDelViajero({
      viajeId: 'v1',
      usuarioId: 'u1',
      presupuestoMaximo: 5000,
      tipoHabitacion: 'doble',
    });
    const resEstancia = CalculadoraDeCostos.calcularResumenIndividual(
      [hotelEstancia],
      prefsDoble,
      periodo4Noches
    );
    assert.equal(resEstancia.costoTotalIndividual, 4000);

    // No permitir precioPagado en estado no Reservado ni residual al volver a Idea
    assert.doesNotThrow(() => hotelEstancia.actualizarPrecios({ precioGuardado: 3000 }));
    hotelEstancia.cambiarEstado('Descartado');
    assert.equal(hotelEstancia.precioPagado, null);
    assert.equal(hotelEstancia.modalidadPrecioPagado, 'por_noche');

    hotelEstancia.cambiarEstado('Idea');
    assert.equal(hotelEstancia.precioPagado, null);
    assert.throws(() => hotelEstancia.actualizarPrecios({ precioPagado: 1500 }), ValidationError);

    // Rechazar divergencia explícita entre precioGuardado y tarifa base al construir
    assert.throws(
      () =>
        new Vuelo({
          id: 'v-div',
          viajeId: 'v1',
          nombre: 'Vuelo Divergente',
          tarifasPorClase: { economica: 4000 },
          precioGuardado: 5000,
          creadoPor: 'u1',
        }),
      ValidationError
    );
    assert.throws(
      () =>
        new Hospedaje({
          id: 'h-div',
          viajeId: 'v1',
          nombre: 'Hotel Divergente',
          tarifasPorHabitacion: { sencilla: 3000 },
          precioGuardado: 2500,
          creadoPor: 'u1',
        }),
      ValidationError
    );
    assert.throws(
      () =>
        new Actividad({
          id: 'a-div',
          viajeId: 'v1',
          nombre: 'Actividad Divergente',
          costoPorPersona: 1200,
          precioGuardado: 1500,
          creadoPor: 'u1',
        }),
      ValidationError
    );
  });
});
