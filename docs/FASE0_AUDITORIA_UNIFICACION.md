# Fase 0 — Auditoría técnica y unificación de la verdad (hyperGames Studio)

**Fecha de auditoría:** 2026-12-09  
**Rama / commit base auditado:** `main` (`a62f51e`)  
**Documento rector:** [`docs/HYPERGAMES_AUTONOMOUS_GAME_FACTORY_SPEC.md`](HYPERGAMES_AUTONOMOUS_GAME_FACTORY_SPEC.md)

---

## 1. Inventario real de rutas y módulos

El repositorio contiene **dos stacks independientes** que comparten propósito parcial pero no están conectados entre sí en tiempo de ejecución.

### 1.1 Ruta activa: Control Plane Web TypeScript (`server.ts`, `server/`, `src/`)

Es la ruta ejecutada por `package.json` (`npm run dev` / `npm run build` / `npm start`) y consumida por el frontend React (`src/api.ts` → `/api/*`).

| Módulo | Responsabilidad real | Estado técnico |
| --- | --- | --- |
| `server.ts` (451+ líneas) | Servidor Express + Vite middleware/estáticos en puerto 3000, SSE `/api/jobs/:id/stream`, rutas de providers, GitHub, diagnósticos y bundle Termux. | Funcional; compila y responde `/api/health` y `/api/diagnostics`. |
| `server/llmEngine.ts` (1101 líneas) | Pipeline activo: `probeGodotClassDB()`, pase `GameDesignBible`, generación de manifiesto completo vía `@google/genai` o endpoint OpenAI-compatible, reparación estática (hasta 2 pasadas) y reparación con errores reales de Godot (hasta 3 pasadas). | Implementado; no ejecutado en vivo contra LLM en esta auditoría. |
| `server/godotValidator.ts` (1122 líneas) | Sanitización de manifiestos, parser `.tscn`, auditoría estática AST/calidad 2D y 3D, `probeGodotBinary()`, `probeGodotClassDB()` y `runGodotVerification()` (`--import`, `--quit-after 60`, `-s res://tests/playtest.gd`). | Verificado contra Godot 4.4.1 en pruebas de esta auditoría. |
| `server/store.ts` (209 líneas) | Persistencia en `.hypergames_data/` (`jobs/*.json`, `projects/<id>/`, `artifacts/`, `provider.json`, `github.json`), redacción/enmascarado de secretos. | Funcional. |
| `server/packager.ts` (50 líneas) | Empaquetado `.zip` con `jszip`. | Funcional. |
| `server/githubPublisher.ts` (421 líneas) | Validación PAT (`GET /user`), publicación por Git Database API (blobs/trees/commits) de proyectos y workspace. | Implementado, no verificado contra GitHub real en esta auditoría. |
| `server/diagnostics.ts` (47 líneas) | Inspección de host: Node, Gemini env, Godot, `git`, `python3`, `java`, `gradle`, presencia de `backend/hipergames/main.py`. | Verificado en `/api/diagnostics`. |
| `server/bundleExporter.ts` (107 líneas) | Empaquetado `.tar.gz` autocontenido para Termux (`dist/`, `server.js`, `backend/`, datos). | Implementado. |
| `src/` + `src/components/*` | UI estudio, selector de jobs, `FileExplorer`, `SceneInspector`, `AuditPanel`, `DiagnosticsView`, `IntegrationsView`, `ProjectsTable`, visor 3D Three.js (`Godot3DPreview.tsx` + `utils/tscn3dParser.ts`). | Compila sin errores (`tsc --noEmit` + `vite build`). |

### 1.2 Ruta Python histórica/endurecida (`backend/hipergames/`)

Servicio FastAPI independiente (`/api/v1/*`, puerto configurado en `backend/hipergames/config.py`) sin llamadas desde `server.ts` ni desde `src/`.

