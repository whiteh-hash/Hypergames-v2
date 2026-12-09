# Auditoría de realismo 3D y mejoras de código — hyperGames Studio

**Fecha:** 2026-12-10  
**Commit base auditado:** `main` (`be49834` — "feat(studio): initialize hyperGames Studio control plane")  
**Meta de la auditoría:** medir dónde está el proyecto respecto al objetivo *"crear juego 3D realista"*, detectar mejoras concretas en el código y proponer el roadmap priorizado.  
**Método:** lectura directa de `server.ts`, `server/llmEngine.ts`, `server/proceduralToolkit.ts`, `server/shaderLibrary.ts`, `README.md`, `docs/HYPERGAMES_AUTONOMOUS_GAME_FACTORY_SPEC.md`, `docs/FASE0_AUDITORIA_UNIFICACION.md`, `.gitignore`, `.env.example` e inventario de `.hypergames_data/`. Los estados de módulos no leídos en esta pasada (`godotValidator.ts`, `visualEvaluator.ts`, `backend/`) se citan desde la auditoría Fase 0 del 2026-12-09.

---

## 1. Dónde estamos (estado verificado)

| Área | Estado | Evidencia |
| --- | --- | --- |
| Fase 0 (auditoría y unificación) | **Cerrada** | `docs/FASE0_AUDITORIA_UNIFICACION.md`: puente APK TS→Python, `playtest.gd` estricto, README veraz. |
| Fase 1 (contratos y trazabilidad) | **Implementada** (falta E2E en vivo con LLM real) | `acceptanceCriteria`, `auditAcceptanceCoverage`, `repairHistory`, `buildAssetRegistry` en `server/llmEngine.ts` y `server/godotValidator.ts`. |
| Fase 2 (producción visual autónoma) | **Implementada según la spec** | 4 módulos GDScript (`server/proceduralToolkit.ts`), 8 shaders validados en Godot headless (`server/shaderLibrary.ts`), evaluador de telemetría + PNG (`server/visualEvaluator.ts`). |
| Pipeline de generación | **Funcional** | `runAuthoringPipeline()`: DesignBible → manifiesto → 2 pasadas de reparación estática → 3 pasadas de reparación con Godot real → validación de shaders → evaluación visual → ZIP. Resiliencia Gemini sólida (fallback de 7 modelos, timeouts idle/total, redacción de secretos). |
| Verificación en motor | **3/5 proyectos de muestra pasan `playtest.gd` en Godot 4.4.1** | Registro vivo de capacidades, sección 12 de la spec. |
| Fases 3–5 (gameplay, optimización/Android, generalidad) | **Pendientes** | Física/NPC/controles/UI = prototipo; audio, narrativa y guardado = no implementadas. |

**Conclusión de estado:** la fábrica ya produce juegos 3D que cargan, pasan playtest y tienen mundo procedural (terreno con río, árboles multi-rama, pasto MultiMesh, PBR sintético). El resultado actual es un **estilo low-poly/stylized de calidad indie**, no todavía "realista". La brecha de realismo está concentrada en 5 frentes: iluminación/post-proceso, personajes, animación, audio y densidad/detalle del mundo.

---

## 2. Brecha hacia "juego 3D realista" (por departamento de la spec)

### 2.1 Iluminación, cámara y post-proceso (H) — mayor retorno inmediato

El `SYSTEM_PROMPT` de `server/llmEngine.ts` exige `WorldEnvironment` + `ProceduralSkyMaterial` + `DirectionalLight3D` con sombras, pero **no existe un módulo reutilizable que garantice parámetros de realismo**; la calidad depende de lo que cada generación del LLM escriba. Detectado:

- No hay presets de `Environment` en el toolkit: falta **tonemap (ACES/Filmic), glow sutil, exposición, SSAO (solo Forward+), niebla volumétrica/por altura, y ajuste automático según renderer** (Forward+/Mobile/gl_compatibility).
- La biblioteca de shaders declara el tipo `sky` en `ShaderEntry.shaderType` pero **no contiene ningún shader de cielo** (el catálogo tiene 8 entradas, ninguna es `shader_type sky`).
- Sombras: no hay directivas de calidad (`directional_shadow_max_distance`, `directional_shadow_mode`, filtro suave, `blend_splits`) — en paisajes de 84×84 con rim de montañas, la sombra por defecto a ~50 m desaparece en el horizonte y rompe el realismo.
- `visualEvaluator.ts` bloquea el lavado magenta y mide flotación por raycast, pero **no mide calidad de imagen** (exposición, contraste, balance de color). El realismo no es verificable hoy con un criterio objetivo.

