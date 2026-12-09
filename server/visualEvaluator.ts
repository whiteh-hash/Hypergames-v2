import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { probeGodotBinary } from './godotValidator.ts';
import type {
  FrameCaptureAnalysis,
  VisualEvaluationReport,
  VisualTelemetryMetrics,
} from './types.ts';

function decodePngToRgba(pngBuf: Buffer): {
  width: number;
  height: number;
  rgba: Uint8Array;
} {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (pngBuf.length < 33 || !pngBuf.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG signature.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  const idatChunks: Buffer[] = [];
  let palette: Uint8Array | null = null;

  while (offset + 8 <= pngBuf.length) {
    const length = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > pngBuf.length) break;
    const chunkData = pngBuf.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === 'PLTE') {
      palette = new Uint8Array(chunkData);
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || width > 4096 || height > 4096) {
    throw new Error(`Unsupported PNG dimensions: ${width}x${height}`);
  }
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, interlace=${interlace}).`);
  }

  const bpp =
    colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  if (bpp === 0) {
    throw new Error(`Unsupported PNG colorType=${colorType}.`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);

  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  for (let y = 0; y < height; y++) {
    const rowIn = y * (stride + 1);
    const filter = raw[rowIn];
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + 1 + x];
      const left = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const up = y > 0 ? recon[rowOut - stride + x] : 0;
      const upLeft = x >= bpp && y > 0 ? recon[rowOut - stride + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + left) & 0xff;
      else if (filter === 2) out = (val + up) & 0xff;
      else if (filter === 3) out = (val + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) out = (val + paeth(left, up, upLeft)) & 0xff;
      recon[rowOut + x] = out;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    if (colorType === 6) {
      rgba[o] = recon[o];
      rgba[o + 1] = recon[o + 1];
      rgba[o + 2] = recon[o + 2];
      rgba[o + 3] = recon[o + 3];
    } else if (colorType === 2) {
      const s = i * 3;
      rgba[o] = recon[s];
      rgba[o + 1] = recon[s + 1];
      rgba[o + 2] = recon[s + 2];
      rgba[o + 3] = 255;
    } else if (colorType === 4) {
      const s = i * 2;
      rgba[o] = recon[s];
      rgba[o + 1] = recon[s];
      rgba[o + 2] = recon[s];
      rgba[o + 3] = recon[s + 1];
    } else if (colorType === 0) {
      const g = recon[i];
      rgba[o] = g;
      rgba[o + 1] = g;
      rgba[o + 2] = g;
      rgba[o + 3] = 255;
    } else if (colorType === 3 && palette) {
      const idx = recon[i] * 3;
      rgba[o] = palette[idx] ?? 0;
      rgba[o + 1] = palette[idx + 1] ?? 0;
      rgba[o + 2] = palette[idx + 2] ?? 0;
      rgba[o + 3] = 255;
    }
  }

  return { width, height, rgba };
}

export function analyzeRgbaFrameBuffer(
  rgba: Uint8Array,
  width: number,
  height: number,
  angle = 'orbit',
  thumbnailDataUrl?: string
): FrameCaptureAnalysis {
  const totalPixels = Math.max(1, width * height);
  const step = totalPixels > 80_000 ? 4 : 1;

  let sumLum = 0;
  let sumLumSq = 0;
  let magentaCount = 0;
  let topLum = 0;
  let topCount = 0;
  let botLum = 0;
  let botCount = 0;
  let sampled = 0;
  const colorBuckets = new Set<number>();

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx] / 255;
      const g = rgba[idx + 1] / 255;
      const b = rgba[idx + 2] / 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLum += lum;
      sumLumSq += lum * lum;
      sampled++;

      if (y < height * 0.28) {
        topLum += lum;
        topCount++;
      } else if (y > height * 0.65) {
        botLum += lum;
        botCount++;
      }

      if (r > 0.68 && b > 0.55 && g < 0.35 && r - g > 0.28 && b - g > 0.2) {
        magentaCount++;
      }

      const bucket =
        ((rgba[idx] >> 5) << 6) | ((rgba[idx + 1] >> 5) << 3) | (rgba[idx + 2] >> 5);
      colorBuckets.add(bucket);
    }
  }

  const meanBrightness = sumLum / Math.max(1, sampled);
  const variance = Math.max(0, sumLumSq / Math.max(1, sampled) - meanBrightness * meanBrightness);
  const contrastStdDev = Math.sqrt(variance);
  const magentaRatio = magentaCount / Math.max(1, sampled);
  const skyTopBrightness = topCount > 0 ? topLum / topCount : meanBrightness;
  const groundBottomBrightness = botCount > 0 ? botLum / botCount : meanBrightness;
  const uniqueQuantizedColors = colorBuckets.size;

  const notes: string[] = [];
  let status: FrameCaptureAnalysis['status'] = 'passed';

  if (meanBrightness < 0.05) {
    status = 'failed';
    notes.push('Frame is nearly black (mean brightness < 5%); check scene lighting or camera aim.');
  } else if (meanBrightness > 0.94) {
    status = 'failed';
    notes.push('Frame is overexposed / blown out white (mean brightness > 94%).');
  }

  if (contrastStdDev < 0.03 || uniqueQuantizedColors < 6) {
    status = 'failed';
    notes.push('Flat / blank render detected (very low contrast or fewer than 6 color buckets).');
  }

  if (magentaRatio > 0.28) {
    status = 'failed';
    notes.push(`Excessive magenta/pink wash (${Math.round(magentaRatio * 100)}% of pixels).`);
  } else if (magentaRatio > 0.12 && status === 'passed') {
    status = 'warnings';
    notes.push(`Moderate magenta tint (${Math.round(magentaRatio * 100)}% of pixels).`);
  }

  if (status === 'passed' && notes.length === 0) {
    notes.push('Healthy exposure, color diversity, and contrast balance.');
  }

  return {
    angle,
    width,
    height,
    meanBrightness: Math.round(meanBrightness * 1000) / 1000,
    contrastStdDev: Math.round(contrastStdDev * 1000) / 1000,
    magentaRatio: Math.round(magentaRatio * 1000) / 1000,
    skyTopBrightness: Math.round(skyTopBrightness * 1000) / 1000,
    groundBottomBrightness: Math.round(groundBottomBrightness * 1000) / 1000,
    uniqueQuantizedColors,
    status,
    notes,
    thumbnailDataUrl,
  };
}

export function analyzePngDataUrl(dataUrlOrBase64: string, angle = 'orbit'): FrameCaptureAnalysis {
  const b64 = dataUrlOrBase64.replace(/^data:image\/png;base64,/i, '').trim();
  const buf = Buffer.from(b64, 'base64');
  const { width, height, rgba } = decodePngToRgba(buf);
  return analyzeRgbaFrameBuffer(rgba, width, height, angle, dataUrlOrBase64.startsWith('data:') ? dataUrlOrBase64 : undefined);
}

function buildHeadlessTelemetryScript(): string {
  return `extends SceneTree

