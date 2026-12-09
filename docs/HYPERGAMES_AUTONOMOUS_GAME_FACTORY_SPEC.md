# HyperGames Studio — Visión de producto, arquitectura objetivo y brecha de capacidades

> **Documento rector para todos los agentes que trabajen en HyperGames Studio.**
>
> Estado: visión y requisitos consolidados; no significa que todas estas capacidades estén implementadas.
> Plataforma prioritaria: Android.
> Principio estratégico: autonomía primero; dependencias externas solo como último recurso justificado.

## 1. Propósito

HyperGames no debe quedarse en un asistente que escribe código de videojuegos ni en un generador de escenas basadas en plantillas. El objetivo es construir una **fábrica autónoma de videojuegos**: recibe una descripción, interpreta el proyecto, diseña el juego, produce o construye sus recursos, implementa sistemas, integra todo, prueba el resultado, detecta defectos, repara y entrega un juego ejecutable.

El usuario interactúa principalmente mediante un Prompt. No se busca convertir la experiencia del usuario en un editor manual de escenas. Las herramientas de edición, motores y programas 3D pueden utilizarse internamente como instrumentos de producción controlados por los agentes.

La calidad debe abarcar simultáneamente:
- calidad visual y dirección artística;
- calidad de diseño y jugabilidad;
- calidad técnica, estabilidad y rendimiento;
- coherencia entre todos los sistemas;
- capacidad de verificar que el juego realmente funciona.

Un juego visualmente atractivo pero injugable no es un resultado aceptable. Un proyecto que compila pero no implementa lo solicitado tampoco.

## 2. Principios no negociables

1. **Auditar antes de modificar.** Leer la arquitectura y reutilizar lo que funciona. No reiniciar el proyecto ni eliminar módulos sin justificación.
2. **Autonomía primero.** Priorizar algoritmos, herramientas y generación procedural internas para crear modelos, personajes, escenarios, materiales, shaders, animaciones y otros recursos.
3. **No confundir biblioteca con creación.** Descargar o seleccionar un asset existente puede complementar el sistema, pero no demuestra que HyperGames sepa crear ese tipo de recurso.
4. **Dependencias externas como último recurso.** Si una capacidad no puede resolverse razonablemente de forma interna, investigar primero alternativas gratuitas, sin límites de uso relevantes y con licencias compatibles. Verificar condiciones reales. No consumir créditos ni realizar pagos sin autorización expresa.
5. **Sin capacidades ficticias.** No declarar una función implementada porque exista un archivo, un botón, un prompt o una demo aislada.
6. **Pruebas de comportamiento.** Verificar el resultado dentro del motor y, cuando corresponda, en dispositivo Android.
7. **Calidad específica del proyecto.** No imponer un personaje, género, estilo visual, conjunto de controles o plantilla universal.
8. **Diseño dirigido por especificación.** Todos los agentes comparten una especificación del juego, contratos de recursos y criterios de aceptación.
9. **Trazabilidad.** Registrar origen, configuración, licencia, versión y validación de cada recurso y artefacto.
10. **Seguridad.** Proteger claves, archivos, procesos de ejecución, rutas y operaciones de exportación.

## 3. Estado conocido del proyecto: qué existe y qué no está demostrado

Esta sección separa evidencia de implementación de evidencia de calidad. Debe actualizarse cuando cambie el código.

### 3.1 Base técnica documentada y auditada (Fase 0)

La auditoría técnica completa está registrada en [`docs/FASE0_AUDITORIA_UNIFICACION.md`](FASE0_AUDITORIA_UNIFICACION.md). Existen dos implementaciones en el repositorio:

1. **Control plane web activo en TypeScript (`server.ts`, `server/`, `src/`):**
   - Servido en el puerto `3000` (`npm run dev` / `npm run build` + `npm start`) y conectado al frontend React/Three.js (`src/api.ts`).
   - `server/llmEngine.ts`: sondea `ClassDB` de Godot (`probeGodotClassDB()`), genera un `GameDesignBible` previo, solicita el manifiesto completo de archivos Godot 4.x (vía `@google/genai` en servidor o endpoint OpenAI-compatible), ejecuta reparación estática (hasta 2 pasadas) y reparación ante fallos de Godot headless (hasta 3 pasadas).
   - `server/godotValidator.ts`: sanitiza rutas/límites, audita estáticamente `.tscn`, `.gd`, `.gdshader` y `.svg` (métricas de rig articulado, parallax/terreno 3D, atmósfera), y ejecuta `--import`, `--quit-after 60` y `-s res://tests/playtest.gd` cuando Godot está instalado.
   - `server/packager.ts`, `server/githubPublisher.ts`, `server/bundleExporter.ts`, `server/diagnostics.ts`.
2. **Backend Python de origen / exportación Android (`backend/hipergames/`):**
   - API FastAPI (`/api/v1/*`) con `godot_agent.py`, `godot_probe.py`, `providers.py`, `jobs.py`, `verify.py`, `artifacts.py`, `github.py` y la **única implementación de exportación y firma APK Android** (`exporter.py`).
   - Incluye batería de pruebas en `backend/tests/run_tests.py` (5 suites con mocks/fixtures) y `backend/tests/real_godot_check.py`.

**Importante:** La existencia de ambos pipelines no implica unificación automática ni validación completa de generación creativa autónoma.

### 3.2 Evidencia y limitaciones conocidas (verificado el 2026-12-09)