**Nota técnica Godot:** SSAO, SSIL, SDFGI y niebla volumétrica son exclusivos de Forward+. Para Android (prioridad de la spec, renderer Mobile) hay que aproximar: glow + tonemap + niebla exponencial + sombras suaves + lightmaps/baked AO donde aplique. El kit de entorno debe decidir por renderer.

### 2.2 Personajes y criaturas (C) — la brecha más dura

`HGRigBuilder.build_humanoid_rig` produce un rig jerárquico de **cajas y cápsulas** con ojos/pupilas/nariz: correcto como silueta legible, lejos de "realista". Sin skinning, sin pesos de deformación, sin malla orgánica continua, sin pipeline glTF. La propia spec lo registra como limitación conocida.

Camino realista viable sin dependencias externas de pago:
1. **Corto plazo:** mantener rig jerárquico pero con mallas orgánicas por partes (SurfaceTool con suavizado, silueta anatómica, solapes de ropa) + shading PBR de piel/tela + AO falsa por vértice. Gana mucho sin tocar Skeleton3D.
2. **Medio plazo:** `Skeleton3D` + `Skin` con pesos procedurales simples (por proximidad al hueso) sobre malla subdividida; habilita deformación real y ropa que sigue el cuerpo.
3. **Investigación (paso 3 de la estrategia de autonomía):** Blender headless en host (no está en el contenedor) o importación de GLB open-source con licencia compatible, trazado en `assetRegistry`.

### 2.3 Animación (D)

Los 5 clips (`idle/walk/run/jump/action`) son value-tracks lineales de rotación — sin easing orgánico, sin blending, sin root motion, sin IK, sin retargeting. Para realismo: `AnimationTree` con blend space 2D (velocidad↔zancada), transiciones con fade, curvas ease-in/out, movimiento secundario (cabeza/belt compensando), y foot-IK simple al terreno con `height_at()`. Todo factible proceduralmente dentro del toolkit actual.

### 2.4 Mundo (E) — ya sólido, faltan densidad y detalle

`HGBiomeWorldBuilder` es el módulo más maduro: heightfield con cauce de río, árboles multi-especie, pasto `MultiMeshInstance3D` anclado por raycast a `height_at()`. Mejoras detectadas para realismo:

- **LOD ausente:** árboles sin impostor/billboard ni `visibility_range`; en móvil, 20+ árboles multi-rama con canopy desplazado por vértice es caro.
- **Texturas de detalle:** el shader `biome_terrain_pbr` usa `value_noise` por hash 2D — funcional pero tiende a repetirse en distancias largas y **solo muestrea `world_pos.xz`**: en paredes verticales (rim de montaña) el ruido se estira. Falta mezcla triplanar usando la normal de mundo y/o normal map de detalle.
- `animated_river_water` hace foam por Fresnel+onda; **no usa `DEPTH_TEXTURE`**, así que la línea de costa es dura (el agua corta la tierra en ángulo recto). Un depth-fade suaviza la intersección y da el 80 % del look "agua real".
- Falta variación de bioma (más presets de paleta por clima/estación) y props grandes tipo landmark (torres, puentes — `HGPropKit` solo tiene roca y hacha).

### 2.5 Audio (L) — **no implementada**

Para un juego "realista" el sonido es la mitad de la inmersión y es el departamento vacío más barato de cerrar: Godot genera `AudioStreamWAV` en runtime desde `PackedByteArray`. Un módulo `HGAudioKit.gd` (ruido filtrado → viento, agua con burbujeo, pasos por superficie, impacto, UI) cero-dependencias y trazable. Recomendación: primer incremento de Fase 3.

### 2.6 Gameplay (B, I, J, K, M, S) — prototipos

Física sin pruebas de tunneling/jitter, NPC sin `NavigationRegion3D` verificada, HUD sin validación de safe-area Android, guardado no implementado. Es exactamente el alcance de la Fase 3 de la spec; no duplicar aquí el plan, solo subrayar que **ningún juego será percibido como "realista" si el personaje atraviesa paredes o los enemigos caminan en línea recta contra un árbol**.

---

## 3. Mejoras de código detectadas (concretas, por archivo)

### 3.1 Higiene del repositorio

