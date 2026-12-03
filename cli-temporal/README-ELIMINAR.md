# Interfaz Temporal de Terminal (`cli-temporal`)

Esta carpeta contiene un **cliente temporal de consola** diseñado exclusivamente para probar y demostrar el backend REST de **Travelz** antes de conectar la interfaz gráfica final (web o móvil).

## Garantía de desacoplamiento

- Ningún archivo en `cli-temporal/` importa código interno de la carpeta del servidor.
- Todas las operaciones se ejecutan **100% vía HTTP REST** (`fetch`) contra `API_URL` (`http://localhost:4000/api`) enviando `Authorization: Bearer <token>`.
- `npm run cli` abre una interfaz de terminal persistente a pantalla completa navegable con flechas (`↑`/`↓`/`←`/`→`), botones con `Enter` y retroceso con `Esc`, adaptándose dinámicamente al tamaño de la ventana sin dependencias externas.

## Cómo eliminarla cuando llegue la interfaz gráfica

Cuando el equipo conecte el frontend gráfico:

1. Elimina esta carpeta por completo:
   ```bash
   rm -rf cli-temporal
   ```
2. (Opcional) Quita los scripts `"cli"` y `"demo"` de `package.json`.

El backend en `backend/` y toda la suite de pruebas en `tests/` seguirán funcionando sin tocar una sola línea.