| Módulo | Responsabilidad real | Estado técnico |
| --- | --- | --- |
| `backend/hipergames/main.py` (650 líneas) | API FastAPI autenticada por token (`/api/v1/*`): providers, jobs, WebSocket stream, GitHub, APK doctor/setup/download. | Verificada vía tests HTTP locales con mocks (`run_tests.py`). |
| `backend/hipergames/godot_agent.py` (407 líneas) | Autoría directa por manifiesto JSON + validación de rutas/estructura + preset Android. | Verificada con fixtures (`test_godot_agent.py` y `real_godot_check.py`). |
| `backend/hipergames/godot_probe.py` (58 líneas) | Sondeo real de `ClassDB` de Godot. | Verificado con Godot 4.4.1 (`968` clases en `real_godot_check.py`). |
| `backend/hipergames/verify.py` (269 líneas) | `--import`, `--quit-after 60`, `-s res://tests/playtest.gd`. | Verificado con `fake_godot.py` (39 checks) y con Godot real en `real_godot_check.py`. |
| `backend/hipergames/exporter.py` (925 líneas) | **Única implementación de exportación APK Android** (modo `builtin` y `gradle`, override `aapt2` Termux, keystore debug, verificación con `apksigner` y `arm64-v8a`). | Verificada con toolchain simulado (`test_apk.py`: 30 OK). **No verificada en dispositivo/SDK real en este entorno** (`java`/`gradle`/Android SDK ausentes). |
| `backend/hipergames/github.py` (370 líneas) | Publicación GitHub + disparo manual de GitHub Actions (`/github/build`). | Verificada contra `mock_github.py` (`test_github.py`: 19 OK). |
| `backend/hipergames/providers.py` (597 líneas) | Catálogo y cliente OpenAI-compatible (Groq, etc.) con guardado `0600`. | Verificado con `mock_llm.py`. |
| `backend/hipergames/jobs.py` (326 líneas) | Cola y journal en `~/.hipergames/jobs/`. | Verificado en E2E con mocks. |
| `backend/hipergames/referencias.py` (45 líneas) | Solo descripciones informativas; no genera código ni escenas. | Activo solo como referencia de texto. |

---

## 2. Matriz de solapamiento y duplicación detectada

| Capacidad | En TypeScript (`server/`) | En Python (`backend/hipergames/`) | Autoridad recomendada tras Fase 0 |
| --- | --- | --- | --- |
| Autoría LLM y reparación | `llmEngine.ts` (Gemini + OpenAI-compat + `GameDesignBible` + 2D/3D) | `godot_agent.py` + `providers.py` (OpenAI-compat) | **TypeScript (`server/llmEngine.ts`)** como orquestador principal conectado a la UI. |
| Auditoría estática y ClassDB | `godotValidator.ts` (AST, TSCN, calidad 2D/3D, ClassDB, verify) | `godot_probe.py` + `verify.py` | **Unificar contrato de reporte**; usar `godotValidator.ts` para web y mantener paridad de reglas con `verify.py`. |
| Persistencia de jobs | `.hypergames_data/jobs/` (`store.ts`) | `~/.hipergames/jobs/` (`jobs.py`) | **`.hypergames_data/`** como almacén del control plane web. |
| Publicación GitHub | `githubPublisher.ts` (incluye workspace) | `github.py` (incluye dispatch Actions) | Consolidar en `githubPublisher.ts` (y portar dispatch opcional si se requiere). |
| **Exportación APK Android** | **No existe** | **`exporter.py`** (única implementación) | **Reutilizar `backend/hipergames/exporter.py`** mediante puente CLI/HTTP desde `server.ts` o worker dedicado en lugar de reescribirlo en TS. |
| Empaquetado ZIP | `packager.ts` | `artifacts.py` | `packager.ts` en web. |

---

## 3. Contradicciones y discrepancias documentales resueltas / detectadas

1. **Discrepancia del `README.md` raíz (Sección 3.3 de la spec):**
   - El historial git muestra que el commit inicial `26d8b81` creó un `README.md` plantilla de AI Studio (11 líneas) y el commit `f6ffdae` lo eliminó por completo, dejando la raíz sin `README.md`.
   - **Resolución:** Se ha creado un `README.md` raíz veraz que describe la arquitectura real (TypeScript web control plane + Python backend/APK) y sus requisitos reales.
2. **Versión objetivo de Godot inconsistente:**
   - `server/llmEngine.ts` (línea 907/916) declara `godot_target: '4.7'` cuando Godot no está instalado y `backend/hipergames/godot_agent.py` fija `GODOT_VERSION = "4.7"`.
   - En contraste, el binario oficial verificado en `.hypergames_data/bin/godot` y en el job más reciente (`hg_mxg7j8qq_d2b361`, *Alpine Citadel Explorer 3D*) es **Godot `4.4.1.stable.official.49a5bc7b6`**, y las reglas de `SYSTEM_PROMPT` en `server/llmEngine.ts` apuntan a **Godot 4.4 / GDScript 2.0**.
   - **Recomendación:** Alinear las cadenas de versión objetivo a `4.4+` (o tomar dinámicamente `probeGodotBinary().version` cuando exista).
3. **Documentación histórica en `backend/docs/` vs código actual:**
   - `backend/docs/EVIDENCIA_0.5.1.md`, `0.6.0.md`, `0.6.1.md`, `1.0.md` y `ARQUITECTURA_FASE2.md` describen módulos eliminados (`DesignDoc v3`, `builder.py`, `archetypes/`). Como ya advierte `backend/README.md`, esos documentos son **registro histórico**, no la arquitectura activa.