var _metrics := {}

func _collect_aabb(node: Node, out_box: Array) -> void:
\tif node is VisualInstance3D and not (node is MultiMeshInstance3D):
\t\tvar mi := node as VisualInstance3D
\t\tvar ab := mi.get_aabb()
\t\tif ab.size.length() > 0.0001:
\t\t\tvar corners := [
\t\t\t\tab.position,
\t\t\t\tab.position + Vector3(ab.size.x, 0, 0),
\t\t\t\tab.position + Vector3(0, ab.size.y, 0),
\t\t\t\tab.position + Vector3(0, 0, ab.size.z),
\t\t\t\tab.position + Vector3(ab.size.x, ab.size.y, 0),
\t\t\t\tab.position + Vector3(ab.size.x, 0, ab.size.z),
\t\t\t\tab.position + Vector3(0, ab.size.y, ab.size.z),
\t\t\t\tab.position + ab.size
\t\t\t]
\t\t\tvar xf := (node as Node3D).global_transform
\t\t\tfor c in corners:
\t\t\t\tvar wc: Vector3 = xf * c
\t\t\t\tif out_box.is_empty():
\t\t\t\t\tout_box.append(AABB(wc, Vector3.ZERO))
\t\t\t\telse:
\t\t\t\t\tvar cur: AABB = out_box[0]
\t\t\t\t\tout_box[0] = cur.expand(wc)
\tfor ch in node.get_children():
\t\t_collect_aabb(ch, out_box)