- **Batería Python (`backend/tests/run_tests.py`):** 5/5 suites pasan el `2026-12-09` (`test_godot_agent.py`, `test_verify.py`, `test_playtest.py`, `test_github.py`, `test_apk.py`), todas con respuestas LLM/GitHub/toolchain simuladas.
- **Integración real con Godot (`backend/tests/real_godot_check.py`):** Verificada el `2026-12-09` con Godot `4.4.1.stable.official.49a5bc7b6` (`.hypergames_data/bin/godot`): inspeccionó `968` clases de `ClassDB` e importó/ejecutó/testeó un proyecto fixture (`REAL_GODOT_AGENT_OK`). Demuestra integración técnica con el motor, **no creatividad de un proveedor LLM**.
- **Auditoría empírica de los 5 proyectos en `.hypergames_data/projects/` con Godot `4.4.1` (`2026-12-09`):**
  - `hg_mxewlxrb_7ea8ab` (*Obstacle Dash 2D*, marcado previamente `ok` bajo 4.7.2): **falló** al cargar `res://scenes/main.tscn:59` en Godot 4.4.1 y `tests/playtest.gd` imprimió `FAIL` pero terminó con `exit 0` (falso positivo de código de salida en ese script).
  - `hg_mxexuzv5_bfc42c` (*Jungle Ruins Explorer*): pasó los 5 checks de `playtest.gd` (con warning `ObjectDB instances leaked at exit`).
  - `hg_mxg6f9rr_bf21bf` (*Aether Explorer: Basalt Islands 3D*, marcado `skipped` al generarse): pasó `--quit-after 30` y `playtest.gd` (`--- PLAYTEST PASSED ---`).
  - `hg_mxg6tdmm_78369e` (*Synthwave Overdrive Speeder 3D*, marcado `skipped` al generarse): `playtest.gd` salió con `0` pero emitió 5 errores `Condition "!is_inside_tree()" is true`.
  - `hg_mxg7j8qq_d2b361` (*Alpine Citadel Explorer 3D*): pasó `playtest.gd` con 0 errores y 2 warnings (`Godot 3.x SpatialMaterial remapped parameter not found: transparent`).
- **Criterio de aceptación creativa:** Sigue pendiente demostrar con un LLM real al menos dos prompts sustancialmente distintos que produzcan juegos distintos y superen pruebas completas de sus mecánicas en Godot real.
- **Exportación APK real y dispositivo:** `java`, `gradle` y Android SDK no están presentes en este entorno; `exporter.py` solo está verificado con mocks (`test_apk.py`) y sigue pendiente en hardware Android real.
- **Inspección previa de Solstice Ruin 3D:** La inspección estática previa del ZIP mostró personaje procedural en Godot (GLB sin skins/animaciones y no referenciado por escenas), sin APK/AAB/EXE y con `tests/hypergames_qa.gd` idéntico a `tests/playtest.gd` sin probar el ciclo completo de victoria.

### 3.3 Discrepancia documental resuelta

- En el historial git, el commit `26d8b81` creó un `README.md` de plantilla AI Studio y el commit `f6ffdae` lo eliminó por completo, dejando la raíz sin `README.md`.
- Se creó un `README.md` raíz limpio el `2026-12-09` alineado con el estado real del repositorio (control plane TypeScript + backend Python/APK + enlace a este documento y a `docs/FASE0_AUDITORIA_UNIFICACION.md`).
- Se mantiene la advertencia sobre `backend/docs/EVIDENCIA_*.md` y `ARQUITECTURA_FASE2.md`: documentan la etapa histórica de `DesignDoc v3`/`builder.py`/`archetypes/` ya retirada del código activo.

### 3.4 Etiquetas de estado obligatorias

Cada capacidad de este documento debe etiquetarse en el futuro como una de estas:
- **No implementada:** no existe implementación funcional conocida.
- **Prototipo:** existe una primera implementación, pero no cumple el criterio completo.
- **Implementada, no verificada:** hay código, pero falta evidencia reproducible.
- **Verificada:** pasó pruebas relevantes y reproducibles.
- **Limitada:** funciona bajo restricciones explícitas.
- **Bloqueada:** depende de una decisión, herramienta o limitación identificada.

No elevar el estado por la mera existencia de archivos.

## 4. Arquitectura objetivo: departamentos y sistemas de producción

Los nombres siguientes describen responsabilidades objetivo, no necesariamente agentes separados como procesos LLM. Pueden implementarse como módulos, servicios, herramientas o agentes coordinados. Evitar multiplicar agentes sin necesidad: cada responsabilidad debe tener contratos, entradas, salidas y pruebas.

### A. Director de producción y orquestador

Responsable de:
- interpretar el Prompt y resolver ambigüedades relevantes;
- identificar género, perspectiva, plataforma, estilo, alcance y público;
- convertir el pedido en un Game Design Document y una especificación técnica estructurada;
- dividir el proyecto en tareas y dependencias;
- asignar trabajo a especialistas;
- mantener un estado global del proyecto;
- controlar presupuesto de tiempo, memoria, llamadas y recursos;
- integrar entregas y bloquear integraciones incompatibles;
- comunicar avances y limitaciones con honestidad.

Debe mantener una única fuente de verdad para requisitos, decisiones y criterios de aceptación.

### B. Diseño de juego y sistemas de gameplay

Debe producir:
- bucle principal de juego;
- objetivos, reglas, progresión y condiciones de victoria/derrota;
- mecánicas, habilidades, combate, exploración, economía e inventario cuando proceda;
- niveles de dificultad, balance y ritmo;
- diseño de niveles y encuentros;
- comportamiento de NPC y enemigos;
- tutorial y onboarding;
- accesibilidad y opciones de dificultad cuando corresponda.

No imponer mecánicas que el Prompt no solicita.

### C. Producción de personajes y criaturas

Capacidad objetivo para crear personajes propios:
- concepto visual y hojas de referencia;
- proporciones y anatomía coherentes con el estilo;
- rostro, cabello, ropa, calzado, accesorios y equipamiento;
- malla, topología y nivel de detalle apropiados;
- UVs, materiales y texturas;
- esqueleto, skinning y pesos de deformación;
- rigging corporal y facial cuando sea necesario;
- variantes y personalización;
- validación de deformaciones y rendimiento.