1. **`server.js` (214 KB) está versionado en la raíz** y es artefacto de build (`npm run build` lo regenera con esbuild). Añadir a `.gitignore`. Ojo: `server/bundleExporter.ts` lo empaqueta para Termux — se genera en build, no necesita estar en git.
2. **`.hypergames_data/` está versionado** con 5 jobs JSON y 5 proyectos generados (~128 KB de estado runtime). Es reproducible y crece con cada job; ignorar en git y, si se quieren muestras de evaluación, moverlas a `samples/` con README que explique su origen (coherente con la regla de trazabilidad de la spec).
3. **`.env.example` está desactualizado**: es la plantilla de AI Studio (`APP_URL`, `MY_GEMINI_API_KEY`) y no menciona las variables reales que el código lee: `HIPERGAMES_GODOT_BIN`, `HIPERGAMES_GEMINI_MODEL`, `HIPERGAMES_DATA_DIR`, `HIPERGAMES_HOST`, `PORT`. Regenerarlo.
4. **`resolveGodotBinaryPath()` duplicada**: definida completa en `server/shaderLibrary.ts` y con lógica equivalente en `server/godotValidator.ts` (`probeGodotBinary`) y `server/diagnostics.ts`. Extraer a un `server/godotBin.ts` único (una sola fuente de verdad de detección del binario; hoy un cambio de convención de rutas exige tocar 3 archivos).

### 3.2 Seguridad del servidor (`server.ts`)

5. **Bind por defecto `0.0.0.0` sin autenticación**: `const host = process.env.HIPERGAMES_HOST || '0.0.0.0'` expone la API a la red local. `POST /api/jobs` consume cuota Gemini de la key del servidor y `PUT /api/github/token` acepta un PAT sin ninguna barrera. El backend Python sí exige token; el TS no. Recomendación: por defecto `127.0.0.1` (opt-in explícito a `0.0.0.0`) y, si se expone, header de token opcional `HIPERGAMES_API_TOKEN` validado en un middleware.
6. `GET /api/jobs/:jobId/files` devuelve **todos** los archivos de texto del proyecto inline; con proyectos grandes conviene paginar o limitar por tamaño total.

### 3.3 Motor LLM (`server/llmEngine.ts`)

7. **`callOpenAICompatibleJson` fija `max_tokens: 16000`**: un manifiesto 3D completo (escenas + scripts + shaders + playtest) supera con frecuencia 16k tokens. Hacerlo configurable (`HIPERGAMES_MAX_TOKENS`) y detectar `finish_reason: "length"` para continuación o reintento; hoy un manifiesto truncado produce un error de parseo genérico y desperdicia la llamada.
8. **`extractJsonObject` es frágil**: un JSON con un solo `}` faltante (corte de stream) lanza sin intento de recuperación. Un repair leve (balanceo de llaves/comillas o librería de json-repair) salvaría buena parte de los fallos de stream.
9. **Numeración de `repairHistory` mezcla etapas**: en las pasadas Godot se registra `pass: repairAttempts + 1` (continúa la numeración estática), por lo que `pass` no identifica la pasada dentro de su etapa. Usar `stage` + índice por etapa (el campo `stage` ya existe).
10. **Prompts de reparación envían `CURRENT FILES` completos** (`JSON.stringify(sanitized.files)`): con proyectos grandes se acerca al límite de contexto. Priorizar los archivos citados en los defectos + `project.godot` + escena principal; truncar el resto a listado.
11. **`runAuthoringPipeline` es monolítico (~500 líneas)** con progreso codificado a mano (`58 + repairAttempts * 8`). Extraer fases (`runDesignPhase`, `runAuthorPhase`, `runStaticRepair`, `runGodotRepair`) y hacer progreso declarativo: facilita tests y evita saltos raros de barra de progreso.
12. El pipeline termina `done` sin pedir capturas PNG al cliente; `visualEvaluation` se calcula solo con telemetría. Correcto hoy, pero registrar en el job un flag `pendingVisualCapture` para que la UI sepa que falta el análisis de imagen.

### 3.4 Toolkit GDScript (`server/proceduralToolkit.ts`)

13. **`build_humanoid_rig` añade el `AnimationPlayer` como hijo de `parent`** mientras los tracks apuntan a `VisualRig/Hips:...` relativo a `root_node` (por defecto el padre del player). Funciona si el LLM lo instancia tal cual, pero es frágil ante jerarquías distintas; documentar el requisito o anclar `anim.root_node` explícitamente al nodo raíz del personaje.
14. **Pasto con normales planas**: `build_grass_tuft_mesh` asigna normal UP a los tres vértices de cada hoja → iluminación plana tipo papel. Variar la normal por hoja (inclinación hacia fuera del mechón) da volumen sin coste.
15. Falta módulo **`HGEnvironmentKit.gd`** (ver 2.1): presets por mood (`natural_pbr`/`twilight_mood`...) que configuren tonemap, glow, SSAO condicionado a renderer, sombras direccionales con distancia ajustada al `world_size`, y niebla por altura. Es la pieza de mayor ratio impacto/esfuerzo para el realismo.
16. Falta módulo **`HGAudioKit.gd`** (ver 2.5) y **LOD/impostor para árboles** (ver 2.4).

