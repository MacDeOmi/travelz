const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const PeriodoDelViaje = require('../../backend/domain/shared/PeriodoDelViaje');
const ValidacionComun = require('../../backend/domain/shared/ValidacionComun');
const { Invitacion, ESTADOS_INVITACION } = require('../../backend/domain/viajes/Invitacion');
const { ValidationError } = require('../../backend/domain/errors/DomainError');

describe('PeriodoDelViaje, ValidacionComun e Invitacion (pruebas unitarias)', () => {
  it('calcula días y noches correctamente y valida orden de fechas', () => {
    const p1 = new PeriodoDelViaje('2026-12-10', '2026-12-14');
    assert.equal(p1.noches, 4);
    assert.equal(p1.dias, 5);

    const pMismoDia = new PeriodoDelViaje('2026-12-10', '2026-12-10');
    assert.equal(pMismoDia.noches, 0);
    assert.equal(pMismoDia.dias, 1);

    assert.throws(() => new PeriodoDelViaje('2026-12-15', '2026-12-10'), ValidationError);
    assert.throws(() => new PeriodoDelViaje('2026-02-30', '2026-03-02'), ValidationError);
  });

  it('valida correos, contraseñas, montos y enlaces opcionales', () => {
    assert.equal(ValidacionComun.validarEmail('  Omar@Travelz.MX '), 'omar@travelz.mx');
    assert.throws(() => ValidacionComun.validarEmail('correo-invalido'), ValidationError);

    assert.equal(ValidacionComun.validarPassword('abc123'), 'abc123');
    assert.throws(() => ValidacionComun.validarPassword('12345'), ValidationError);
    assert.throws(() => ValidacionComun.validarPassword('a'.repeat(73)), ValidationError);

    assert.equal(ValidacionComun.validarMontoNoNegativo(0, 'x'), 0);
    assert.throws(() => ValidacionComun.validarMontoPositivo(0, 'x'), ValidationError);
    assert.throws(() => ValidacionComun.validarMontoNoNegativo(-1, 'x'), ValidationError);
    assert.throws(() => ValidacionComun.validarMontoNoNegativo(true, 'x'), ValidationError);

    assert.equal(ValidacionComun.validarEnlaceOpcional(''), null);
    assert.equal(ValidacionComun.validarEnlaceOpcional('https://aeromexico.com'), 'https://aeromexico.com');
    assert.throws(() => ValidacionComun.validarEnlaceOpcional('javascript:alert(1)'), ValidationError);
  });

  it('valida expiraEn obligatorio y sincroniza estado EXPIRADA en Invitacion', () => {
    assert.throws(
      () =>
        new Invitacion({
          id: 'i1',
          viajeId: 'v1',
          token: 'abc12345',
          creadoPor: 'u1',
          expiraEn: null,
        }),
      ValidationError
    );
    assert.throws(
      () =>
        new Invitacion({
          id: 'i1',
          viajeId: 'v1',
          token: 'abc12345',
          creadoPor: 'u1',
          expiraEn: 'fecha-corrupta',
        }),
      ValidationError
    );

    const inv = new Invitacion({
      id: 'i2',
      viajeId: 'v1',
      token: 'token12345',
      creadoPor: 'u1',
      expiraEn: '2026-01-01T00:00:00.000Z',
    });
    assert.throws(() => inv.validarParaUsuario({ email: 'a@b.com' }, new Date('2026-02-01')), ValidationError);
    assert.equal(inv.estado, ESTADOS_INVITACION.EXPIRADA);

    const invActiva = new Invitacion({
      id: 'i3',
      viajeId: 'v1',
      token: 'token-rev-123',
      creadoPor: 'u1',
      expiraEn: '2028-01-01T00:00:00.000Z',
    });
    invActiva.revocar(new Date('2027-01-01'));
    assert.equal(invActiva.estado, ESTADOS_INVITACION.REVOCADA);
    assert.throws(() => invActiva.validarParaUsuario({ email: 'a@b.com' }), ValidationError);

    // Validar fechas pasadas en PeriodoDelViaje
    const periodoPasado = new PeriodoDelViaje('2020-01-01', '2020-01-05');
    assert.throws(
      () => periodoPasado.validarNoEnElPasado(new Date('2026-12-02T12:00:00')),
      ValidationError
    );
  });
});
