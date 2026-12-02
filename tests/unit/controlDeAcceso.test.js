const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Viaje = require('../../backend/domain/viajes/Viaje');
const { ROLES_VIAJE } = require('../../backend/domain/viajes/Integrante');
const ControlDeAcceso = require('../../backend/domain/viajes/ControlDeAcceso');
const {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} = require('../../backend/domain/errors/DomainError');

describe('ControlDeAcceso por roles (pruebas unitarias)', () => {
  const viaje = new Viaje({
    id: 'v1',
    nombre: 'Viaje Test',
    destino: 'Oaxaca',
    fechaInicio: '2026-12-10',
    fechaFin: '2026-12-12',
    creadoPor: 'u-prop',
    integrantes: [
      { viajeId: 'v1', usuarioId: 'u-prop', rol: ROLES_VIAJE.PROPIETARIO, nombre: 'Omar' },
      { viajeId: 'v1', usuarioId: 'u-viaj', rol: ROLES_VIAJE.VIAJERO, nombre: 'Roberto' },
    ],
  });

  it('concede permisos totales al propietario y solo lectura/participación al viajero', () => {
    assert.equal(ControlDeAcceso.puedeVer(viaje, 'u-prop'), true);
    assert.equal(ControlDeAcceso.puedeEditar(viaje, 'u-prop'), true);
    assert.equal(ControlDeAcceso.puedeInvitar(viaje, 'u-prop'), true);

    assert.equal(ControlDeAcceso.puedeVer(viaje, 'u-viaj'), true);
    assert.equal(ControlDeAcceso.puedeEditar(viaje, 'u-viaj'), false);
    assert.equal(ControlDeAcceso.puedeInvitar(viaje, 'u-viaj'), false);

    assert.equal(ControlDeAcceso.puedeVer(viaje, 'u-ajeno'), false);
  });

  it('lanza ForbiddenError cuando un viajero o ajeno intenta acciones restringidas', () => {
    assert.throws(() => ControlDeAcceso.verificarIntegrante(viaje, 'u-ajeno'), ForbiddenError);
    assert.throws(() => ControlDeAcceso.verificarPropietario(viaje, 'u-viaj'), ForbiddenError);
    assert.throws(() => ControlDeAcceso.verificarPropietario(viaje, 'u-ajeno'), ForbiddenError);
  });

  it('valida remoción de integrantes impidiendo auto-remoción del propietario', () => {
    assert.doesNotThrow(() => ControlDeAcceso.validarRemocionIntegrante(viaje, 'u-prop', 'u-viaj'));
    assert.throws(
      () => ControlDeAcceso.validarRemocionIntegrante(viaje, 'u-prop', 'u-prop'),
      ValidationError
    );
    assert.throws(
      () => ControlDeAcceso.validarRemocionIntegrante(viaje, 'u-prop', 'u-ajeno'),
      NotFoundError
    );
    assert.throws(
      () => ControlDeAcceso.validarRemocionIntegrante(viaje, 'u-viaj', 'u-prop'),
      ForbiddenError
    );
  });
});