No considerar terminado un personaje solo por generar una silueta o primitivas geométricas.

### D. Producción de animación

Debe cubrir:
- locomoción y cambios de dirección;
- salto, caída, aterrizaje y equilibrio;
- combate, herramientas, objetos e interacciones;
- animaciones contextuales y cinemáticas;
- expresiones faciales cuando proceda;
- retargeting entre esqueletos compatibles;
- blending, state machines, root motion cuando sea adecuado;
- sincronización con eventos de gameplay;
- validación de pies, articulaciones, deformaciones y transiciones.

La solución puede combinar animación procedural, sistemas de rigs, herramientas de código abierto y recursos generados internamente.

### E. Producción de mundos, niveles y escenarios

Debe construir:
- terrenos, biomas y topografía;
- arquitectura exterior e interior;
- estructuras, caminos, vegetación y distribución de objetos;
- composición, escala, navegación y landmarks;
- iluminación ambiental y condiciones climáticas;
- interiores modulares y generación de niveles;
- streaming, sectores y niveles de detalle cuando sean necesarios;
- navegación y rutas de NPC;
- colisiones y límites del mundo.

Debe producir mundos coherentes y navegables, no solo escenas visualmente llenas.

### F. Sistema de objetos, props y equipamiento

Crear armas, herramientas, vehículos, muebles, mecanismos, coleccionables, puertas, dispositivos y objetos interactivos. Incluir variantes, puntos de anclaje, materiales, colisiones, estados, animaciones e integración con inventario o gameplay.

### G. Sistema de materiales, texturas y shaders

Construir una **biblioteca inteligente interna de shaders** y un flujo de creación:
- catálogo por categorías, etiquetas, parámetros y compatibilidad;
- shaders de agua, terreno, piedra, madera, metal, piel, vegetación, cielo, atmósfera, partículas y efectos;
- materiales PBR cuando sean adecuados;
- texturas, normal maps, roughness, metallic, AO y mapas auxiliares;
- generación procedural de materiales y texturas;
- composición de shaders compatibles;
- generación y modificación de shaders a partir de especificaciones;
- presets por estilo visual y plataforma;
- vista previa, pruebas A/B y captura de resultados;
- validación de errores, artefactos visuales, coste de GPU y compatibilidad;
- versionado, documentación y reutilización entre proyectos.

La biblioteca es una herramienta interna de producción, no una dependencia de una tienda externa. Los shaders creados y verificados pueden convertirse en activos reutilizables de HyperGames.

Los shaders no sustituyen geometría, iluminación, texturas ni dirección artística. El realismo o estilo final depende de la combinación de todos esos factores.

### H. Sistema de iluminación, cámara y renderizado

Responsable de:
- iluminación estática y dinámica;
- sombras, reflejos, iluminación indirecta y exposición;
- niebla, atmósfera, cielo y clima;
- cámaras por género y lenguaje cinematográfico;
- postprocesado y efectos;
- selección de renderer y ajustes según plataforma;
- escalabilidad de calidad y presupuesto gráfico.

Debe equilibrar calidad y rendimiento en Android.

### I. Sistema de física, colisiones e interacción

Debe gestionar:
- cuerpos estáticos, cinemáticos y rígidos;
- colisiones, capas y máscaras;
- gravedad, saltos y movimiento;
- articulaciones, restricciones y ragdolls si se requieren;
- vehículos y superficies;
- destrucción y objetos dinámicos cuando corresponda;
- interacción entre personaje, mundo y objetos;
- detección de impactos y respuesta física;
- pruebas de estabilidad, tunneling, jitter y comportamiento extremo.

Utilizar las capacidades del motor en vez de recrear innecesariamente un motor físico propio.

### J. Agente de controles y accesibilidad

Diseñar controles adecuados para cada juego y plataforma a partir de sus mecánicas:
- teclado/ratón, mando y pantalla táctil;
- joystick, cámara, botones contextuales, gestos y zonas de interacción;
- esquemas específicos para aventura, plataformas, carreras, estrategia, disparos y otros géneros;
- sensibilidad, dead zones, reasignación y tamaños;
- ergonomía de pulgares en Android;
- controles adaptativos y contextuales;
- soporte de pausa, navegación de menús y accesibilidad;
- pruebas automatizadas de entradas y pruebas de usabilidad.

No mostrar controles para acciones inexistentes. No reutilizar un layout universal sin analizar el juego.

### K. Sistema de interfaz, HUD y menús adaptativos

Crear solo las interfaces que el juego necesite:
- menú principal y selección de partida;
- HUD contextual;
- pausa, ajustes, audio y gráficos;
- inventario, mapa, misiones, habilidades y equipamiento;
- diálogo, tutorial y notificaciones;
- victoria, derrota, créditos y reinicio;
- navegación por táctil, mando y teclado;
- escalado, legibilidad, safe areas y localización.

Todos los botones y elementos interactivos deben estar conectados a funciones reales. El estilo de UI debe respetar la dirección artística del juego.

### L. Audio y diseño sonoro

Capacidad objetivo para:
- música y ambientes;
- pasos, impactos, interfaz y acciones;
- audio espacial y mezcla;
- variaciones contextuales;
- sincronización con animaciones y eventos;
- voz y diálogos cuando proceda;
- control de volumen, buses y rendimiento.

Registrar procedencia y licencias de recursos de audio.

### M. NPC, enemigos y comportamiento inteligente

Debe crear comportamientos apropiados al juego:
- máquinas de estados y árboles de comportamiento;
- navegación, percepción y toma de decisiones;
- aliados, enemigos, comerciantes y criaturas;
- rutinas, reacciones, combate y cooperación;
- escalado de dificultad y límites de rendimiento.

