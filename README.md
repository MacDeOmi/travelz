# Travelz — Backend REST API (MVP)

Backend REST API del proyecto **Travelz** (planificador colaborativo de viajes en grupo cuyo diferenciador es el **presupuesto individual por viajero**).

Diseñado e implementado para el Proyecto Ordinario de **Ingeniería de Software I** siguiendo fielmente la arquitectura y principios definidos en el Informe del Segundo Parcial:

- **Arquitectura Cliente-Servidor** con **Backend Monolítico Modular en 4 Capas** (`Presentación`, `Aplicación`, `Dominio`, `Infraestructura`).
- **Base de datos relacional SQLite** (`better-sqlite3`) con llaves foráneas y transacciones ACID locales.
- **Autenticación con JWT** (`Bearer <token>`) y hash seguro con **bcrypt**.
- **Interfaz temporal de terminal (`cli-temporal/`)** completamente desacoplada vía HTTP REST, lista para eliminarse cuando se conecte la interfaz gráfica.

---

## Arquitectura en 4 Capas y Principios Aplicados

```text
backend/
├── presentation/      # Capa 1: API REST Express, middlewares auth/error, controladores y rutas
├── application/       # Capa 2: Casos de uso por módulo (Cuentas, Viajes, Opciones, Presupuesto)
├── domain/            # Capa 3: Entidades, reglas, CalculadoraDeCostos y puertos (0 deps externas)
├── infrastructure/    # Capa 4: Repositorios SQLite, bcrypt, JWT y correo simulado
├── container.js       # Inyección de dependencias (DIP + ISP)
├── app.js             # Ensamblado de Express
└── server.js          # Arranque del servidor HTTP
```

| Principio | Implementación real en el código |
| :--- | :--- |
| **S — Responsabilidad única** | `ControlDeAcceso` solo valida permisos por rol; `CalculadoraDeCostos` solo calcula costos; `CicloDeEstados` solo valida transiciones. |
| **O — Abierto / Cerrado** | `OpcionDeViaje` (abstracta) + `Vuelo`, `Hospedaje`, `Actividad` + `OpcionFactory` permiten agregar un nuevo tipo (p. ej. `RentaDeAuto`) sin modificar `CalculadoraDeCostos`. |
| **L — Sustitución de Liskov** | Todo subtipo implementa `costoPara(preferencias, periodo)` devolviendo monto `>= 0`. `Actividad` ignora habitación/cabina sin lanzar errores. |
| **I — Segregación de interfaces** | `ConsultaDeViaje` (solo lectura/membresía) vs `AdministracionDeViaje` (mutar integrantes) y `ConsultaDeOpciones` en `backend/domain/ports/`. |
| **D — Inversión de dependencias** | Dominio y Aplicación dependen de puertos (`RepositorioDe*`, `EnviadorDeInvitaciones`, `CifradorDeContrasenas`, `ProveedorDeTokens`); `container.js` inyecta las implementaciones de Infraestructura. |
| **DRY** | `ValidacionComun` centraliza validaciones de correo, montos, URLs y fechas; `PeriodoDelViaje` calcula `dias` y `noches` una sola vez. |
| **KISS** | Monolito modular en un proceso con SQLite local y `CicloDeEstados` basado en tabla declarativa de transiciones sin motores de flujo complejos. |
| **YAGNI** | Implementa exactamente el alcance **V1 – MVP** (`TRIP-5` a `TRIP-13`, `TRIP-15`, `TRIP-16`, `HU-03`, `HU-10`, `HU-15`, `HU-16`, `HU-21..24`). Excluye funcionalidades de V2 (gastos compartidos, ahorro, votaciones, checklist, APIs externas y WebSockets). |

---

## Requisitos e Instalación

- **Node.js** 20+ (probado en Node v24)
- **npm**

```bash
npm install
cp .env.example .env   # (opcional; ya existe un .env listo para desarrollo local)
```

---

## Ejecución

### 1. Levantar el servidor Backend REST API

```bash
npm start
# o con recarga automática:
npm run dev
```

Servidor disponible en `http://localhost:4000` (healthcheck en `GET /api/health`).

### 2. Probar con la Interfaz Temporal de Terminal (`cli-temporal/`)

En otra terminal (con el backend encendido):

```bash
# Ejecutar el escenario demo completo (Omar, Roberto y Bernardo):
npm run demo

# O abrir el menú interactivo en terminal (navegable con flechas, botones y vista responsiva):
npm run cli
```

