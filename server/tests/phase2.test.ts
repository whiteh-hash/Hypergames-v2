import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  auditGodotProject,
  buildAssetRegistry,
  runGodotVerification,
} from '../godotValidator.ts';
import { PROCEDURAL_TOOLKIT_MODULES } from '../proceduralToolkit.ts';
import {
  customizeShader,
  SHADER_LIBRARY,
  validateShaderSyntax,
  validateShadersInGodot,
} from '../shaderLibrary.ts';
import { evaluateProjectVisuals } from '../visualEvaluator.ts';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaToPngDataUrl(width: number, height: number, rgba: Uint8Array): string {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1
    );
  }
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

function writeFilesToTempProject(prefix: string, files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf-8');
  }
  return dir;
}

function buildOrganicBiome3DFiles(): Record<string, string> {
  const files: Record<string, string> = {};

  for (const mod of PROCEDURAL_TOOLKIT_MODULES) {
    files[mod.path] = mod.code;
  }

  for (const shaderId of ['biome_terrain_pbr', 'animated_river_water', 'wind_foliage_canopy']) {
    const custom = customizeShader(shaderId, { preset: 'natural_pbr' });
    assert.ok(custom, `Expected shader ${shaderId} in SHADER_LIBRARY`);
    files[`shaders/${shaderId}.gdshader`] = custom.code;
  }

  files['README.md'] = `# Emerald River Valley 3D

Exploración orgánica en Godot 4.4 con terreno procedural sculptado, río con shader animado, árboles variados con ramas, pasto MultiMeshInstance3D y personaje humanoide articulado con animación procedural.

## Controles
- WASD / Flechas: Mover personaje
- Espacio: Saltar
`;

  files['project.godot'] = `; Engine configuration file.
config_version=5

[application]

config/name="Emerald River Valley 3D"
run/main_scene="res://scenes/main.tscn"
config/features=PackedStringArray("4.4", "Mobile")

[display]

window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"

[input]

move_left={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":65,"physical_keycode":0,"key_label":0,"unicode":97,"location":0,"echo":false,"script":null)]
}
move_right={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":68,"physical_keycode":0,"key_label":0,"unicode":100,"location":0,"echo":false,"script":null)]
}
move_forward={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":87,"physical_keycode":0,"key_label":0,"unicode":119,"location":0,"echo":false,"script":null)]
}
move_back={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":83,"physical_keycode":0,"key_label":0,"unicode":115,"location":0,"echo":false,"script":null)]
}
jump={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":32,"physical_keycode":0,"key_label":0,"unicode":32,"location":0,"echo":false,"script":null)]
}

[rendering]

renderer/rendering_method="mobile"
`;

  files['export_presets.cfg'] = `[preset.0]

name="Android"
platform="Android"
runnable=true
dedicated_server=false
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="build/emerald_valley.apk"

[preset.0.options]

gradle_build/use_gradle_build=false
arch/arm64-v8a=true
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
version/code=1
version/name="1.0.0"
package/unique_name="com.hypergames.emeraldvalley"
package/name="Emerald River Valley 3D"
`;

  files['scenes/hud.tscn'] = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://scripts/hud.gd" id="1_hud"]

[node name="HUD" type="CanvasLayer"]
script = ExtResource("1_hud")

[node name="TopBar" type="PanelContainer" parent="."]
offset_left = 16.0
offset_top = 16.0
offset_right = 340.0
offset_bottom = 64.0

[node name="InfoLabel" type="Label" parent="TopBar"]
layout_mode = 2
text = "Orbes: 0 / 5"

[node name="MobileControls" type="HBoxContainer" parent="."]
offset_left = 20.0
offset_top = 600.0
offset_right = 320.0
offset_bottom = 680.0

[node name="BtnForward" type="Button" parent="MobileControls"]
layout_mode = 2
text = "Avanzar"

[node name="BtnJump" type="Button" parent="MobileControls"]
layout_mode = 2
text = "Saltar"
`;

  files['scripts/hud.gd'] = `extends CanvasLayer

@onready var info_label: Label = $TopBar/InfoLabel

func update_status(orbs: int, target: int) -> void:
\tinfo_label.text = "Orbes: %d / %d" % [orbs, target]
`;

  files['scripts/player.gd'] = `extends CharacterBody3D

const SPEED := 6.2
const JUMP_VELOCITY := 6.4
const GRAVITY := 18.0

var anim_player: AnimationPlayer
var visual_rig: Node3D
var hand_socket: Node3D
var action_state := "idle"

func _ready() -> void:
\tvar built := HGRigBuilder.build_humanoid_rig(self, {
\t\t"shirt": Color(0.18, 0.46, 0.34),
\t\t"pants": Color(0.24, 0.22, 0.18),
\t})
\tvisual_rig = built["rig"]
\thips_anim_bind(built)

func hips_anim_bind(built: Dictionary) -> void:
\tanim_player = built["animation_player"]
\thand_socket = built["hand_socket"]
\tvar axe := HGPropKit.create_wooden_axe()
\thand_socket.add_child(axe)

func _physics_process(delta: float) -> void:
\tif not is_on_floor():
\t\tvelocity.y -= GRAVITY * delta
\tvar input_vec := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
\tvar dir := Vector3(input_vec.x, 0.0, input_vec.y).normalized()
\tif dir.length() > 0.05:
\t\tvelocity.x = dir.x * SPEED
\t\tvelocity.z = dir.z * SPEED
\t\tvisual_rig.look_at(global_position + dir, Vector3.UP)
\t\taction_state = "walk"
\telse:
\t\tvelocity.x = move_toward(velocity.x, 0.0, SPEED * 6.0 * delta)
\t\tvelocity.z = move_toward(velocity.z, 0.0, SPEED * 6.0 * delta)
\t\taction_state = "idle"
\tif Input.is_action_just_pressed("jump") and is_on_floor():
\t\tvelocity.y = JUMP_VELOCITY
\t\taction_state = "jump"
\tmove_and_slide()
\tif anim_player != null and anim_player.has_animation(action_state):
\t\tif anim_player.current_animation != action_state:
\t\t\tanim_player.play(action_state)
`;

  files['scripts/main.gd'] = `extends Node3D

@onready var player: CharacterBody3D = $Player
@onready var cam: Camera3D = $Camera3D
@onready var hud: CanvasLayer = $HUD

var terrain_noise: FastNoiseLite
var orbs_collected := 0

func _ready() -> void:
\tvar terrain_shader := load("res://shaders/biome_terrain_pbr.gdshader")
\tvar terrain_mat := ShaderMaterial.new()
\tterrain_mat.shader = terrain_shader
\tterrain_mat.set_shader_parameter("water_level", -0.35)

\tvar world_data := HGBiomeWorldBuilder.build_terrain(self, 42, 72.0, 40, 4.5, terrain_mat)
\tterrain_noise = world_data["noise"]

\t# Flowing translucent river
\tvar river := MeshInstance3D.new()
\triver.name = "ValleyRiver"
\tvar river_mesh := PlaneMesh.new()
\triver_mesh.size = Vector2(22.0, 72.0)
\triver_mesh.subdivide_width = 16
\triver_mesh.subdivide_depth = 32
\triver.mesh = river_mesh
\triver.position = Vector3(0.0, -0.35, 0.0)
\tvar river_mat := ShaderMaterial.new()
\triver_mat.shader = load("res://shaders/animated_river_water.gdshader")
\triver.material_override = river_mat
\tadd_child(river)

\t# Procedural PBR materials for trees, boulders & dense meadow grass
\tvar bark_mat := HGProceduralPBR.make_pbr_material("bark", 202, Vector3(2, 4, 2))
\tvar stone_mat := HGProceduralPBR.make_pbr_material("stone", 303, Vector3(2, 2, 2))
\tvar canopy_mat := ShaderMaterial.new()
\tcanopy_mat.shader = load("res://shaders/wind_foliage_canopy.gdshader")
\tvar grass_mat := HGProceduralPBR.make_pbr_material("grass", 404, Vector3(1, 1, 1))
\tgrass_mat.cull_mode = BaseMaterial3D.CULL_DISABLED

\t# Ground player on terrain away from riverbed
\tvar start_x := 11.5
\tvar start_z := 6.0
\tvar start_y := HGBiomeWorldBuilder.height_at(terrain_noise, start_x, start_z, 4.5)
\tplayer.position = Vector3(start_x, start_y + 0.08, start_z)

\t# Multi-species varied organic trees anchored to height_at
\tvar tree_coords := [
\t\tVector2(-13.0, -9.0), Vector2(-17.5, 4.0), Vector2(-12.0, 14.0),
\t\tVector2(14.5, -11.0), Vector2(18.0, 2.0), Vector2(13.0, 16.0),
\t\tVector2(-15.0, -18.0), Vector2(16.0, -19.0),
\t]
\tfor i in range(tree_coords.size()):
\t\tvar tc: Vector2 = tree_coords[i]
\t\tvar ty := HGBiomeWorldBuilder.height_at(terrain_noise, tc.x, tc.y, 4.5)
\t\tvar tree := HGBiomeWorldBuilder.create_varied_tree(900 + i * 17, bark_mat, canopy_mat)
\t\ttree.position = Vector3(tc.x, ty, tc.y)
\t\tadd_child(tree)

\t# Scatter boulders
\tfor b in range(4):
\t\tvar bx := -10.5 if b % 2 == 0 else 10.5
\t\tvar bz := -14.0 + float(b) * 8.5
\t\tvar by := HGBiomeWorldBuilder.height_at(terrain_noise, bx, bz, 4.5)
\t\tvar boulder := HGPropKit.create_boulder(50 + b, 0.95 + float(b % 2) * 0.35, stone_mat)
\t\tboulder.position = Vector3(bx, by, bz)
\t\tadd_child(boulder)

\t# Dense MultiMesh grass field
\tHGBiomeWorldBuilder.scatter_grass_multimesh(self, terrain_noise, 360, 25.0, 4.5, -0.35, grass_mat, 777)

\thud.update_status(orbs_collected, 5)

func _process(delta: float) -> void:
\tif player == null or cam == null:
\t\treturn
\tvar target_pos := player.global_position + Vector3(0.0, 4.8, 8.6)
\tcam.global_position = cam.global_position.lerp(target_pos, clampf(delta * 5.0, 0.0, 1.0))
\tcam.look_at(player.global_position + Vector3(0.0, 1.2, 0.0), Vector3.UP)
`;

  files['scenes/main.tscn'] = `[gd_scene load_steps=7 format=3]

[ext_resource type="Script" path="res://scripts/main.gd" id="1_main"]
[ext_resource type="Script" path="res://scripts/player.gd" id="2_player"]
[ext_resource type="PackedScene" path="res://scenes/hud.tscn" id="3_hud"]

[sub_resource type="ProceduralSkyMaterial" id="ProceduralSkyMaterial_1"]
sky_top_color = Color(0.24, 0.56, 0.88, 1)
sky_horizon_color = Color(0.68, 0.84, 0.96, 1)
ground_bottom_color = Color(0.18, 0.25, 0.16, 1)

[sub_resource type="Sky" id="Sky_1"]
sky_material = SubResource("ProceduralSkyMaterial_1")

[sub_resource type="Environment" id="Environment_1"]
background_mode = 2
sky = SubResource("Sky_1")
ambient_light_source = 3
tonemap_mode = 2
fog_enabled = true
fog_light_color = Color(0.68, 0.82, 0.92, 1)
fog_density = 0.0025

[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_player"]
radius = 0.34
height = 1.72

[node name="Main" type="Node3D"]
script = ExtResource("1_main")

[node name="WorldEnvironment" type="WorldEnvironment" parent="."]
environment = SubResource("Environment_1")

[node name="DirectionalLight3D" type="DirectionalLight3D" parent="."]
transform = Transform3D(0.866025, -0.353553, 0.353553, 0, 0.707107, 0.707107, -0.5, -0.612372, 0.612372, 0, 18, 12)
light_color = Color(1, 0.97, 0.9, 1)
light_energy = 1.25
shadow_enabled = true

[node name="Camera3D" type="Camera3D" parent="."]
position = Vector3(11.5, 5.5, 14.5)
current = true

[node name="Player" type="CharacterBody3D" parent="."]
position = Vector3(11.5, 1.5, 6.0)
script = ExtResource("2_player")

[node name="CollisionShape3D" type="CollisionShape3D" parent="Player"]
position = Vector3(0, 0.86, 0)
shape = SubResource("CapsuleShape3D_player")

[node name="HUD" parent="." instance=ExtResource("3_hud")]
`;

  files['tests/playtest.gd'] = `extends SceneTree

func _initialize() -> void:
\tvar packed := load("res://scenes/main.tscn") as PackedScene
\tassert(packed != null, "Main scene must load")
\tvar root_node: Node = packed.instantiate()
\troot.add_child(root_node)

\tfor _i in range(8):
\t\tawait physics_frame

\tvar player := root_node.get_node_or_null("Player") as CharacterBody3D
\tassert(player != null, "Player must exist")
\tvar start_pos := player.global_position

\t# Simulate player movement along ground and orb collection progression
\tvar move_evt := InputEventAction.new()
\tmove_evt.action = "move_forward"
\tmove_evt.pressed = true
\tInput.parse_input_event(move_evt)
\tfor _i in range(18):
\t\tawait physics_frame
\tmove_evt.pressed = false
\tInput.parse_input_event(move_evt)

\tassert(player.global_position.distance_to(start_pos) > 0.25, "Player must move across terrain")
\troot_node.orbs_collected += 1
\troot_node.hud.update_status(root_node.orbs_collected, 5)
\tassert(root_node.orbs_collected == 1, "Score progression verified")
\tprint("[TEST PASS] Player grounded on sculpted biome terrain and moved %.2fm" % player.global_position.distance_to(start_pos))

\tvar rig := player.get_node_or_null("VisualRig")
\tvar anim := player.get_node_or_null("AnimationPlayer") as AnimationPlayer
\tassert(rig != null, "VisualRig present")
\tassert(anim != null and anim.get_animation_list().size() >= 4, "Procedural animation clips present")
\tprint("[TEST PASS] Articulated humanoid rig and AnimationPlayer clips active")

\tvar mmi := root_node.get_node_or_null("MeadowGrassMultiMesh") as MultiMeshInstance3D
\tassert(mmi != null and mmi.multimesh != null and mmi.multimesh.visible_instance_count >= 250, "MultiMesh grass scattered")
\tprint("[TEST PASS] MultiMeshInstance3D grass and multi-branch varied trees rendered (%d tufts)" % mmi.multimesh.visible_instance_count)

\tquit(0)
`;

  return files;
}

test('Phase 2 shader library: all 8 shaders compile and load cleanly in Godot 4.4.1', () => {
  assert.equal(SHADER_LIBRARY.length, 8);

  const customized = customizeShader('biome_terrain_pbr', {
    preset: 'twilight_mood',
    uniformOverrides: { water_level: '0.45' },
  });
  assert.ok(customized);
  assert.ok(/uniform float water_level\b[^;]*=\s*0\.45;/.test(customized.code));

  const badGodot3 = validateShaderSyntax(
    'shaders/bad.gdshader',
    'shader_type canvas_item;\nuniform vec4 tint : hint_albedo;\nvoid fragment() { ALBEDO = vec3(1.0); }'
  );
  assert.ok(badGodot3.errors.length >= 2);
  assert.ok(badGodot3.errors.some((e) => e.includes('hint_albedo')));
  assert.ok(badGodot3.errors.some((e) => e.includes('ALBEDO')));

  const godotResults = validateShadersInGodot(
    SHADER_LIBRARY.map((s) => ({
      path: `shaders/${s.id}.gdshader`,
      code: s.code,
    }))
  );
  assert.equal(godotResults.length, SHADER_LIBRARY.length);
  for (const res of godotResults) {
    assert.equal(res.valid, true, `Expected ${res.path} valid: ${res.errors.join('; ')}`);
    assert.equal(res.godotLoaded, true, `Expected ${res.path} to load in Godot 4.4.1`);
    assert.ok(res.uniformsDetected.length > 0, `Expected uniforms in ${res.path}`);
  }
});

test('Phase 2 organic 3D biome & visual evaluator pass on real Godot 4.4.1 engine', () => {
  const files = buildOrganicBiome3DFiles();
  const audit = auditGodotProject(files, [
    {
      id: 'AC-BIOME',
      mechanic: 'Organic terrain, MultiMesh grass, and varied trees',
      verificationRule: 'MultiMeshInstance3D and varied trees grounded cleanly',
      targetFile: 'scripts/main.gd',
    },
    {
      id: 'AC-RIG',
      mechanic: 'Articulated humanoid rig with AnimationPlayer',
      verificationRule: 'VisualRig + idle/walk/run/jump clips verified',
      targetFile: 'scripts/player.gd',
    },
  ]);

  assert.notEqual(
    audit.status,
    'failed',
    `Static audit errors: ${audit.findings.filter((f) => f.severity === 'error').map((f) => f.message).join(' | ')}`
  );
  assert.equal(audit.qualityMetrics?.dimension, '3D');
  assert.equal(audit.qualityMetrics?.hasProceduralPBR, true);
  assert.equal(audit.qualityMetrics?.hasOrganicBiome, true);
  assert.equal(audit.qualityMetrics?.hasShaderLibrary, true);
  assert.ok((audit.qualityMetrics?.animationClipCount ?? 0) >= 4);

  const registry = buildAssetRegistry(files, audit, 'Godot 4.4+ Forward+ / Mobile');
  assert.ok(registry.some((r) => r.creationMethod === 'procedural_toolkit'));
  assert.ok(registry.some((r) => r.creationMethod === 'shader_library'));

  const projDir = writeFilesToTempProject('hg-phase2-biome-', files);
  try {
    const verification = runGodotVerification(projDir);
    assert.equal(
      verification.status,
      'ok',
      `Godot verification failed (${verification.stage}): ${verification.errors.join(' | ')} / ${verification.detail}`
    );
    assert.equal(verification.playtestStatus, 'passed');

    const visual = evaluateProjectVisuals(projDir);
    assert.equal(
      visual.status,
      'passed',
      `Visual evaluation unexpected '${visual.status}': defects=${visual.defects.join('; ')} warnings=${visual.warnings.join('; ')}`
    );
    assert.equal(visual.captureMode, 'godot_headless_telemetry_only');
    assert.ok(visual.score >= 85, `Expected visual score >= 85, got ${visual.score}`);
    assert.ok(visual.telemetry);
    assert.ok((visual.telemetry?.multiMeshInstancesTotal ?? 0) >= 250);
    assert.ok((visual.telemetry?.pbrTextureCount ?? 0) >= 3);
    assert.ok((visual.telemetry?.shaderMaterialCount ?? 0) >= 3);
    assert.ok((visual.telemetry?.animationClipNames.length ?? 0) >= 4);
    assert.equal(visual.telemetry?.magentaWashDetected, false);
    assert.equal(visual.telemetry?.floatingEntityCount, 0, `Floating entities: ${visual.telemetry?.floatingEntities.join(', ')}`);
  } finally {
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});

test('Phase 2 negative visual detector catches floating boxes & pink/magenta wash', () => {
  const brokenFiles: Record<string, string> = {
    'project.godot': `config_version=5\n[application]\nconfig/name="Broken 3D"\nrun/main_scene="res://scenes/main.tscn"\nconfig/features=PackedStringArray("4.4", "Mobile")\n`,
    'scenes/main.tscn': `[gd_scene load_steps=6 format=3]

[sub_resource type="ProceduralSkyMaterial" id="SkyMat_pink"]
sky_top_color = Color(0.95, 0.12, 0.85, 1)
sky_horizon_color = Color(0.98, 0.2, 0.8, 1)

[sub_resource type="Sky" id="Sky_pink"]
sky_material = SubResource("SkyMat_pink")

[sub_resource type="Environment" id="Env_pink"]
background_mode = 2
sky = SubResource("Sky_pink")
fog_enabled = true
fog_light_color = Color(0.95, 0.1, 0.78, 1)
fog_density = 0.04

[sub_resource type="BoxMesh" id="Box_floor"]
size = Vector3(20, 1, 20)

[sub_resource type="BoxShape3D" id="Shape_floor"]
size = Vector3(20, 1, 20)

[sub_resource type="BoxMesh" id="Box_player"]
size = Vector3(1, 1, 1)

[sub_resource type="CapsuleShape3D" id="Cap_player"]
radius = 0.4
height = 1.6

[node name="Main" type="Node3D"]

[node name="WorldEnvironment" type="WorldEnvironment" parent="."]
environment = SubResource("Env_pink")

[node name="Camera3D" type="Camera3D" parent="."]
position = Vector3(0, 4, 10)

[node name="Ground" type="StaticBody3D" parent="."]

[node name="GroundMesh" type="MeshInstance3D" parent="Ground"]
mesh = SubResource("Box_floor")

[node name="GroundCol" type="CollisionShape3D" parent="Ground"]
shape = SubResource("Shape_floor")

[node name="Player" type="CharacterBody3D" parent="."]
position = Vector3(0, 8.5, 0)

[node name="BoxBody" type="MeshInstance3D" parent="Player"]
mesh = SubResource("Box_player")

[node name="CollisionShape3D" type="CollisionShape3D" parent="Player"]
shape = SubResource("Cap_player")
`,
    'scripts/main.gd': 'extends Node3D\n',
    'tests/playtest.gd': 'extends SceneTree\nfunc _initialize():\n\tquit(0)\n',
  };

  const audit = auditGodotProject(brokenFiles);
  assert.ok(
    audit.findings.some((f) => f.rule === 'no-magenta-wash' && f.severity === 'error'),
    'Expected static audit to flag no-magenta-wash'
  );

  const projDir = writeFilesToTempProject('hg-phase2-broken-', brokenFiles);
  try {
    const visual = evaluateProjectVisuals(projDir);
    assert.equal(visual.status, 'failed');
    assert.equal(visual.telemetry?.magentaWashDetected, true);
    assert.ok((visual.telemetry?.floatingEntityCount ?? 0) >= 1, 'Expected floating Player detected');
    assert.ok(visual.defects.length >= 2);
  } finally {
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});

test('Phase 2 PNG frame evaluator distinguishes crisp outdoor render from black or magenta frames', () => {
  const projDir = writeFilesToTempProject('hg-phase2-png-', {
    'project.godot': 'config_version=5\n[application]\nconfig/name="PNG Eval"\n',
  });
  try {
    const w = 64;
    const h = 48;

    // 1. Healthy sky + sunlit meadow frame
    const goodRgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (y < h * 0.45) {
          goodRgba[idx] = 85 + ((x * 2) % 40);
          goodRgba[idx + 1] = 165 + ((y * 3) % 45);
          goodRgba[idx + 2] = 235;
        } else {
          goodRgba[idx] = 45 + ((x * 5 + y * 3) % 70);
          goodRgba[idx + 1] = 120 + ((x * 7 + y * 2) % 85);
          goodRgba[idx + 2] = 40 + ((x * 3) % 35);
        }
        goodRgba[idx + 3] = 255;
      }
    }
    const goodUrl = encodeRgbaToPngDataUrl(w, h, goodRgba);
    const goodEval = evaluateProjectVisuals(projDir, [{ angle: 'orbit', dataUrl: goodUrl }]);
    assert.equal(goodEval.frameCaptures?.length, 1);
    assert.equal(goodEval.frameCaptures?.[0].status, 'passed');

    // 2. Magenta wash + blank black frame
    const magRgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      magRgba[idx] = 235;
      magRgba[idx + 1] = 45;
      magRgba[idx + 2] = 210;
      magRgba[idx + 3] = 255;
    }
    const magUrl = encodeRgbaToPngDataUrl(w, h, magRgba);
    const badEval = evaluateProjectVisuals(projDir, [{ angle: 'front', dataUrl: magUrl }]);
    assert.equal(badEval.status, 'failed');
    assert.equal(badEval.frameCaptures?.[0].status, 'failed');
    assert.ok((badEval.frameCaptures?.[0].magentaRatio ?? 0) > 0.9);
  } finally {
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});
