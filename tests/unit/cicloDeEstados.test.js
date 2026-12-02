const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { CicloDeEstados } = require('../../backend/domain/opciones/CicloDeEstados');
const OpcionDeViaje = require('../../backend/domain/opciones/OpcionDeViaje');
const Actividad = require('../../backend/domain/opciones/Actividad');
const { ValidationError } = require('../../backend/domain/errors/DomainError');

describe('CicloDeEstados y OpcionDeViaje (pruebas unitarias)', () => {
  it('impide instanciar OpcionDeViaje directamente por ser abstracta', () => {
    assert.throws(
      () =>
        new OpcionDeViaje({
          id: '1',
          viajeId: 'v1',
          tipo: 'actividad',
          nombre: 'X',
          precioGuardado: 100,
          creadoPor: 'u1',
        }),
      /abstracta/i
    );
  });

  it('permite transiciones válidas y exige precioPagado al pasar a Reservado (TRIP-13)', () => {
    const opcion = new Actividad({
      id: 'op1',
      viajeId: 'v1',
      nombre: 'Museo Maya',
      costoPorPersona: 400,
      creadoPor: 'u1',
    });

    assert.equal(opcion.estado, 'Idea');
    opcion.cambiarEstado('Considerando');
    opcion.cambiarEstado('Favorito');
    opcion.cambiarEstado('Seleccionado');
    assert.equal(opcion.estado, 'Seleccionado');

    assert.throws(() => opcion.cambiarEstado('Reservado'), ValidationError);
    assert.throws(() => opcion.cambiarEstado('Reservado', 0), ValidationError);
    assert.throws(() => opcion.cambiarEstado('Reservado', -50), ValidationError);

    opcion.cambiarEstado('Reservado', 350);
    assert.equal(opcion.estado, 'Reservado');
    assert.equal(opcion.precioVigente(), 350);
  });

  it('rechaza transiciones prohibidas y normaliza mayúsculas/minúsculas', () => {
    assert.equal(CicloDeEstados.normalizarEstado('seleccionado'), 'Seleccionado');
    assert.throws(() => CicloDeEstados.validarTransicion('Descartado', 'Reservado', 500), ValidationError);
    assert.throws(() => CicloDeEstados.validarTransicion('Reservado', 'Idea'), ValidationError);
    assert.throws(() => CicloDeEstados.validarTransicion('Idea', 'Idea'), ValidationError);
    assert.throws(() => CicloDeEstados.normalizarEstado('Pendiente'), ValidationError);
  });
});