No añadir enemigos o IA de NPC a juegos que no los necesiten.

### N. Narrativa, misiones y contenido

Crear diálogos, misiones, eventos, objetivos, tutoriales, lore y progresión cuando el proyecto lo requiera. Mantener consistencia narrativa y evitar contradicciones con el estado del juego.

### O. Integración, compilación y gestión de proyecto

Debe:
- mantener contratos entre escenas, scripts, recursos y sistemas;
- resolver referencias, dependencias y conflictos;
- importar y validar recursos;
- controlar estructura, nombres y convenciones;
- gestionar versiones y checkpoints;
- ejecutar compilación/importación;
- producir artefactos reproducibles;
- conservar logs y diagnósticos por generación.

### P. QA funcional, visual y de jugabilidad

No limitarse a comprobar que el motor arranca. Debe verificar:
- requisitos del Prompt;
- flujo principal de juego de principio a fin;
- objetivos, progreso y victoria/derrota;
- controles en todos los dispositivos previstos;
- animaciones, colisiones e interacciones;
- navegación y comportamiento de NPC;
- UI y accesibilidad;
- rendimiento, memoria, carga y estabilidad;
- errores visuales, clipping, materiales ausentes y cámara;
- guardado/carga cuando exista;
- exportación y ejecución en Android.

Crear pruebas específicas por proyecto y pruebas de regresión para sistemas reutilizables. Una prueba debe fallar cuando una mecánica requerida no funciona.

### Q. Agente de diagnóstico y reparación

Debe priorizar fallos por severidad, reproducirlos, encontrar causa raíz, aplicar cambios acotados y volver a ejecutar pruebas. Mantener historial de cambios y evitar reparaciones que oculten errores o alteren silenciosamente el diseño solicitado.

### R. Optimización, plataforma y entrega

Preparar perfiles de calidad y rendimiento, LOD, culling, batching, compresión, texturas, memoria, carga, shaders y configuración de Android. Verificar exportación real y compatibilidad con dispositivos. APK generado no equivale a APK instalado y probado.

### S. Guardado, persistencia y servicios de juego

Cuando el género lo requiera, incluir:
- partidas guardadas y checkpoints;
- inventario y progreso persistente;
- configuración del jugador;
- sistemas de datos y migraciones;
- modo offline y recuperación ante interrupciones;
- multijugador solo cuando esté solicitado, con arquitectura de red, sincronización, autoridad y pruebas específicas.

### T. Herramientas internas y automatización

Los agentes deben disponer de herramientas reales para crear, inspeccionar, ejecutar, capturar, comparar y modificar proyectos. Evaluar Godot, Blender y herramientas de código abierto automatizables como instrumentos internos. El usuario no necesita manipular manualmente esas herramientas.

## 5. Ciclo de producción obligatorio

1. Interpretar Prompt y registrar requisitos.
2. Crear especificación de juego y criterios de aceptación.
3. Planificar tareas, dependencias y riesgos.
4. Definir dirección artística y diseño de gameplay.
5. Producir recursos y sistemas especializados.
6. Integrar continuamente en el proyecto.
7. Importar y ejecutar en el motor.
8. Probar mecánicas y recorrido completo.
9. Inspeccionar visualmente el resultado.
10. Diagnosticar y reparar.
11. Optimizar para la plataforma.
12. Exportar y verificar el artefacto.
13. Entregar informe con evidencia, limitaciones y estado.

Los ciclos de integración deben ser pequeños. No esperar al final para descubrir que modelos, rigs, controles, shaders o escenas son incompatibles.

## 6. Contratos de recursos y trazabilidad

Cada recurso debería registrar, según corresponda:
- identificador y tipo;
- proyecto y sistema que lo solicitó;
- método de creación: procedural, manual, generado por modelo o importado;
- archivos fuente y derivados;
- formato, dimensiones, polígonos, materiales y dependencias;
- rig, skeleton y animaciones relacionadas;
- licencia, autor y procedencia si es externo;
- compatibilidad con motor y renderer;
- coste de memoria/GPU estimado;
- estado de importación y validación;
- pruebas asociadas y versión.

Los recursos deben ser reutilizables sin crear dependencias ocultas entre proyectos.

## 7. Estrategia de autonomía

La prioridad es que HyperGames cree sus propios recursos y sistemas. No integrar automáticamente APIs comerciales de Text-to-3D, Image-to-3D ni servicios que consuman créditos.

Orden de decisión:
1. Resolver con herramientas y algoritmos internos.
2. Mejorar el método procedural o el pipeline existente.
3. Investigar herramientas de código abierto que puedan ejecutarse localmente y automatizarse.
4. Solo si sigue existiendo una limitación real, evaluar fuentes externas gratuitas, sin límites relevantes y con licencias adecuadas.
5. Cualquier gasto, crédito de pago o dependencia comercial requiere autorización explícita.

El uso de Godot, Blender u otras herramientas abiertas como infraestructura interna no contradice la autonomía del producto. La autonomía significa que HyperGames dirige y ejecuta su producción sin depender de un proveedor de generación externo para cada recurso.

## 8. Criterios de calidad

Cada sistema debe tener criterios verificables. Ejemplos:

- Personaje: topología y deformación aceptables, materiales visibles, rig válido, animaciones reproducibles.
- Escenario: escala coherente, navegación, colisiones, composición y rendimiento.
- Shader: compila, funciona en el renderer objetivo, tiene parámetros documentados y no supera el presupuesto acordado.
- Controles: todas las acciones requeridas tienen entrada y respuesta; no hay controles muertos.
- Menús: navegación completa y acciones reales.
- Gameplay: el objetivo principal puede completarse mediante entradas reales.
- Android: ejecución, controles, memoria y rendimiento comprobados en el perfil objetivo.

