# hyperGames Studio

Control plane autónomo de autoría, auditoría estática, verificación con Godot 4 y publicación de videojuegos (2D y 3D) a partir de lenguaje natural.

> **Documento rector y registro vivo de capacidades:** [`docs/HYPERGAMES_AUTONOMOUS_GAME_FACTORY_SPEC.md`](docs/HYPERGAMES_AUTONOMOUS_GAME_FACTORY_SPEC.md)  
> **Auditoría técnica Fase 0 (TS vs Python):** [`docs/FASE0_AUDITORIA_UNIFICACION.md`](docs/FASE0_AUDITORIA_UNIFICACION.md)

---

## Arquitectura actual del repositorio

El repositorio contiene actualmente **dos rutas de backend** documentadas en detalle en [`docs/FASE0_AUDITORIA_UNIFICACION.md`](docs/FASE0_AUDITORIA_UNIFICACION.md):

1. **Control Plane Web activo (TypeScript / Express / React / Three.js — raíz, `server.ts`, `server/`, `src/`)**
   - Sirve la interfaz web de estudio (`src/`) y la API `/api/*` en el puerto `3000`.
   - Orquesta generación y refinamiento con Gemini (`@google/genai`, usando `GEMINI_API_KEY` solo en servidor) o proveedores externos compatibles con OpenAI.
   - Ejecuta auditoría estática de escenas `.tscn`, GDScript 2.0, shaders `.gdshader` y SVG (`server/godotValidator.ts`), verificación headless con Godot cuando el binario está instalado, bucles de auto-reparación, empaquetado `.zip`, publicación en GitHub y previsualización 3D interactiva (`src/components/Godot3DPreview.tsx`).

2. **Backend Python de origen / exportación Android (`backend/hipergames/`)**
   - Servicio FastAPI (`/api/v1/*`) descrito en [`backend/README.md`](backend/README.md).
   - Conserva el módulo de exportación y firma de APK Android (`backend/hipergames/exporter.py`, ver [`backend/docs/EXPORTACION_APK_TERMUX.md`](backend/docs/EXPORTACION_APK_TERMUX.md)) y la batería de pruebas automáticas (`backend/tests/run_tests.py`).

## Requisitos e instalación en el entorno

### 1. Aplicación Web y servidor Node.js (obligatorio)
- **Node.js >= 20** y **npm**
```bash
npm install
npm run lint
npm run build
npm run dev   # http://127.0.0.1:3000
```

Variables de entorno en `.env` (ver `.env.example`):
- `GEMINI_API_KEY`: opcional si se usa un proveedor externo desde la pestaña **Integraciones**; obligatoria en servidor para usar el motor Gemini integrado.
- `HIPERGAMES_GODOT_BIN`: ruta opcional al binario de Godot 4 (por defecto también busca `.hypergames_data/bin/godot` o `godot` / `godot4` en `PATH`).

### 2. Backend Python y pruebas de regresión (opcional / exportación APK)
- **Python >= 3.11** y dependencias en `backend/requirements.txt`:
```bash
pip install -r backend/requirements.txt
cd backend && python3 tests/run_tests.py
```

### 3. Motor Godot 4 headless (opcional para verificación real y ClassDB)
Si deseas verificación real (`--import`, smoke test y `tests/playtest.gd`) además de la auditoría estática, coloca el binario Godot 4 Linux/Termux en `.hypergames_data/bin/godot` o exporta `HIPERGAMES_GODOT_BIN`.

Para despliegue en Termux/Android, consulta [`README-TERMUX.md`](README-TERMUX.md) y `install-termux.sh`.
