const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

class ApiClientError extends Error {
  constructor(status, codigo, message) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.codigo = codigo;
  }
}

/**
 * Cliente HTTP REST puro para consumir el backend de Travelz desde terminal.
 * Desacoplado totalmente del código del servidor; reemplazable por cualquier frontend gráfico.
 */
class TravelzApiClient {
  constructor(baseUrl = process.env.API_URL || 'http://localhost:4000/api') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.sesiones = new Map();
    this.sesionActivaEmail = null;
  }

  get sesionActiva() {
    if (!this.sesionActivaEmail) return null;
    return this.sesiones.get(this.sesionActivaEmail) || null;
  }

  get token() {
    return this.sesionActiva?.token || null;
  }

  guardarSesion({ usuario, token }) {
    this.sesiones.set(usuario.email, { usuario, token });
    this.sesionActivaEmail = usuario.email;
  }

  cambiarSesion(email) {
    if (!this.sesiones.has(email)) {
      throw new Error(`No hay sesión guardada para ${email}`);
    }
    this.sesionActivaEmail = email;
    return this.sesionActiva;
  }

  listarSesionesGuardadas() {
    return Array.from(this.sesiones.values());
  }

  cerrarSesionActiva() {
    if (this.sesionActivaEmail) {
      this.sesiones.delete(this.sesionActivaEmail);
      const siguiente = this.sesiones.keys().next().value || null;
      this.sesionActivaEmail = siguiente;
    }
  }

  async request(method, endpoint, body = null) {
    const headers = { Accept: 'application/json' };
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    let response;
    try {
      response = await fetch(`${this.baseUrl}${endpoint}`, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      throw new ApiClientError(
        0,
        'SERVIDOR_INACCESIBLE',
        `No se pudo conectar con ${this.baseUrl}. Inicia el backend con 'npm start' (${error.message})`
      );
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const mensajeFallback = `Error HTTP ${response.status} desde ${this.baseUrl} (respuesta ajena o sin JSON; verifica que 'npm start' esté corriendo)`;
      throw new ApiClientError(
        response.status,
        payload.codigo || 'ERROR_HTTP',
        payload.mensaje || payload.message || mensajeFallback
      );
    }

    return payload.datos !== undefined ? payload.datos : payload;
  }

  health() {
    return this.request('GET', '/health');
  }

  async registrar(datos) {
    const res = await this.request('POST', '/cuentas/registro', datos);
    this.guardarSesion(res);
    return res;
  }

  async login(datos) {
    const res = await this.request('POST', '/cuentas/login', datos);
    this.guardarSesion(res);
    return res;
  }

  async logout() {
    if (this.token) {
      await this.request('POST', '/cuentas/logout', {});
    }
    this.cerrarSesionActiva();
    return { sesionCerrada: true };
  }

  consultarInvitacion(token) {
    return this.request('GET', `/invitaciones/${token}`);
  }

  perfil() {
    return this.request('GET', '/cuentas/perfil');
  }

  async editarPerfil(datos) {
    const usuarioActualizado = await this.request('PUT', '/cuentas/perfil', datos);
    if (this.sesionActiva) {
      this.guardarSesion({ usuario: usuarioActualizado, token: this.token });
    }
    return usuarioActualizado;
  }

  crearViaje(datos) {
    return this.request('POST', '/viajes', datos);
  }

  listarViajes() {
    return this.request('GET', '/viajes');
  }

  obtenerViaje(viajeId) {
    return this.request('GET', `/viajes/${viajeId}`);
  }

  editarViaje(viajeId, datos) {
    return this.request('PUT', `/viajes/${viajeId}`, datos);
  }

  eliminarViaje(viajeId) {
    return this.request('DELETE', `/viajes/${viajeId}`);
  }

  crearInvitacion(viajeId, datos = {}) {
    return this.request('POST', `/viajes/${viajeId}/invitaciones`, datos);
  }

  listarInvitaciones(viajeId) {
    return this.request('GET', `/viajes/${viajeId}/invitaciones`);
  }

  revocarInvitacion(viajeId, invitacionId) {
    return this.request('DELETE', `/viajes/${viajeId}/invitaciones/${invitacionId}`);
  }

  aceptarInvitacion(token) {
    return this.request('POST', '/invitaciones/aceptar', { token });
  }

  removerIntegrante(viajeId, usuarioId) {
    return this.request('DELETE', `/viajes/${viajeId}/integrantes/${usuarioId}`);
  }

  registrarOpcion(viajeId, datos) {
    return this.request('POST', `/viajes/${viajeId}/opciones`, datos);
  }

  listarOpciones(viajeId, filtros = {}) {
    const query = new URLSearchParams();
    if (filtros.tipo) query.set('tipo', filtros.tipo);
    if (filtros.estado) query.set('estado', filtros.estado);
    const qs = query.toString();
    return this.request('GET', `/viajes/${viajeId}/opciones${qs ? `?${qs}` : ''}`);
  }

  obtenerOpcion(viajeId, opcionId) {
    return this.request('GET', `/viajes/${viajeId}/opciones/${opcionId}`);
  }

  cambiarEstadoOpcion(viajeId, opcionId, datos) {
    return this.request('PATCH', `/viajes/${viajeId}/opciones/${opcionId}/estado`, datos);
  }

  actualizarPreciosOpcion(viajeId, opcionId, datos) {
    return this.request('PATCH', `/viajes/${viajeId}/opciones/${opcionId}/precios`, datos);
  }

  eliminarOpcion(viajeId, opcionId) {
    return this.request('DELETE', `/viajes/${viajeId}/opciones/${opcionId}`);
  }

  obtenerMisPreferencias(viajeId) {
    return this.request('GET', `/viajes/${viajeId}/preferencias/mias`);
  }

  guardarMisPreferencias(viajeId, datos) {
    return this.request('PUT', `/viajes/${viajeId}/preferencias/mias`, datos);
  }

  obtenerMiPresupuesto(viajeId) {
    return this.request('GET', `/viajes/${viajeId}/presupuesto/mio`);
  }

  obtenerPresupuestoGrupal(viajeId) {
    return this.request('GET', `/viajes/${viajeId}/presupuesto/grupal`);
  }
}

module.exports = { TravelzApiClient, ApiClientError };