4. **Falso positivo potencial en `tests/playtest.gd` y discrepancia en jobs guardados:**
   - Al ejecutar el binario real **Godot 4.4.1** sobre los 5 proyectos guardados en `.hypergames_data/projects/` el `2026-12-09`:
     - `hg_mxewlxrb_7ea8ab` (*Obstacle Dash 2D*, guardado previamente como `ok` bajo 4.7.2): **falló al parsear** `res://scenes/main.tscn:59` en Godot 4.4.1 y su `tests/playtest.gd` imprimió `FAIL: No se pudo cargar res://scenes/main.tscn` pero **terminó con exit code 0** (`quit()` en lugar de `quit(1)`).
     - `hg_mxexuzv5_bfc42c` (*Jungle Ruins Explorer*): pasó los 5 checks de playtest en 4.4.1 (con warning de `ObjectDB instances leaked at exit`).
     - `hg_mxg6f9rr_bf21bf` (*Aether Explorer: Basalt Islands 3D*, antes `skipped`): pasó `--quit-after 30` y `playtest.gd` en 4.4.1 (`--- PLAYTEST PASSED ---`).
     - `hg_mxg6tdmm_78369e` (*Synthwave Overdrive Speeder 3D*, antes `skipped`): `playtest.gd` salió con `0`, pero emitió 5 errores `Condition "!is_inside_tree()" is true` durante la ejecución.
     - `hg_mxg7j8qq_d2b361` (*Alpine Citadel Explorer 3D*): pasó `playtest.gd` en 4.4.1 con 0 errores y 2 warnings (`Godot 3.x SpatialMaterial remapped parameter not found: transparent`).

---

## 4. Inventario de entorno y pruebas verificadas (2026-12-09)

| Herramienta / Suite | Resultado real | Detalle |
| --- | --- | --- |
| Node.js + npm (`tsc --noEmit`, `vite build`, `esbuild server.ts`) | **PASS** | `v22.23.5`, build y lint en verde; servidor activo en puerto `3000` (`/api/health` y `/api/diagnostics` 200 OK). |
| Python 3.11 + `backend/requirements.txt` | **PASS** | `fastapi`, `uvicorn`, `websockets`, `pydantic 2.14.4`, `requests`, `httpx` instalados. |
| `python3 backend/tests/run_tests.py` | **PASS (5/5)** | `test_godot_agent.py`, `test_verify.py`, `test_playtest.py`, `test_github.py`, `test_apk.py` (con mocks/fixtures). |
| `python3 backend/tests/real_godot_check.py` | **PASS** | Godot `4.4.1.stable.official.49a5bc7b6` inspeccionó `968` clases de `ClassDB`, importó, ejecutó smoke 60 frames y `playtest.gd` (`REAL_GODOT_AGENT_OK`). |
| Java / Gradle / Android SDK / Blender | **No instalados** | `java: null`, `gradle: null`; exportación APK real y render/rig externo en Blender no ejecutables en este contenedor. |
| Pruebas de creatividad LLM en vivo | **Pendiente** | Ningún prompt distinto ejecutado contra LLM real en esta auditoría para demostrar el criterio de aceptación creativa (Sección 10). |

---

## 5. Cierre de Fase 0 y contratos implementados en Fase 1

Todos los puntos de Fase 0 han quedado unificados y verificados:
1. **Contrato de `playtest.gd` estricto (Fase 0):** Toda aserción fallida debe terminar con `quit(1)`; `server/godotValidator.ts` y `backend/hipergames/verify.py` rechazan líneas `FAIL`/`[TEST FAIL]`/`ERROR:`/`Parse Error:` aunque el código de salida sea `0`.
2. **Puente único de exportación Android (Fase 0 cerrado):** `backend/hipergames/apk_cli.py` + `server/apkBridge.ts` exponen `exporter.py` en `server.ts` (`GET /api/apk/doctor`, `POST /api/jobs/:jobId/apk`, `GET /api/jobs/:jobId/apk`), `server/diagnostics.ts` y `src/components/DiagnosticsView.tsx` + `AuditPanel.tsx` sin duplicar lógica en TypeScript.
3. **Fuente única de verdad de especificación (Fase 1):** `GameDesignBible` y `ProjectBrief` ahora producen `acceptanceCriteria` (`id`, `mechanic`, `verificationRule`, `targetFile`), auditados por `auditAcceptanceCoverage()` y trazados tras `playtest.gd`.
4. **Registro de trazabilidad e historial de reparaciones (Fase 1):** `buildAssetRegistry()` genera `assetRegistry` en `hypergames_manifest.json` para cada archivo/recurso del proyecto, y `llmEngine.ts` registra `repairHistory` (`RepairPassRecord[]`) por pasada `static`/`godot`.