La calidad visual debe evaluarse con capturas reproducibles del mismo proyecto y configuración, no con imágenes promocionales desconectadas del juego ejecutable.

## 9. Fases recomendadas

### Fase 0 — Auditoría y unificación de la verdad técnica *(Cerrada: 2026-12-09)*
- [x] Auditar rutas Python y TypeScript (`docs/FASE0_AUDITORIA_UNIFICACION.md`).
- [x] Identificar pipeline activo (`server.ts` + `server/` + `src/`) y duplicaciones con `backend/hipergames/`.
- [x] Inventariar herramientas, pruebas y capacidades reales en `Sección 12`.
- [x] Corregir documentación contradictoria (`README.md` raíz y `Sección 3`).
- [x] Unificar versión objetivo Godot dinámica (`server/llmEngine.ts` y `backend/hipergames/godot_agent.py`) y exigir fallo estricto ante `FAIL`/`ERROR:`/`Parse Error:` en `playtest.gd` (`server/godotValidator.ts`, `backend/hipergames/verify.py`, probado con `server/tests/godotValidator.test.ts`).
- [x] Puentear `backend/hipergames/exporter.py` hacia `server.ts` para exportación Android unificada (`backend/hipergames/apk_cli.py`, `server/apkBridge.ts`, `GET /api/apk/doctor`, `POST/GET /api/jobs/:jobId/apk`, verificado con `server/tests/phase0_phase1.test.ts`).

### Fase 1 — Núcleo de producción verificable *(Núcleo de contratos y trazabilidad implementado: 2026-12-09)*
- [x] Orquestación por especificación (`acceptanceCriteria` en `GameDesignBible` / `ProjectBrief` exigidos en `SYSTEM_PROMPT` y `tests/playtest.gd`).
- [x] Contratos de recursos y escenas (`buildAssetRegistry` en `server/godotValidator.ts` escrito en `hypergames_manifest.json` y verificado con `server/tests/phase0_phase1.test.ts`).
- [x] Auditoría de cobertura de criterios (`auditAcceptanceCoverage` rechaza archivos objetivo ausentes y advierte si `playtest.gd` no cubre el criterio).
- [x] Diagnóstico y reparación reproducibles (`repairHistory: RepairPassRecord[]` con estado `resolved`, defectos y etapa `static`/`godot` en `JobRecord` y `AuditPanel.tsx`).
- [ ] Prueba E2E en vivo contra proveedor LLM verificando `repairHistory` y dos juegos de géneros distintos (criterio de aceptación creativa, Sección 10).

### Fase 2 — Producción visual autónoma
- [x] Pipeline procedural de geometría, materiales y texturas (`server/proceduralToolkit.ts`: `HGProceduralPBR` genera mapas síncronos `ImageTexture` albedo/normal Sobel/roughness; `HGBiomeWorldBuilder` con `FastNoiseLite` + `SurfaceTool`).
- [x] Personajes, rigs y animación (`HGRigBuilder` con `VisualRig`, rostro con ojos/pupilas/nariz, extremidades, `HandSocket` y `AnimationPlayer` con clips `idle`/`walk`/`run`/`jump`/`action`; rig fallback y zancada en `Godot3DPreview.tsx`).
- [x] Escenarios orgánicos y props (`HGBiomeWorldBuilder.build_terrain` con trimesh, `create_varied_tree` multi-especie con tronco/ramas/copa orgánica y colisión, `scatter_grass_multimesh` en `MultiMeshInstance3D`; `HGPropKit` para rocas desplazadas y herramientas compuestas).
- [x] Biblioteca inteligente y generador de shaders (`server/shaderLibrary.ts`: catálogo de 8 shaders Godot 4.4+, presets A/B, personalización de uniforms y validación real en `ShaderMaterial` Godot headless + rutas `/api/shaders*`).
- [x] Vista previa y evaluación visual (`server/visualEvaluator.ts` + `/api/jobs/:jobId/visual-eval` + `AuditPanel.tsx` + `Godot3DPreview.tsx` con texturas PBR Canvas, pasto instanciado, preset de luz Día/Atardecer/Crepúsculo y captura PNG multi-ángulo; en contenedor Linux sin GPU se combina telemetría viva de escena/raycasts en Godot headless con análisis PNG real desde WebGL).

### Fase 3 — Sistemas de juego completos
- Física e interacción.
- NPC y gameplay.
- Agente de controles adaptativos.
- UI, HUD y menús adaptativos.
- Audio, narrativa y persistencia según el género.

### Fase 4 — Calidad, optimización y Android
- Perfiles de calidad.
- Pruebas en dispositivos.
- Rendimiento y memoria.
- Exportación e instalación verificadas.

### Fase 5 — Prueba de generalidad
Generar varios juegos sustancialmente diferentes a partir de prompts distintos. No aceptar variaciones cosméticas de la misma plantilla. Cada juego debe demostrar mecánicas, recursos, estructura, interfaz y pruebas apropiadas a su género.

## 10. Primeras pruebas de aceptación

1. Generar un juego de aventura 3D con personaje, mundo, animación, controles táctiles, HUD y objetivo completables.
2. Generar un juego de otro género que requiera controles y UI diferentes.
3. Comparar proyectos para demostrar que no son la misma plantilla con cambios de nombre o color.
4. Verificar que los recursos se crean o procesan mediante el pipeline autónomo y que su procedencia está registrada.
5. Ejecutar ambos juegos en Godot y verificar el ciclo de juego solicitado.
6. Medir rendimiento y verificar exportación Android cuando la infraestructura esté disponible.

## 11. Instrucciones a cualquier agente que lea este documento