func _is_magenta(c: Color) -> bool:
\treturn c.r > 0.72 and c.b > 0.58 and c.g < 0.35

func _inspect_tree(root_node: Node) -> Dictionary:
\tvar queue: Array[Node] = [root_node]
\tvar is_3d := root_node is Node3D
\tvar mesh_count := 0
\tvar multimesh_count := 0
\tvar multimesh_instances := 0
\tvar meshes_with_mat := 0
\tvar missing_mat: Array[String] = []
\tvar shader_mats := 0
\tvar pbr_textures := 0
\tvar cam_count := 0
\tvar light_count := 0
\tvar has_shadow := false
\tvar world_env_count := 0
\tvar fog_density := 0.0
\tvar magenta_wash := false
\tvar anim_players := 0
\tvar anim_clips: Array[String] = []
\tvar skel_count := 0
\tvar joint_count := 0
\tvar player_node: Node3D = null
\tvar tree_nodes: Array[Node3D] = []

\twhile not queue.is_empty():
\t\tvar n: Node = queue.pop_front()
\t\tfor ch in n.get_children():
\t\t\tqueue.append(ch)
\t\tif n is Node3D:
\t\t\tis_3d = true
\t\t\tvar lname := n.name.to_lower()
\t\t\tif player_node == null and (n is CharacterBody3D or "player" in lname):
\t\t\t\tplayer_node = n as Node3D
\t\t\tif "tree" in lname and not ("terrain" in lname) and n.get_parent() != null and (n.get_parent() == root_node or "world" in n.get_parent().name.to_lower() or "trees" in n.get_parent().name.to_lower()):
\t\t\t\ttree_nodes.append(n as Node3D)
\t\t\tif "arm" in lname or "leg" in lname or "torso" in lname or "head" in lname or "hips" in lname or "shoulder" in lname:
\t\t\t\tjoint_count += 1
\t\tif n is MeshInstance3D:
\t\t\tmesh_count += 1
\t\t\tvar mi := n as MeshInstance3D
\t\t\tvar mat: Material = mi.material_override
\t\t\tif mat == null and mi.mesh != null and mi.mesh.get_surface_count() > 0:
\t\t\t\tmat = mi.get_active_material(0)
\t\t\tif mat != null:
\t\t\t\tmeshes_with_mat += 1
\t\t\t\tif mat is ShaderMaterial:
\t\t\t\t\tshader_mats += 1
\t\t\t\telif mat is StandardMaterial3D:
\t\t\t\t\tvar sm := mat as StandardMaterial3D
\t\t\t\t\tif sm.albedo_texture != null:
\t\t\t\t\t\tpbr_textures += 1
\t\t\t\t\tif sm.normal_texture != null:
\t\t\t\t\t\tpbr_textures += 1
\t\t\t\t\tif sm.roughness_texture != null:
\t\t\t\t\t\tpbr_textures += 1
\t\t\telse:
\t\t\t\tmissing_mat.append(n.name)
\t\telif n is MultiMeshInstance3D:
\t\t\tmultimesh_count += 1
\t\t\tvar mmi := n as MultiMeshInstance3D
\t\t\tif mmi.multimesh != null:
\t\t\t\tvar vc := mmi.multimesh.visible_instance_count
\t\t\t\tmultimesh_instances += vc if vc >= 0 else mmi.multimesh.instance_count
\t\t\tvar mmat := mmi.material_override
\t\t\tif mmat is ShaderMaterial:
\t\t\t\tshader_mats += 1
\t\telif n is Camera3D or n is Camera2D:
\t\t\tcam_count += 1
\t\telif n is DirectionalLight3D:
\t\t\tlight_count += 1
\t\t\tvar dl := n as DirectionalLight3D
\t\t\tif dl.shadow_enabled:
\t\t\t\thas_shadow = true
\t\t\tif _is_magenta(dl.light_color):
\t\t\t\tmagenta_wash = true
\t\telif n is OmniLight3D or n is SpotLight3D:
\t\t\tlight_count += 1
\t\telif n is WorldEnvironment:
\t\t\tworld_env_count += 1
\t\t\tvar we := n as WorldEnvironment
\t\t\tif we.environment != null:
\t\t\t\tfog_density = we.environment.fog_density
\t\t\t\tif _is_magenta(we.environment.fog_light_color) or _is_magenta(we.environment.ambient_light_color):
\t\t\t\t\tmagenta_wash = true
\t\t\t\tif we.environment.sky != null and we.environment.sky.sky_material is ProceduralSkyMaterial:
\t\t\t\t\tvar psm := we.environment.sky.sky_material as ProceduralSkyMaterial
\t\t\t\t\tif _is_magenta(psm.sky_horizon_color) or _is_magenta(psm.sky_top_color):
\t\t\t\t\t\tmagenta_wash = true
\t\telif n is AnimationPlayer:
\t\t\tanim_players += 1
\t\t\tvar ap := n as AnimationPlayer
\t\t\tfor aname in ap.get_animation_list():
\t\t\t\tanim_clips.append(String(aname))
\t\telif n is Skeleton3D:
\t\t\tskel_count += 1