> **Nota sobre la CLI temporal:** `cli-temporal/` se comunica **exclusivamente por HTTP REST** (`fetch`) y no importa nada de `backend/`. Para borrarla al pasar a interfaz gráfica, revisa [cli-temporal/README-ELIMINAR.md](./cli-temporal/README-ELIMINAR.md).

### 3. Ejecutar pruebas unitarias y de integración

```bash
npm test              # Todas las pruebas (unitarias + integración)
npm run test:unit     # Solo pruebas unitarias de dominio
npm run test:integration
```

### 4. Probar en Postman

Importa [docs/Travelz_Postman_Collection.json](./docs/Travelz_Postman_Collection.json) en Postman. Incluye variables automáticas (`{{token}}`, `{{viajeId}}`, `{{invitacionToken}}`, `{{opcionId}}`).

---

## Endpoints de la API REST (`/api`)

| Módulo | Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| Salud | `GET` | `/api/health` | Público | Estado del servicio |
| Cuentas | `POST` | `/api/cuentas/registro` | Público | Registrar cuenta (acepta `tokenInvitacion` opcional) |
| Cuentas | `POST` | `/api/cuentas/login` | Público | Iniciar sesión y obtener JWT (`HS256`) |
| Cuentas | `POST` | `/api/cuentas/logout` | Privado | Cerrar sesión revocando los tokens emitidos (`tokenVersion`) |
| Cuentas | `GET` | `/api/cuentas/perfil` | Privado | Obtener perfil autenticado |
| Cuentas | `PUT` | `/api/cuentas/perfil` | Privado | Editar nombre o `fotoUrl` |
| Viajes | `POST` | `/api/viajes` | Privado | Crear viaje (autor queda como `PROPIETARIO`) |
| Viajes | `GET` | `/api/viajes` | Privado | Listar viajes donde el usuario es integrante |
| Viajes | `GET` | `/api/viajes/:viajeId` | Integrante | Ver detalle del viaje e integrantes (emails enmascarados a viajeros) |
| Viajes | `PUT` | `/api/viajes/:viajeId` | Propietario | Editar datos o fechas del viaje |
| Viajes | `DELETE` | `/api/viajes/:viajeId` | Propietario | Eliminar viaje |
| Invitaciones | `POST` | `/api/viajes/:viajeId/invitaciones` | Propietario | Generar invitación por correo o enlace abierto |
| Invitaciones | `GET` | `/api/viajes/:viajeId/invitaciones` | Propietario | Listar invitaciones del viaje (sincroniza `EXPIRADA`) |
| Invitaciones | `DELETE` | `/api/viajes/:viajeId/invitaciones/:invitacionId` | Propietario | Revocar una invitación pendiente (`REVOCADA`) |
| Invitaciones | `GET` | `/api/invitaciones/:token` | Público | Vista previa pública de una invitación sin exponer correos |
| Invitaciones | `POST` | `/api/invitaciones/aceptar` | Privado | Unirse a un viaje con `token` como `VIAJERO` |
| Invitaciones | `DELETE` | `/api/viajes/:viajeId/integrantes/:usuarioId` | Propietario | Remover a un integrante del viaje |
| Opciones | `POST` | `/api/viajes/:viajeId/opciones` | Integrante | Registrar opción manual (`vuelo`, `hospedaje`, `actividad`) |
| Opciones | `GET` | `/api/viajes/:viajeId/opciones` | Integrante | Listar y filtrar (`?tipo=...&estado=...`) |
| Opciones | `GET` | `/api/viajes/:viajeId/opciones/:opcionId` | Integrante | Detalle de una opción |
| Opciones | `PATCH` | `/api/viajes/:viajeId/opciones/:opcionId/estado` | Prop. o Autor | Cambiar estado (`Reservado` exige `precioPagado > 0`) |
| Opciones | `PATCH` | `/api/viajes/:viajeId/opciones/:opcionId/precios` | Prop. o Autor | Actualizar `precioGuardado` / `precioPagado` / tarifas / `ocupantes` |
| Opciones | `DELETE` | `/api/viajes/:viajeId/opciones/:opcionId` | Prop. o Autor | Eliminar opción |
| Preferencias | `GET` | `/api/viajes/:viajeId/preferencias/mias` | Integrante | Ver mis preferencias y tope de presupuesto |
| Preferencias | `PUT` | `/api/viajes/:viajeId/preferencias/mias` | Integrante | Guardar mis preferencias y tope máximo |
| Presupuesto | `GET` | `/api/viajes/:viajeId/presupuesto/mio` | Integrante | Costo individual calculado y alerta de excedente |
| Presupuesto | `GET` | `/api/viajes/:viajeId/presupuesto/grupal` | Propietario | Presupuesto total del viaje y desglose por viajero |