- Este documento define la visión y los requisitos objetivo; no es prueba de que estén implementados.
- Antes de programar, inspecciona el estado real del repositorio y actualiza tu mapa de capacidades con rutas de archivos y pruebas.
- No marques una capacidad como verificada sin evidencia reproducible.
- No reemplaces sistemas funcionales por mocks o plantillas.
- No construyas todos los departamentos de una vez. Prioriza dependencias y entrega incrementos completos.
- No añadas servicios externos ni consumas créditos sin autorización.
- No conviertas Solstice Ruin 3D en plantilla universal. Es una muestra de evaluación, no el molde de todos los juegos.
- Mantén Android como prioridad actual, sin cerrar la arquitectura a otras plataformas.
- Informa claramente qué está implementado, qué está probado, qué falta y cuál es el siguiente incremento técnico.

## 12. Registro vivo de capacidades

Última actualización verificada: **2026-12-09** (entorno: Node `v22.23.5`, Python `3.11.2`, Godot `4.4.1.stable.official.49a5bc7b6` en `.hypergames_data/bin/godot`).

| Capacidad | Estado | Rutas y módulos responsables | Pruebas que la respaldan | Evidencia y fecha | Limitaciones conocidas | Siguiente paso |
| --- | --- | --- | --- | --- | --- | --- |
| **Control plane Web + API de jobs** | **Verificada** | `server.ts`, `server/store.ts`, `server/diagnostics.ts`, `src/App.tsx`, `src/api.ts` | `npm run lint`, `npm run build`, `GET /api/health`, `GET /api/diagnostics` | `2026-12-09`: compila limpio (`tsc --noEmit` + Vite + esbuild) y responde 200 OK en puerto 3000 con Godot y Gemini detectados. | Sin suite automatizada HTTP para `server.ts`; jobs persistidos localmente en `.hypergames_data/`. | Añadir tests de integración HTTP para `server.ts`. |
| **Previsualización Web 2D/SVG y 3D** | **Verificada (compilación y análisis PNG); render interactivo Three.js** | `src/components/Godot3DPreview.tsx`, `src/utils/tscn3dParser.ts`, `src/components/SceneInspector.tsx`, `src/components/FileExplorer.tsx` | `npm run build`, `tsc --noEmit`, `server/tests/phase2.test.ts` (decodificación y métricas PNG) | `2026-12-09`: `Godot3DPreview.tsx` renderiza terrenos heightfield, pasto `InstancedMesh`, árboles multi-rama, agua translúcida, rig articulado, texturas Canvas PBR, selector de iluminación A/B y botón "Capturar y Evaluar". | Contenedor sin Chromium/Playwright para captura automatizada del navegador en CI; la captura WebGL se ejecuta desde el cliente UI hacia `/api/jobs/:jobId/visual-eval`. | Mantener captura PNG cliente->servidor hasta contar con headless Chromium en CI. |
| **A. Orquestador y especificación (`GameDesignBible`)** | **Implementada, verificación parcial** | `server/llmEngine.ts` (`DESIGN_BIBLE_PROMPT`, `acceptanceCriteria`, `runAuthoringPipeline`, `phase2_visual_toolkit`), `server/godotValidator.ts` (`auditAcceptanceCoverage`), `backend/hipergames/godot_agent.py` | `server/tests/phase0_phase1.test.ts`, `backend/tests/test_godot_agent.py` | `2026-12-09`: `GameDesignBible` incluye `acceptanceCriteria` y `runAuthoringPipeline` inyecta shaders/módulos Phase 2 seleccionados por prompt + auto-adjunta toolkit referenciado. | Sin prueba E2E en vivo de 2 géneros distintos con proveedor LLM real para demostrar el ciclo completo (Sección 10). | Ejecutar prueba E2E de 2 géneros distintos cuando haya credenciales LLM activas. |
| **B. Diseño de juego y sistemas de gameplay** | **Prototipo** | `server/llmEngine.ts` (`SYSTEM_PROMPT`, `AUTHORING_RESPONSE_SCHEMA`), `backend/hipergames/godot_agent.py` | `hg_mxexuzv5_bfc42c`, `hg_mxg6f9rr_bf21bf`, `hg_mxg7j8qq_d2b361` | `2026-12-09`: 3 de 5 proyectos almacenados superan `playtest.gd` en Godot 4.4.1. | Sin bucle formal de balance/onboarding/progresión; `hg_mxewlxrb_7ea8ab` falla al cargar en 4.4.1. | Exigir diseño dirigido por especificación y pruebas por mecánica (Fase 3). |
| **C. Producción de personajes y criaturas** | **Verificada (toolkit procedural + rig jerárquico)** | `server/proceduralToolkit.ts` (`HGRigBuilder`), `server/godotValidator.ts` (`character-rig-anatomy`, `character-rig-3d`), `src/components/Godot3DPreview.tsx` | `server/tests/phase2.test.ts` (proyecto 3D en Godot 4.4.1), `server/tests/godotValidator.test.ts` | `2026-12-09`: `HGRigBuilder.build_humanoid_rig` genera rig articulado con torso, cinturón, cabeza detallada (ojos/pupilas/nariz), brazos, piernas, botas y `HandSocket` verificado en Godot 4.4.1. | Basado en primitivas jerárquicas y `SurfaceTool`; sin pipeline glTF externo/Blender ni deformación skinning por pesos óseos. | Añadir criaturas cuadrúpedas/no-humanoides y variantes estilísticas en futuras iteraciones. |
| **D. Producción de animación** | **Verificada (clips procedurales en `AnimationPlayer`)** | `server/proceduralToolkit.ts` (`HGRigBuilder`), `server/godotValidator.ts` (`animationClipCount`), `server/visualEvaluator.ts` | `server/tests/phase2.test.ts` (`idle`/`walk`/`run`/`jump`/`action` activos en Godot 4.4.1 y preview Three.js) | `2026-12-09`: `HGRigBuilder` construye `AnimationLibrary` procedural con 5 clips validados en tiempo real por `playtest.gd` y `visualEvaluator.ts`. | Sin blend trees ni retargeting entre esqueletos glTF externos. | Ampliar estados de combate e interacción en Fase 3. |
| **E. Mundos, niveles y escenarios** | **Verificada (bioma orgánico procedural 3D)** | `server/proceduralToolkit.ts` (`HGBiomeWorldBuilder`), `server/visualEvaluator.ts` (raycast al terreno), `src/utils/tscn3dParser.ts` | `server/tests/phase2.test.ts` (valle con río, 8 árboles variados, 360 matas de pasto `MultiMeshInstance3D` en Godot 4.4.1) | `2026-12-09`: `HGBiomeWorldBuilder` esculpe terreno con `FastNoiseLite`+`SurfaceTool`+trimesh, talla cauce de río, genera árboles multi-rama distintos por semilla y dispersa `MultiMeshInstance3D` anclado al suelo (`floatingEntityCount == 0`). | Sin streaming de chunks ni LOD jerárquico para mapas enormes (corresponde a Fase 4). | Integrar optimización LOD y perfiles móviles en Fase 4. |
| **F. Objetos, props y equipamiento** | **Verificada (kit modular compuesto)** | `server/proceduralToolkit.ts` (`HGPropKit`: `create_boulder`, `create_wooden_axe`), `server/godotValidator.ts` (`buildAssetRegistry`) | `server/tests/phase2.test.ts`, `server/tests/phase0_phase1.test.ts` | `2026-12-09`: `HGPropKit` produce rocas desplazadas por ruido 3D con colisión convexa y herramientas compuestas acopladas al `HandSocket`. | Catálogo inicial centrado en props naturales y equipo básico. | Ampliar catálogo por género (arquitectura, mobiliario, armas, íconos) en Fase 3. |
| **G. Materiales, texturas y shaders** | **Verificada (catálogo inteligente + PBR procedural)** | `server/shaderLibrary.ts` (8 shaders, presets A/B, `/api/shaders*`), `server/proceduralToolkit.ts` (`HGProceduralPBR`), `server/godotValidator.ts` | `server/tests/phase2.test.ts` (8/8 compilados y cargados en `ShaderMaterial` Godot 4.4.1; `pbrTextureCount >= 3`) | `2026-12-09`: `HGProceduralPBR` sintetiza síncronamente mapas `ImageTexture` albedo, normal Sobel y roughness (`grass`, `bark`, `stone`, `wood`); `validateShadersInGodot` verifica uniforms reales en Godot 4.4.1 y rechaza regresiones Godot 3. | Renderizado headless Dummy no inspecciona píxeles GPU de shaders directamente (solo compilación, uniforms y estado de material). | Validar render visual de shaders nuevos vía captura WebGL o dispositivo Android. |
| **H. Iluminación, cámara y renderizado** | **Verificada (telemetría escena + análisis PNG + presets)** | `server/visualEvaluator.ts`, `server/godotValidator.ts` (`no-magenta-wash`, `world-environment-3d`), `src/components/Godot3DPreview.tsx` | `server/tests/phase2.test.ts` (detector negativo de lavado magenta y análisis de PNG RGBA real) | `2026-12-09`: bloquea lavados magenta/rosa en cielo o niebla tanto en auditoría estática como en telemetría viva y análisis PNG; preview ofrece iluminación Día/Atardecer/Crepúsculo. | `SubViewport.get_texture().get_image()` devuelve `null` en Godot Linux headless sin Vulkan/OpenGL; captura PNG se obtiene desde WebGL en navegador. | Añadir perfiles gráficos Low/Medium/High en Fase 4. |
| **I. Física, colisiones e interacción** | **Prototipo** | `server/godotValidator.ts` (`physics-collider-3d`), `server/visualEvaluator.ts` (raycast suelo) | `server/tests/phase2.test.ts`, `hg_mxexuzv5_bfc42c`, `hg_mxg6f9rr_bf21bf` | `2026-12-09`: `visualEvaluator.ts` mide brecha personaje-suelo y detecta entidades flotantes; auditoría exige colliders. | Sin pruebas sistemáticas de tunneling, jitter o capas/máscaras físicas. | Exigir cero errores de árbol/colisión e interacción en Fase 3. |
| **J. Controles adaptativos y accesibilidad** | **Prototipo** | `server/llmEngine.ts` (reglas de botones táctiles + teclado), `backend/hipergames/godot_agent.py` | Proyectos en `.hypergames_data/projects/` | `2026-12-09`: prompts y proyectos incluyen `TouchScreenButton` / controles HUD + teclado. | Sin agente que diseñe layouts ergonómicos por género ni verifique ausencia de controles muertos en todos los casos. | Verificar mapeo entrada->acción en `playtest.gd` obligatorio (Fase 3). |
| **K. Interfaz, HUD y menús adaptativos** | **Prototipo** | `server/llmEngine.ts`, escenas `hud.tscn` generadas | `hg_mxexuzv5_bfc42c`, `hg_mxg7j8qq_d2b361`, `server/tests/phase2.test.ts` | `2026-12-09`: HUD con `CanvasLayer`, contadores y botones táctiles en muestras. | Sin verificación automatizada de safe areas Android ni navegación completa de menús/ajustes. | Añadir pruebas de botones e invariantes de UI (Fase 3). |
| **L. Audio y diseño sonoro** | **No implementada** | — | — | `2026-12-09`: el sintetizador `audio_gen.py` de etapas previas fue retirado con `builder.py` y el pipeline actual no genera WAV/OGG ni buses de audio. | Sin generación procedural ni gestión de licencias de audio en el pipeline activo. | Diseñar generador procedural de SFX/audio interno en Fase 3. |
| **M. NPC, enemigos y comportamiento** | **Prototipo** | `server/llmEngine.ts` (`drone.gd`, `golem.gd` en proyectos generados) | `hg_mxexuzv5_bfc42c`, `hg_mxg6f9rr_bf21bf`, `hg_mxg7j8qq_d2b361` | `2026-12-09`: entidades generadas por LLM (`golem`, `drone`) presentes en proyectos probados. | Sin biblioteca de árboles de comportamiento, `NavigationRegion` verificada ni pruebas de percepción/combate. | Validar navegación y respuesta de NPC en Fase 3. |
| **N. Narrativa, misiones y contenido** | **No implementada** | — | — | `2026-12-09`: sin sistema dedicado de diálogos, misiones ni consistencia narrativa. | Solo texto básico en HUD/README según prompt. | Planificar módulo opcional por género en Fase 3. |
| **O. Integración, empaquetado y GitHub** | **Verificada (trazabilidad local + ZIP; GitHub con mock)** | `server/packager.ts`, `server/githubPublisher.ts`, `server/godotValidator.ts` (`buildAssetRegistry`), `backend/hipergames/artifacts.py`, `backend/hipergames/github.py` | `server/tests/phase0_phase1.test.ts`, `server/tests/phase2.test.ts`, `backend/tests/test_github.py` (19 OK con mock) | `2026-12-09`: `buildAssetRegistry` inventaría recursos trazando métodos `procedural_toolkit` y `shader_library` en `hypergames_manifest.json`. | Publicación GitHub en TS (`githubPublisher.ts`) contra GitHub real pendiente de ejecución en vivo. | Probar `githubPublisher.ts` contra repo de pruebas real cuando haya token. |
| **P. QA funcional, visual y de jugabilidad** | **Verificada (contrato + motor + telemetría escena + análisis PNG)** | `server/godotValidator.ts`, `server/visualEvaluator.ts`, `src/components/AuditPanel.tsx`, `backend/hipergames/verify.py` | `server/tests/godotValidator.test.ts` (5/5 OK), `server/tests/phase0_phase1.test.ts` (3/3 OK), `server/tests/phase2.test.ts` (4/4 OK), `backend/tests/test_verify.py` (30 OK), `real_godot_check.py` | `2026-12-09`: además de auditoría estática y `playtest.gd`, `evaluateProjectVisuals` inspecciona escena viva en Godot 4.4.1 (mallas, PBR, shaders, animaciones, flotación por raycast, lavado magenta) y analiza capturas PNG WebGL. | Godot Linux headless con driver Dummy no renderiza frames PNG desde GPU; inspección de píxeles depende de capturas PNG enviadas desde navegador WebGL. | Automatizar captura multi-ángulo en navegador cuando haya headless GPU/Chromium. |
| **Q. Diagnóstico y reparación automática** | **Implementada, verificación parcial** | `server/llmEngine.ts` (`repairHistory: RepairPassRecord[]`, 2 pasadas estáticas + 3 Godot), `src/components/AuditPanel.tsx` | `test_godot_agent.py`, `tsc --noEmit` | `2026-12-09`: cada pasada de reparación registra etapa (`static`/`godot`), conteo, defectos y bandera `resolved` en el job y la UI. | Falta ejecución en vivo contra LLM que fuerce un fallo recuperable y valide `repairHistory` en producción. | Ejecutar corrida en vivo de reparación y registrar traza real. |
| **R. Optimización, exportación y Android APK** | **Puenteado (TS→Python); Bloqueada en entorno sin SDK** | `server.ts` (`/api/apk/doctor`, `/api/jobs/:jobId/apk`), `server/apkBridge.ts`, `backend/hipergames/apk_cli.py`, `backend/hipergames/exporter.py` | `server/tests/phase0_phase1.test.ts`, `backend/tests/test_apk.py` (30 OK mock) | `2026-12-09`: `server.ts` y `DiagnosticsView`/`AuditPanel` exponen estado real de `exporter.py` (`needs_setup` honesto cuando falta `jdk17`/`plantillas`/`apksigner`). | **Bloqueada en este contenedor** (`java: null`, `gradle: null`, sin Android SDK ni dispositivo). | Instalar SDK/plantillas en Termux/host Android y correr `test_apk_device.py`. |
| **S. Guardado y persistencia en juego** | **No implementada** | — | — | `2026-12-09`: sin sistema estándar de checkpoints, guardado offline ni migraciones en los juegos generados. | Depende ad-hoc de lo que escriba el LLM en GDScript. | Fase 3: patrón verificable de guardado/checkpoints. |
| **T. Herramientas internas y automatización** | **Verificada (Godot + toolkit procedural + shader library + evaluador visual)** | `server/godotValidator.ts`, `server/shaderLibrary.ts`, `server/proceduralToolkit.ts`, `server/visualEvaluator.ts`, `server/apkBridge.ts`, `backend/hipergames/godot_probe.py` | `server/tests/godotValidator.test.ts`, `server/tests/phase0_phase1.test.ts`, `server/tests/phase2.test.ts`, `backend/tests/real_godot_check.py`, `GET /api/shaders`, `GET /api/diagnostics` | `2026-12-09`: Godot `4.4.1` operativo (`968` clases), catálogo de 8 shaders validados en motor, 4 módulos procedurales 3D y evaluador de telemetría+PNG activos. | Sin Blender ni GPU/Vulkan/OpenGL en contenedor Linux para renderizado offscreen nativo de Godot. | Añadir profiler de rendimiento/memoria en Fase 4. |

**Meta final:** que HyperGames transforme un Prompt en un videojuego completo y coherente, con recursos y sistemas producidos, integrados, probados y optimizados de forma autónoma. La visión no se considera alcanzada hasta demostrarla con juegos distintos y ejecutables.