\tvar world_box_arr: Array = []
\t_collect_aabb(root_node, world_box_arr)
\tvar world_size := Vector3.ZERO
\tif not world_box_arr.is_empty():
\t\tworld_size = (world_box_arr[0] as AABB).size

\tvar player_gap := -999.0
\tvar has_player_gap := false
\tvar floating_entities: Array[String] = []
\tif is_3d and root_node is Node3D:
\t\tvar space := (root_node as Node3D).get_world_3d().direct_space_state
\t\tif player_node != null and space != null:
\t\t\tvar p_box_arr: Array = []
\t\t\t_collect_aabb(player_node, p_box_arr)
\t\t\tvar min_y := player_node.global_position.y
\t\t\tif not p_box_arr.is_empty():
\t\t\t\tmin_y = (p_box_arr[0] as AABB).position.y
\t\t\tvar from_pt := player_node.global_position + Vector3(0, 8.0, 0)
\t\t\tvar to_pt := player_node.global_position + Vector3(0, -40.0, 0)
\t\t\tvar q := PhysicsRayQueryParameters3D.create(from_pt, to_pt)
\t\t\tif player_node is CollisionObject3D:
\t\t\t\tvar p_rids: Array[RID] = [(player_node as CollisionObject3D).get_rid()]
\t\t\t\tq.exclude = p_rids
\t\t\tvar hit := space.intersect_ray(q)
\t\t\tif not hit.is_empty():
\t\t\t\tvar ground_y: float = (hit["position"] as Vector3).y
\t\t\t\tplayer_gap = min_y - ground_y
\t\t\t\thas_player_gap = true
\t\t\t\tif player_gap > 0.75 or player_gap < -0.65:
\t\t\t\t\tfloating_entities.append("%s (gap=%.2fm)" % [player_node.name, player_gap])

\t\tfor tn in tree_nodes.slice(0, 12):
\t\t\tif space == null:
\t\t\t\tbreak
\t\t\tvar q2 := PhysicsRayQueryParameters3D.create(tn.global_position + Vector3(0, 4.0, 0), tn.global_position + Vector3(0, -20.0, 0))
\t\t\tvar rids: Array[RID] = []
\t\t\tfor sub in tn.get_children():
\t\t\t\tif sub is CollisionObject3D:
\t\t\t\t\trids.append((sub as CollisionObject3D).get_rid())
\t\t\tq2.exclude = rids
\t\t\tvar hit2 := space.intersect_ray(q2)
\t\t\tif not hit2.is_empty():
\t\t\t\tvar hit_pos2: Vector3 = hit2["position"]
\t\t\t\tvar t_gap: float = tn.global_position.y - hit_pos2.y
\t\t\t\tif absf(t_gap) > 0.85:
\t\t\t\t\tfloating_entities.append("%s (gap=%.2fm)" % [tn.name, t_gap])