### 3.5 Biblioteca de shaders (`server/shaderLibrary.ts`)

17. Añadir **sky shader** (`shader_type sky`) con gradiente atmosférico + sol + horizonte — el único tipo declarado sin implementar en el catálogo.
18. `biome_terrain_pbr`: añadir mezcla triplanar con `v_world_normal` para paredes verticales y domain-warp al ruido para eliminar repetición perceptible (ver 2.4).
19. `animated_river_water`: usar `DEPTH_TEXTURE` para depth-fade en la línea de costa y foam real en la intersección (verificar soporte por renderer antes de activarlo en Mobile).
20. El estimador de coste GPU (`validateShaderSyntax`) cuenta `for(` y `texture(` — razonable como heurística; documentar que no mide coste real.

### 3.6 Tests

21. No hay suite HTTP para `server.ts` (limitación ya registrada en el registro vivo). Añadir arranque efímero + `fetch` para `/api/health`, `/api/shaders`, `/api/providers` y validación de rechazo de prompts triviales.
22. `selectShadersForPrompt()` y `selectProceduralModulesForPrompt()` son funciones puras con regex de tema — candidatas perfectas a unit tests baratos (hoy un cambio de regex puede dejar un juego 3D sin terrain shader sin que nadie lo note).

---

## 4. Roadmap priorizado hacia el juego 3D realista

| Sprint | Alcance | Entregable verificable | Esfuerzo estimado |
| --- | --- | --- | --- |
| **S1 — Higiene y base** | Ítems 1–4, 5 (localhost default), 21–22 | `.gitignore` correcto, `.env.example` real, `server/godotBin.ts`, tests HTTP + de selectores en verde | 1 día |
| **S2 — Look realista garantizado** | Ítems 15, 17–19: `HGEnvironmentKit.gd` (tonemap ACES, glow, sombras con max_distance por world_size, SSAO si Forward+), sky shader, terreno triplanar+warp, agua con depth-fade; presets Low/Med/High | Todo juego 3D nuevo incluye `WorldEnvironment` con preset auditado; `visualEvaluator` añade checks: tonemap presente, `shadow_enabled`, dist. de sombra >= radio del mundo, SSAO según renderer | 2–3 días |
| **S3 — Personaje y animación de calidad** | Ítems 13–14 + rig orgánico por partes (2.2.1) + `AnimationTree` con blend space, easing y compensación secundaria (2.3) | Rig con malla orgánica suavizada y 6+ estados con blending; evaluador verifica presencia de `AnimationTree` y transiciones | 4–6 días |
| **S4 — Fase 3 (gameplay + audio)** | `HGAudioKit.gd` (2.5), navegación NPC con `NavigationRegion3D` verificada en playtest, pruebas de física (tunneling/jitter), guardado/checkpoint, HUD con safe-area | Playtest exige: NPC navega al objetivo sin atascarse, audio presente en 3+ eventos, guardado round-trip OK | 5–8 días |
| **S5 — Fase 4/5 (Android y generalidad)** | Perfiles de calidad por dispositivo, E2E en vivo con LLM real de 2 géneros (criterio de aceptación creativa pendiente desde Fase 1), LOD/streaming para mapas grandes | 2 juegos distintos de géneros distintos pasando el ciclo completo + APK probado en dispositivo real | continuo |

**Primer paso recomendado:** S2 (`HGEnvironmentKit` + sky shader + terreno/agua mejorados) — es la pieza que más acerca el render actual al realismo con esfuerzo acotado y sin tocar la cadena LLM, y deja criterios de calidad de imagen verificables para todo lo que venga después.

---

## 5. Qué NO recomiendo hacer ahora

- No reescribir el pipeline en otra arquitectura: `runAuthoringPipeline` funciona y su bucle de reparación está verificado; solo refactorizar por fases (ítem 11).
- No integrar servicios Text-to-3D/Image de pago: la spec lo prohíbe sin autorización y hay camino interno viable (S3).
- No perseguir skinning completo antes de cerrar S2: el salto visual de iluminación/post-proceso es mayor y más barato que el de deformación orgánica.
- No eliminar el backend Python: es la única ruta de exportación APK (puenteado y documentado en Fase 0).
