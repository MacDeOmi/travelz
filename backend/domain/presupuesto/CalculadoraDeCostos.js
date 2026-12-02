const ValidacionComun = require('../shared/ValidacionComun');
const { ESTADOS_COMPUTABLES_PRESUPUESTO } = require('../opciones/CicloDeEstados');

/**
 * Calculadora pura de costos individuales y grupales (SRP y estilo funcional).
 * No consulta repositorios ni conoce los subtipos concretos de OpcionDeViaje (OCP/LSP).
 */
class CalculadoraDeCostos {
  static calcularResumenIndividual(opciones, preferencias, periodo) {
    const opcionesComputables = (opciones || []).filter((opcion) =>
      ESTADOS_COMPUTABLES_PRESUPUESTO.includes(opcion.estado)
    );

    const desglose = opcionesComputables.map((opcion) => {
      const costoIndividual = ValidacionComun.redondearMoneda(
        opcion.costoPara(preferencias, periodo)
      );
      return {
        opcionId: opcion.id,
        tipo: opcion.tipo,
        nombre: opcion.nombre,
        estado: opcion.estado,
        precioVigente: opcion.precioVigente(),
        costoIndividual,
      };
    });

    const costoTotalIndividual = ValidacionComun.redondearMoneda(
      desglose.reduce((acumulado, item) => acumulado + item.costoIndividual, 0)
    );

    const presupuestoMaximo = ValidacionComun.redondearMoneda(preferencias.presupuestoMaximo);
    const configuradas = preferencias.configuradas !== false;
    const diferencia = ValidacionComun.redondearMoneda(costoTotalIndividual - presupuestoMaximo);
    const excedente = configuradas ? Math.max(0, diferencia) : 0;
    const disponible = configuradas ? Math.max(0, ValidacionComun.redondearMoneda(-diferencia)) : 0;
    const excedePresupuesto = configuradas && costoTotalIndividual > presupuestoMaximo;

    let alerta = 'DENTRO_DE_PRESUPUESTO';
    if (!configuradas) {
      alerta = 'SIN_PREFERENCIAS';
    } else if (excedePresupuesto) {
      alerta = 'EXCEDE_PRESUPUESTO';
    }

    return {
      usuarioId: preferencias.usuarioId,
      viajeId: preferencias.viajeId,
      preferenciasConfiguradas: configuradas,
      preferencias: preferencias.toJSON(),
      periodo: periodo.toJSON(),
      costoTotalIndividual,
      presupuestoMaximo,
      excedente,
      disponible,
      excedePresupuesto,
      alerta,
      desglose,
    };
  }

  static calcularResumenGrupal(opciones, integrantesConPreferencias, periodo) {
    const desglosePorViajero = (integrantesConPreferencias || []).map(
      ({ integrante, preferencias }) => {
        const resumen = CalculadoraDeCostos.calcularResumenIndividual(
          opciones,
          preferencias,
          periodo
        );
        return {
          usuarioId: integrante.usuarioId,
          nombre: integrante.nombre,
          email: integrante.email,
          rol: integrante.rol,
          ...resumen,
        };
      }
    );

    const presupuestoTotalViaje = ValidacionComun.redondearMoneda(
      desglosePorViajero.reduce((sum, viajero) => sum + viajero.costoTotalIndividual, 0)
    );

    return {
      periodo: periodo.toJSON(),
      totalIntegrantes: desglosePorViajero.length,
      presupuestoTotalViaje,
      integrantesConExcedente: desglosePorViajero.filter((v) => v.excedePresupuesto).length,
      desglosePorViajero,
    };
  }
}

module.exports = CalculadoraDeCostos;