\treturn {
\t\t"dimension": "3D" if is_3d else "2D",
\t\t"meshNodeCount": mesh_count,
\t\t"multiMeshCount": multimesh_count,
\t\t"multiMeshInstancesTotal": multimesh_instances,
\t\t"meshesWithMaterialCount": meshes_with_mat,
\t\t"meshesMissingMaterial": missing_mat.slice(0, 12),
\t\t"shaderMaterialCount": shader_mats,
\t\t"pbrTextureCount": pbr_textures,
\t\t"cameraCount": cam_count,
\t\t"lightCount": light_count,
\t\t"hasDirectionalShadow": has_shadow,
\t\t"hasWorldEnvironment": world_env_count > 0,
\t\t"fogDensity": fog_density,
\t\t"magentaWashDetected": magenta_wash,
\t\t"animationPlayersCount": anim_players,
\t\t"animationClipNames": anim_clips.slice(0, 16),
\t\t"skeletonCount": skel_count,
\t\t"rigJointCount": joint_count,
\t\t"worldBoundsSize": [world_size.x, world_size.y, world_size.z],
\t\t"playerGroundGap": player_gap if has_player_gap else null,
\t\t"floatingEntityCount": floating_entities.size(),
\t\t"floatingEntities": floating_entities.slice(0, 10),
\t}

func _initialize() -> void:
\tvar main_scene_path := String(ProjectSettings.get_setting("application/run/main_scene", "res://scenes/main.tscn"))
\tvar packed = load(main_scene_path)
\tif packed == null or not (packed is PackedScene):
\t\tprint("HG_VISUAL_ERR: Failed to load main scene: " + main_scene_path)
\t\tquit(1)
\t\treturn
\tvar inst: Node = packed.instantiate()
\tget_root().add_child(inst)
\tfor _i in range(10):
\t\tawait physics_frame
\t\tawait process_frame
\tvar report := _inspect_tree(inst)
\tprint("HG_VISUAL_BEGIN")
\tprint(JSON.stringify(report))
\tprint("HG_VISUAL_END")
\tquit(0)
`;
}

export function runGodotVisualTelemetry(projectDir: string): VisualTelemetryMetrics | null {
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return null;
  }

  const scriptPath = path.join(os.tmpdir(), `hg_visual_eval_${process.pid}_${Date.now()}.gd`);
  fs.writeFileSync(scriptPath, buildHeadlessTelemetryScript(), 'utf-8');

  try {
    const res = spawnSync(
      probe.path,
      ['--headless', '--path', projectDir, '--script', scriptPath],
      { encoding: 'utf-8', timeout: 45_000 }
    );
    const combined = `${res.stdout || ''}\n${res.stderr || ''}`;
    const m = /HG_VISUAL_BEGIN\s*(\{[\s\S]*?\})\s*HG_VISUAL_END/.exec(combined);
    if (!m) {
      return null;
    }
    const raw = JSON.parse(m[1]) as VisualTelemetryMetrics;
    return raw;
  } catch {
    return null;
  } finally {
    fs.rmSync(scriptPath, { force: true });
  }
}

export function evaluateProjectVisuals(
  projectDir: string,
  frameCapturesInput?: Array<{ angle: string; dataUrl: string }>
): VisualEvaluationReport {
  const checkedAt = Date.now();
  const telemetry = runGodotVisualTelemetry(projectDir) || undefined;
  const frameCaptures: FrameCaptureAnalysis[] = [];

  if (Array.isArray(frameCapturesInput)) {
    for (const item of frameCapturesInput.slice(0, 6)) {
      if (!item?.dataUrl) continue;
      try {
        frameCaptures.push(analyzePngDataUrl(item.dataUrl, item.angle || 'orbit'));
      } catch (err) {
        frameCaptures.push({
          angle: item.angle || 'orbit',
          width: 0,
          height: 0,
          meanBrightness: 0,
          contrastStdDev: 0,
          magentaRatio: 0,
          uniqueQuantizedColors: 0,
          status: 'failed',
          notes: [`Could not decode frame PNG: ${(err as Error).message}`],
        });
      }
    }
  }

  if (!telemetry && frameCaptures.length === 0) {
    return {
      status: 'skipped',
      captureMode: 'static_only',
      score: 0,
      checkedAt,
      summary: 'Godot binary and browser WebGL frame captures were unavailable during this evaluation.',
      defects: [],
      warnings: ['No runtime scene telemetry or WebGL PNG captures available.'],
    };
  }

  const defects: string[] = [];
  const warnings: string[] = [];
  let score = 100;

  if (telemetry) {
    if (telemetry.dimension === '3D') {
      if (telemetry.lightCount === 0) {
        defects.push('3D scene has zero lights in live runtime tree.');
        score -= 22;
      } else if (!telemetry.hasDirectionalShadow) {
        warnings.push('DirectionalLight3D does not enable shadow_enabled = true.');
        score -= 6;
      }
      if (!telemetry.hasWorldEnvironment) {
        defects.push('3D scene lacks an active WorldEnvironment sky/ambient rig.');
        score -= 18;
      }
      if (telemetry.magentaWashDetected) {
        defects.push('Over-saturated magenta/pink sky, fog, or light wash detected in scene.');
        score -= 22;
      }
      if (telemetry.fogDensity > 0.015) {
        warnings.push(`Fog density (${telemetry.fogDensity.toFixed(4)}) may overly obscure horizon readability.`);
        score -= 8;
      }
      if (telemetry.meshNodeCount > 0 && telemetry.meshesWithMaterialCount === 0 && telemetry.shaderMaterialCount === 0) {
        defects.push('Scene contains meshes without any assigned StandardMaterial3D or ShaderMaterial.');
        score -= 25;
      } else if (telemetry.meshesMissingMaterial.length > 0) {
        warnings.push(
          `${telemetry.meshesMissingMaterial.length} mesh(es) have no explicit material (${telemetry.meshesMissingMaterial.slice(0, 4).join(', ')}).`
        );
        score -= Math.min(12, telemetry.meshesMissingMaterial.length * 3);
      }
      if (telemetry.pbrTextureCount === 0 && telemetry.shaderMaterialCount === 0) {
        warnings.push('No procedural PBR textures (albedo/normal/roughness) or ShaderMaterials active at runtime.');
        score -= 10;
      }
      if (telemetry.floatingEntityCount > 0) {
        defects.push(`Floating or sunk entities relative to terrain collider: ${telemetry.floatingEntities.join(', ')}`);
        score -= Math.min(24, telemetry.floatingEntityCount * 10);
      }
      if (telemetry.animationPlayersCount === 0 && telemetry.rigJointCount === 0) {
        warnings.push('No AnimationPlayer or articulated joints detected in live scene tree.');
        score -= 8;
      }
    } else {
      if (telemetry.cameraCount === 0) {
        warnings.push('No Camera2D active in scene tree.');
        score -= 8;
      }
    }
  }

  for (const fc of frameCaptures) {
    if (fc.status === 'failed') {
      defects.push(`[WebGL ${fc.angle}] ${fc.notes.join(' ')}`);
      score -= 22;
    } else if (fc.status === 'warnings') {
      warnings.push(`[WebGL ${fc.angle}] ${fc.notes.join(' ')}`);
      score -= 8;
    }
  }

  score = Math.max(0, Math.min(100, score));
  const status: VisualEvaluationReport['status'] =
    defects.length > 0 ? 'failed' : warnings.length > 0 ? 'warnings' : 'passed';

  const captureMode: VisualEvaluationReport['captureMode'] =
    telemetry && frameCaptures.length > 0
      ? 'webgl_and_godot_telemetry'
      : telemetry
        ? 'godot_headless_telemetry_only'
        : 'webgl_only';

  const summary =
    captureMode === 'webgl_and_godot_telemetry'
      ? `Visual evaluation ${status} (score ${score}/100): Godot live scene tree + ${frameCaptures.length} WebGL frame capture(s) inspected.`
      : captureMode === 'godot_headless_telemetry_only'
        ? `Godot headless scene telemetry ${status} (score ${score}/100): ${telemetry?.meshNodeCount ?? 0} meshes, ${telemetry?.multiMeshInstancesTotal ?? 0} MultiMesh instances, ${telemetry?.shaderMaterialCount ?? 0} shaders, ${telemetry?.pbrTextureCount ?? 0} PBR maps (Godot GPU render unavailable in headless container; trigger WebGL capture in Preview for pixel analysis).`
        : `WebGL capture evaluation ${status} (score ${score}/100): ${frameCaptures.length} frame(s) inspected.`;

  return {
    status,
    captureMode,
    score,
    checkedAt,
    summary,
    defects,
    warnings,
    telemetry,
    frameCaptures: frameCaptures.length > 0 ? frameCaptures : undefined,
  };
}
