import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  auditGodotProject,
  buildAssetRegistry,
  runGodotVerification,
} from '../godotValidator.ts';
import { GAMEPLAY_MODULES, selectGameplayModulesForPrompt } from '../gameplaySystems.ts';
import { PROCEDURAL_TOOLKIT_MODULES } from '../proceduralToolkit.ts';
import { evaluateProjectVisuals } from '../visualEvaluator.ts';

function writeFilesToTempProject(prefix: string, files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf-8');
  }
  return dir;
}

export function buildPhase3ArenaFiles(): Record<string, string> {
  const files: Record<string, string> = {};

  for (const mod of [...PROCEDURAL_TOOLKIT_MODULES, ...GAMEPLAY_MODULES]) {
    files[mod.path] = mod.code;
  }

  files['README.md'] = `# Ruinas del Guardián - Arena Fase 3

Arena 3D en Godot 4.4 que ejercita los sistemas de juego de Fase 3:
- Fisica con coyote time y jump buffer (HGPhysicsKit)
- InputMap garantizado con botones de UI y tactiles conectados (HGInputKit)
- SFX procedurales PCM16 generados en memoria (HGAudioKit)
- Guardado versionado en user:// con checksum (HGSaveKit)
- Enemigo golem con maquina de estados patrol/chase/return y percepcion (HGNpcKit)

## Controles
- WASD / Flechas: mover
- Espacio: saltar (con coyote time + buffer)
- E: interactuar
`;

  files['project.godot'] = `; Engine configuration file.
config_version=5

[application]

config/name="Ruinas del Guardian - Arena Fase 3"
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
interact={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":69,"physical_keycode":0,"key_label":0,"unicode":101,"location":0,"echo":false,"script":null)]
}
pause={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":4194305,"physical_keycode":0,"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)]
}
restart={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":82,"physical_keycode":0,"key_label":0,"unicode":114,"location":0,"echo":false,"script":null)]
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
export_path="build/guardian_arena.apk"

[preset.0.options]

gradle_build/use_gradle_build=false
arch/arm64-v8a=true
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
version/code=1
version/name="1.0.0"
package/unique_name="com.hypergames.guardianarena"
package/name="Ruinas del Guardian"
`;

  files['scenes/main.tscn'] = `[gd_scene load_steps=15 format=3]

[ext_resource type="Script" path="res://scripts/main.gd" id="1_main"]
[ext_resource type="Script" path="res://scripts/player.gd" id="2_player"]
[ext_resource type="Script" path="res://scripts/golem.gd" id="3_golem"]
[ext_resource type="PackedScene" path="res://scenes/hud.tscn" id="4_hud"]

[sub_resource type="ProceduralSkyMaterial" id="ProceduralSkyMaterial_1"]
sky_top_color = Color(0.26, 0.5, 0.82, 1)
sky_horizon_color = Color(0.72, 0.8, 0.85, 1)
ground_bottom_color = Color(0.22, 0.26, 0.2, 1)
ground_horizon_color = Color(0.55, 0.6, 0.52, 1)

[sub_resource type="Sky" id="Sky_1"]
sky_material = SubResource("ProceduralSkyMaterial_1")

[sub_resource type="Environment" id="Environment_1"]
background_mode = 2
sky = SubResource("Sky_1")
ambient_light_source = 3
tonemap_mode = 2
fog_enabled = true
fog_light_color = Color(0.68, 0.78, 0.82, 1)
fog_density = 0.0022

[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_player"]
radius = 0.34
height = 1.72

[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_golem"]
radius = 0.45
height = 1.5

[sub_resource type="BoxMesh" id="BoxMesh_ground"]
size = Vector3(44, 1, 44)

[sub_resource type="BoxShape3D" id="BoxShape3D_ground"]
size = Vector3(44, 1, 44)

[sub_resource type="CapsuleMesh" id="CapsuleMesh_golem"]
radius = 0.38
height = 1.38

[sub_resource type="StandardMaterial3D" id="StandardMaterial3D_golem"]
albedo_color = Color(0.44, 0.48, 0.4, 1)
roughness = 0.62

[sub_resource type="SphereMesh" id="SphereMesh_golem_eye"]
radius = 0.09
height = 0.18
radial_segments = 8
rings = 4

[sub_resource type="StandardMaterial3D" id="StandardMaterial3D_golem_eye"]
albedo_color = Color(0.95, 0.42, 0.16, 1)
emission_enabled = true
emission = Color(0.9, 0.3, 0.1, 1)
emission_energy_multiplier = 1.5
roughness = 0.3

[node name="Main" type="Node3D"]
script = ExtResource("1_main")

[node name="WorldEnvironment" type="WorldEnvironment" parent="."]
environment = SubResource("Environment_1")

[node name="SunLight" type="DirectionalLight3D" parent="."]
transform = Transform3D(0.866025, -0.353553, 0.353553, 0, 0.707107, 0.707107, -0.5, -0.612372, 0.612372, 0, 18, 12)
light_color = Color(1, 0.97, 0.9, 1)
light_energy = 1.2
shadow_enabled = true

[node name="Camera3D" type="Camera3D" parent="."]
position = Vector3(-6, 5.5, 20)
current = true

[node name="Ground" type="StaticBody3D" parent="."]

[node name="GroundMesh" type="MeshInstance3D" parent="Ground"]
position = Vector3(0, -0.5, 0)
mesh = SubResource("BoxMesh_ground")

[node name="GroundCol" type="CollisionShape3D" parent="Ground"]
position = Vector3(0, -0.5, 0)
shape = SubResource("BoxShape3D_ground")

[node name="Player" type="CharacterBody3D" parent="."]
position = Vector3(-6, 1.1, 12)
script = ExtResource("2_player")

[node name="CollisionShape3D" type="CollisionShape3D" parent="Player"]
position = Vector3(0, 0.86, 0)
shape = SubResource("CapsuleShape3D_player")

[node name="Golem" type="CharacterBody3D" parent="."]
position = Vector3(8, 1.0, 0)
script = ExtResource("3_golem")

[node name="CollisionShape3D" type="CollisionShape3D" parent="Golem"]
position = Vector3(0, 0.75, 0)
shape = SubResource("CapsuleShape3D_golem")

[node name="GolemMesh" type="MeshInstance3D" parent="Golem"]
position = Vector3(0, 0.75, 0)
mesh = SubResource("CapsuleMesh_golem")
material_override = SubResource("StandardMaterial3D_golem")

[node name="GolemEye" type="MeshInstance3D" parent="Golem"]
position = Vector3(0, 1.2, -0.28)
mesh = SubResource("SphereMesh_golem_eye")
material_override = SubResource("StandardMaterial3D_golem_eye")

[node name="HUD" parent="." instance=ExtResource("4_hud")]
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
text = "Orbes: 0 / 3"

[node name="MobileControls" type="HBoxContainer" parent="."]
offset_left = 20.0
offset_top = 600.0
offset_right = 360.0
offset_bottom = 680.0

[node name="BtnLeft" type="Button" parent="MobileControls"]
layout_mode = 2
text = "Izq"

[node name="BtnForward" type="Button" parent="MobileControls"]
layout_mode = 2
text = "Adelante"

[node name="BtnJump" type="Button" parent="MobileControls"]
layout_mode = 2
text = "Saltar"

[node name="TouchInteract" type="TouchScreenButton" parent="MobileControls"]
action = "interact"
`;

  files['scripts/player.gd'] = `extends CharacterBody3D

const SPEED := 5.4
const JUMP_VELOCITY := 7.2

var jump_state: Dictionary = HGPhysicsKit.new_jump_state()
var footstep_state: Dictionary = {"timer": 0.0}
var anim_player: AnimationPlayer
var visual_rig: Node3D
var footstep_sfx: AudioStreamPlayer
var jump_sfx: AudioStreamPlayer

func _ready() -> void:
\tHGInputKit.ensure_default_actions()
\tHGInputKit.ensure_move_axis_bindings()
\tHGInputKit.ensure_joy_button_bindings()
\tvar built := HGRigBuilder.build_humanoid_rig(self, {
\t\t"shirt": Color(0.16, 0.42, 0.36),
\t\t"pants": Color(0.26, 0.24, 0.2),
\t\t"boots": Color(0.3, 0.2, 0.12),
\t})
\tvisual_rig = built["rig"]
\tanim_player = built["animation_player"]
\tvar axe := HGPropKit.create_wooden_axe()
\tbuilt["hand_socket"].add_child(axe)
\tHGPhysicsKit.create_ground_probe(self)
\tfootstep_sfx = HGAudioKit.make_player("footstep", -10.0)
\tadd_child(footstep_sfx)
\tjump_sfx = HGAudioKit.make_player("jump", -8.0)
\tadd_child(jump_sfx)

func _physics_process(delta: float) -> void:
\tvar on_floor := is_on_floor()
\tvelocity = HGPhysicsKit.apply_gravity(velocity, delta)
\tvar input_vec := HGInputKit.get_move_vector()
\tvar dir := HGPhysicsKit.compute_move_direction(input_vec, 0.0, SPEED)
\tvar horizontal := Vector3(velocity.x, 0.0, velocity.z)
\thorizontal = HGPhysicsKit.smooth_accel(horizontal, Vector3(dir.x, 0.0, dir.z), delta)
\tvelocity.x = horizontal.x
\tvelocity.z = horizontal.z
\t_handle_jump(delta, on_floor, Input.is_action_just_pressed("jump"))
\tmove_and_slide()
\tHGAudioKit.play_footstep(footstep_sfx, footstep_state, delta, self)
\t_animate(input_vec)

func _handle_jump(delta: float, on_floor: bool, jump_pressed: bool) -> void:
\tif HGPhysicsKit.update_jump_state(jump_state, delta, on_floor, jump_pressed):
\t\tvelocity.y = JUMP_VELOCITY
\t\tjump_sfx.play()

func request_jump() -> void:
\t## Emulates one real jump input pulse through the exact HGPhysicsKit route.
\t_handle_jump(get_physics_process_delta_time(), is_on_floor(), true)

func _animate(input_vec: Vector2) -> void:
\tvar next_state := "idle"
\tif not is_on_floor():
\t\tnext_state = "jump"
\telif input_vec.length() > 0.2:
\t\tnext_state = "walk"
\tif anim_player != null and anim_player.has_animation(next_state) and anim_player.current_animation != next_state:
\t\tanim_player.play(next_state)
`;

  files['scripts/golem.gd'] = `extends CharacterBody3D

const PATROL_SPEED := 1.8
const CHASE_SPEED := 3.2

var fsm: Dictionary
var waypoints: PackedVector3Array
var wp_index := 0
var nav_agent: NavigationAgent3D
var health: Dictionary
var lose_timer := 0.0

func _ready() -> void:
\tfsm = HGNpcKit.make_state_machine("patrol", ["patrol", "chase", "return"])
\twaypoints = HGNpcKit.build_patrol_points(Vector3.ZERO, 7.0, 4, 9)
\tnav_agent = HGNpcKit.build_nav_agent(self)
\thealth = HGNpcKit.new_health_state(3.0, 0.8)

func take_damage(amount: float) -> void:
\thealth = HGNpcKit.apply_damage(health, amount, 0.016)

func _waypoint_reached(target: Vector3) -> bool:
\tvar flat := target - global_position
\tflat.y = 0.0
\treturn flat.length() < 0.9

func _physics_process(delta: float) -> void:
\tHGNpcKit.tick_state(fsm, delta)
\tvar player := get_node_or_null("../Player") as Node3D
\tvar target := Vector3.ZERO
\tvar speed := PATROL_SPEED
\tmatch String(fsm["current"]):
\t\t"patrol":
\t\t\ttarget = waypoints[wp_index]
\t\t\tif _waypoint_reached(target):
\t\t\t\twp_index = (wp_index + 1) % waypoints.size()
\t\t\tif player != null and HGNpcKit.can_see_target(self, player, 9.0, 170.0):
\t\t\t\tHGNpcKit.transition(fsm, "chase")
\t\t\t\tlose_timer = 0.0
\t\t"chase":
\t\t\tspeed = CHASE_SPEED
\t\t\tif player == null:
\t\t\t\tHGNpcKit.transition(fsm, "return")
\t\t\telse:
\t\t\t\ttarget = player.global_position
\t\t\t\tif HGNpcKit.can_see_target(self, player, 9.0, 170.0):
\t\t\t\t\tlose_timer = 0.0
\t\t\t\telse:
\t\t\t\t\tlose_timer += delta
\t\t\t\t\tif lose_timer > 1.2:
\t\t\t\t\t\tHGNpcKit.transition(fsm, "return")
\t\t"return":
\t\t\ttarget = waypoints[wp_index]
\t\t\tif _waypoint_reached(target):
\t\t\t\tHGNpcKit.transition(fsm, "patrol")
\t\t\telif player != null and HGNpcKit.can_see_target(self, player, 9.0, 170.0):
\t\t\t\tHGNpcKit.transition(fsm, "chase")
\tvar steer := HGNpcKit.steer_towards(global_position, target, speed)
\tvelocity.x = steer.x
\tvelocity.z = steer.z
\tvelocity.y = velocity.y - 18.0 * delta
\tmove_and_slide()
\tvar flat_dir := Vector3(velocity.x, 0.0, velocity.z)
\tif flat_dir.length() > 0.05:
\t\tlook_at(global_position + flat_dir, Vector3.UP)
`;

  files['scripts/main.gd'] = `extends Node3D

const ORB_TARGET := 3

@onready var player: CharacterBody3D = $Player
@onready var cam: Camera3D = $Camera3D
@onready var hud: CanvasLayer = $HUD

var orbs_collected := 0
var pickup_sfx: AudioStreamPlayer
var victory_sfx: AudioStreamPlayer

func _ready() -> void:
\tHGInputKit.ensure_default_actions()
\tvar orb_spots := [Vector3(0.0, 0.55, 6.0), Vector3(-6.0, 0.55, 8.0), Vector3(3.0, 0.55, 9.0)]
\tfor i in range(orb_spots.size()):
\t\tvar orb := HGPhysicsKit.create_pickup_area(self, "PickupOrb%d" % (i + 1), orb_spots[i])
\t\torb.body_entered.connect(_on_orb_body_entered)
\tpickup_sfx = HGAudioKit.make_player("pickup", -6.0)
\tadd_child(pickup_sfx)
\tvictory_sfx = HGAudioKit.make_player("victory", -6.0)
\tadd_child(victory_sfx)
\tvar ambient := HGAudioKit.make_ambient_player(98.0, -16.0)
\tadd_child(ambient)
\tambient.play()
\tvar ground_mesh := get_node_or_null("Ground/GroundMesh") as MeshInstance3D
\tif ground_mesh != null:
\t\tground_mesh.material_override = HGProceduralPBR.make_pbr_material("stone", 304, Vector3(6, 6, 6), Color(0.52, 0.54, 0.46))
\tvar saved := HGSaveKit.load_slot(1)
\tif bool(saved.get("ok", false)):
\t\t_apply_save(saved["data"])
\thud.update_status(orbs_collected, ORB_TARGET)

func _process(delta: float) -> void:
\tif player == null or cam == null:
\t\treturn
\tvar target_pos := player.global_position + Vector3(0.0, 4.6, 8.2)
\tcam.global_position = cam.global_position.lerp(target_pos, clampf(delta * 5.0, 0.0, 1.0))
\tcam.look_at(player.global_position + Vector3(0.0, 1.1, 0.0), Vector3.UP)

func _on_orb_body_entered(body: Node3D) -> void:
\tif body != player or orbs_collected >= ORB_TARGET:
\t\treturn
\torbs_collected += 1
\tvar orb := get_node_or_null("PickupOrb%d" % orbs_collected)
\tif orb != null:
\t\torb.queue_free()
\tpickup_sfx.play()
\thud.update_status(orbs_collected, ORB_TARGET)
\tsave_checkpoint(1)
\tif orbs_collected >= ORB_TARGET:
\t\tvictory_sfx.play()
\t\thud.show_victory()

func save_checkpoint(slot: int) -> Dictionary:
\treturn HGSaveKit.save_slot(slot, {
\t\t"orbs_collected": orbs_collected,
\t\t"player_position": [player.global_position.x, player.global_position.y, player.global_position.z],
\t})

func load_checkpoint(slot: int) -> Dictionary:
\tvar res := HGSaveKit.load_slot(slot)
\tif bool(res.get("ok", false)):
\t\t_apply_save(res["data"])
\treturn res

func reset_run() -> void:
\torbs_collected = 0
\tHGSaveKit.delete_slot(1)
\thud.update_status(0, ORB_TARGET)

func _apply_save(data: Dictionary) -> void:
\torbs_collected = int(data.get("orbs_collected", 0))
\thud.update_status(orbs_collected, ORB_TARGET)
`;

  files['scripts/hud.gd'] = `extends CanvasLayer

@onready var info_label: Label = $TopBar/InfoLabel
@onready var btn_left: Button = $MobileControls/BtnLeft
@onready var btn_forward: Button = $MobileControls/BtnForward
@onready var btn_jump: Button = $MobileControls/BtnJump
@onready var touch_interact: TouchScreenButton = $MobileControls/TouchInteract

func _ready() -> void:
\tHGInputKit.bind_ui_button(btn_left, "move_left")
\tHGInputKit.bind_ui_button(btn_forward, "move_forward")
\tHGInputKit.bind_ui_button(btn_jump, "jump")
\tHGInputKit.bind_touch_button(touch_interact, "interact")

func update_status(orbs: int, target: int) -> void:
\tinfo_label.text = "Orbes: %d / %d" % [orbs, target]

func show_victory() -> void:
\tinfo_label.text = "Victoria: ciclo completado"
`;

  files['tests/playtest.gd'] = `extends SceneTree

func _initialize() -> void:
\tvar packed := load("res://scenes/main.tscn") as PackedScene
\tassert(packed != null, "Main scene must load")
\tvar main: Node = packed.instantiate()
\troot.add_child(main)
\tfor _i in range(8):
\t\tawait physics_frame
\tmain.call("reset_run")

\tvar player := main.get_node_or_null("Player") as CharacterBody3D
\tassert(player != null, "Player must exist")
\tvar golem := main.get_node_or_null("Golem") as CharacterBody3D
\tassert(golem != null, "Golem enemy must exist")
\tvar hud := main.get_node_or_null("HUD") as CanvasLayer
\tassert(hud != null, "HUD must exist")

\tfor action in ["move_forward", "move_back", "move_left", "move_right", "jump", "interact", "pause", "restart"]:
\t\tassert(InputMap.has_action(action), "Action must exist in InputMap: " + action)
\tprint("[TEST PASS] AC-INPUT: InputMap completo garantizado por HGInputKit")

\tfor _i in range(60):
\t\tawait physics_frame
\t\tif player.is_on_floor():
\t\t\tbreak
\tassert(player.is_on_floor(), "Player must be grounded before movement")

\t# Salto primero, desde el reposo inicial garantizado en suelo (determinista).
\tvar start_pos := player.global_position
\tplayer.request_jump()
\tvar peak := start_pos.y
\tfor _i in range(50):
\t\tawait physics_frame
\t\tpeak = maxf(peak, player.global_position.y)
\tassert(peak > start_pos.y + 1.0, "Jump must lift the player, peak %.2f vs start %.2f" % [peak, start_pos.y])
\tprint("[TEST PASS] AC-PHYS: salto fisico con HGPhysicsKit verificado (pico %.2f m)" % peak)

\tfor _i in range(120):
\t\tawait physics_frame
\t\tif player.is_on_floor():
\t\t\tbreak
\tassert(player.is_on_floor(), "Player must land cleanly after jump")
\tprint("[TEST PASS] AC-PHYS: arco de salto completo con aterrizaje limpio")

\t# Movimiento con aceleracion suave, de nuevo desde reposo en suelo.
\tvar walk_start := player.global_position
\tInput.action_press("move_forward")
\tfor _i in range(20):
\t\tawait physics_frame
\tInput.action_release("move_forward")
\tvar moved := player.global_position.distance_to(walk_start)
\tassert(moved > 0.6, "Player must move with HGPhysicsKit acceleration, moved %.2f" % moved)
\tprint("[TEST PASS] AC-PHYS: movimiento con aceleracion suave verificado (%.2f m)" % moved)

\tvar js := HGPhysicsKit.new_jump_state(0.14, 0.12)
\tvar fired_air := HGPhysicsKit.update_jump_state(js, 0.016, false, true)
\tassert(not fired_air, "Cannot jump while airborne without coyote window")
\tvar fired_landing := HGPhysicsKit.update_jump_state(js, 0.016, true, false)
\tassert(fired_landing, "Buffered jump must fire on landing")
\tassert(float(player.jump_state["coyote_timer"]) >= 0.0, "Player exposes HGPhysicsKit jump state")
\tprint("[TEST PASS] AC-PHYS: coyote time + jump buffer verificados en HGPhysicsKit")

\tvar pickup_sfx := main.get_node_or_null("SFX_Pickup") as AudioStreamPlayer
\tvar ambient := main.get_node_or_null("AmbientPad") as AudioStreamPlayer
\tvar footstep := player.get_node_or_null("SFX_Footstep") as AudioStreamPlayer
\tassert(pickup_sfx != null and pickup_sfx.stream != null, "Pickup SFX player must exist")
\tassert(pickup_sfx.stream.data.size() > 1000, "Procedural PCM16 SFX must be generated in memory")
\tassert(footstep != null and footstep.stream.data.size() > 0, "Footstep SFX must exist")
\tassert(ambient != null and ambient.stream.loop_mode == AudioStreamWAV.LOOP_FORWARD, "Ambient pad must loop")
\tpickup_sfx.play()
\tfor _i in range(2):
\t\tawait physics_frame
\tassert(pickup_sfx.playing, "Procedural pickup SFX must play")
\tprint("[TEST PASS] AC-AUDIO: SFX procedurales PCM16 generados y reproducidos")

\tvar orb1 := main.get_node_or_null("PickupOrb1") as Area3D
\tassert(orb1 != null, "Pickup orb must exist")
\tplayer.global_position = orb1.global_position + Vector3(0.0, 0.4, 0.0)
\tplayer.velocity = Vector3.ZERO
\tfor _i in range(14):
\t\tawait physics_frame
\tassert(int(main.orbs_collected) >= 1, "Orb pickup must fire body_entered")
\tvar hud_label := hud.get_node("TopBar/InfoLabel") as Label
\tassert("1" in hud_label.text, "HUD must update after pickup")
\tprint("[TEST PASS] AC-GAMEPLAY: orbe recogido con Area3D y HUD actualizado")

\tvar save_res: Dictionary = main.call("save_checkpoint", 1)
\tassert(bool(save_res["ok"]), "save_slot must succeed: " + str(save_res.get("error", "")))
\tvar loaded: Dictionary = main.call("load_checkpoint", 1)
\tassert(bool(loaded["ok"]), "load_slot must succeed")
\tassert(int(loaded["data"]["orbs_collected"]) == int(main.orbs_collected), "Save/load round-trip must preserve progress")
\tassert(HGSaveKit.list_slots().size() >= 1, "At least one save slot must exist")
\tprint("[TEST PASS] AC-SAVE: guardado user:// versionado con checksum verificado")

\tvar btn_forward := hud.get_node("MobileControls/BtnForward") as Button
\tassert(btn_forward != null, "HUD forward button must exist")
\tbtn_forward.button_down.emit()
\tfor _i in range(2):
\t\tawait physics_frame
\tassert(Input.is_action_pressed("move_forward"), "UI button must drive the real Input action")
\tbtn_forward.button_up.emit()
\tfor _i in range(2):
\t\tawait physics_frame
\tassert(not Input.is_action_pressed("move_forward"), "UI button release must release the action")
\tvar touch_interact := hud.get_node("MobileControls/TouchInteract") as TouchScreenButton
\tassert(touch_interact != null and touch_interact.action == "interact", "TouchScreenButton must map to interact action")
\tprint("[TEST PASS] AC-CONTROLS: boton de UI y TouchScreenButton conectados a acciones reales")

\tvar fsm: Dictionary = golem.get("fsm")
\tassert(fsm.has("current"), "Golem must expose HGNpcKit state machine")
\tvar golem_pos := golem.global_position
\tplayer.global_position = golem_pos + Vector3(2.5, 0.2, 0.0)
\tplayer.velocity = Vector3.ZERO
\tgolem.look_at(Vector3(player.global_position.x, golem.global_position.y, player.global_position.z), Vector3.UP)
\tvar d0 := player.global_position.distance_to(golem_pos)
\tfor _i in range(45):
\t\tawait physics_frame
\tfsm = golem.get("fsm")
\tassert(String(fsm["current"]) == "chase", "Golem must switch to chase on sight, state: " + str(fsm["current"]))
\tvar d1 := player.global_position.distance_to(golem.global_position)
\tassert(d1 < d0, "Chasing golem must close distance %.2f -> %.2f" % [d0, d1])
\tprint("[TEST PASS] AC-NPC: golem patrol->chase y acercamiento verificado (%.2f m)" % d1)

\tplayer.global_position = golem.global_position + Vector3(16.0, 0.2, 0.0)
\tplayer.velocity = Vector3.ZERO
\tvar saw_return := false
\tfor _i in range(160):
\t\tawait physics_frame
\t\tfsm = golem.get("fsm")
\t\tif String(fsm["current"]) == "return":
\t\t\tsaw_return = true
\t\t\tbreak
\tassert(saw_return, "Golem must return after losing sight")
\tvar health: Dictionary = golem.get("health")
\tvar hp0 := float(health["health"])
\tgolem.call("take_damage", 1.0)
\thealth = golem.get("health")
\tvar hp1 := float(health["health"])
\tassert(hp1 < hp0, "Damage must reduce health")
\tgolem.call("take_damage", 1.0)
\thealth = golem.get("health")
\tassert(float(health["health"]) == hp1, "Invulnerability window must block instant re-damage")
\tprint("[TEST PASS] AC-NPC: golem chase->return tras perder vista y combate con invulnerabilidad")

\tfor orb_name in ["PickupOrb2", "PickupOrb3"]:
\t\tvar orb := main.get_node_or_null(orb_name) as Area3D
\t\tassert(orb != null, "Pickup orb %s must exist" % orb_name)
\t\tplayer.global_position = orb.global_position + Vector3(0.0, 0.4, 0.0)
\t\tplayer.velocity = Vector3.ZERO
\t\tfor _i in range(14):
\t\t\tawait physics_frame
\tassert(int(main.orbs_collected) == 3, "All orbs must be collected, got %d" % int(main.orbs_collected))
\tassert("Victoria" in hud_label.text, "HUD must show victory after completing the loop")
\tprint("[TEST PASS] AC-GAMEPLAY: ciclo completo de victoria con 3 orbes verificado")

\tprint("[TEST PASS] PLAYTEST FASE 3 COMPLETO: fisica, controles, audio, guardado y NPC verificados")
\tquit(0)
`;

  return files;
}

test('Phase 3 gameplay toolkit: 5 modules selected adaptively by prompt and bible', () => {
  assert.equal(GAMEPLAY_MODULES.length, 5);
  const classes = GAMEPLAY_MODULES.map((m) => m.className).sort();
  assert.deepEqual(classes, ['HGAudioKit', 'HGInputKit', 'HGNpcKit', 'HGPhysicsKit', 'HGSaveKit']);

  const ids3d = selectGameplayModulesForPrompt(
    'aventura 3D con enemigos golem que patrullan y guardar progreso con orbes',
    true,
    null
  ).map((m) => m.id);
  for (const expected of ['physics_kit', 'input_kit', 'audio_kit', 'npc_kit', 'save_kit'] as const) {
    assert.ok(ids3d.includes(expected), `Expected ${expected} for 3D combat prompt`);
  }

  const ids2d = selectGameplayModulesForPrompt('plataformas 2D sencillo', false, null).map((m) => m.id);
  assert.ok(!ids2d.includes('physics_kit'), 'physics_kit is 3D-only');
  assert.ok(!ids2d.includes('npc_kit'), 'npc_kit requires enemy intent');
  assert.ok(ids2d.includes('input_kit'), 'input_kit is always included');

  const idsNoEnemies = selectGameplayModulesForPrompt('puzzle 3D relajante sin amenazas', true, null).map(
    (m) => m.id
  );
  assert.ok(!idsNoEnemies.includes('npc_kit'), 'npc_kit must not ship without enemy intent');
});

test('Phase 3 static audit: InputMap coverage, NPC behavior, save safety and dead controls', () => {
  const goodFiles = buildPhase3ArenaFiles();
  const goodAudit = auditGodotProject(goodFiles, [
    {
      id: 'AC-PHYS',
      mechanic: 'Coyote time and jump buffer movement',
      verificationRule: 'Jump lifts player and buffered jump fires on landing',
      targetFile: 'scripts/player.gd',
    },
    {
      id: 'AC-NPC',
      mechanic: 'Golem patrol chase return state machine',
      verificationRule: 'Golem switches states and closes distance',
      targetFile: 'scripts/golem.gd',
    },
    {
      id: 'AC-SAVE',
      mechanic: 'Checkpoint save load round trip',
      verificationRule: 'save_slot and load_slot preserve orbs',
      targetFile: 'scripts/main.gd',
    },
    {
      id: 'AC-AUDIO',
      mechanic: 'Procedural PCM16 SFX playback',
      verificationRule: 'AudioStreamPlayer streams hold generated data',
      targetFile: 'scripts/main.gd',
    },
  ]);
  const blocking = goodAudit.findings.filter((f) => f.severity === 'error');
  assert.deepEqual(
    blocking.map((f) => `[${f.file}] (${f.rule}) ${f.message}`),
    [],
    'Good Phase 3 project must pass the static audit'
  );
  assert.equal(goodAudit.qualityMetrics?.hasAudioSystem, true);
  assert.equal(goodAudit.qualityMetrics?.hasNpcBehavior, true);
  assert.equal(goodAudit.qualityMetrics?.hasSaveSystem, true);
  assert.ok((goodAudit.qualityMetrics?.inputActionCount ?? 0) >= 5);
  assert.ok((goodAudit.qualityMetrics?.declaredActionCount ?? 0) >= 5);

  const missingInput = { ...goodFiles };
  delete missingInput['scripts/core/input_kit.gd'];
  missingInput['project.godot'] = missingInput['project.godot'].replace(
    /\[input\][\s\S]*?\n\[rendering\]/,
    '\n[rendering]'
  );
  for (const rel of Object.keys(missingInput)) {
    if (rel.endsWith('.gd')) {
      missingInput[rel] = missingInput[rel].replace(/HGInputKit\./g, 'HGLegacyInput.');
    }
  }
  const inputAudit = auditGodotProject(missingInput);
  assert.ok(
    inputAudit.findings.some((f) => f.rule === 'input-actions-declared' && f.severity === 'error'),
    'Undeclared Input actions without InputMap setup must fail the audit'
  );

  const brokenNpc = { ...goodFiles };
  brokenNpc['scripts/golem.gd'] = `extends CharacterBody3D

func _physics_process(delta: float) -> void:
\tvelocity.x = 2.0
\tvelocity.y = velocity.y - 18.0 * delta
\tmove_and_slide()
`;
  const npcAudit = auditGodotProject(brokenNpc);
  assert.ok(
    npcAudit.findings.some((f) => f.rule === 'npc-behavior-3d' && f.severity === 'error'),
    'NPC script without behavior logic must fail the audit'
  );

  const badSave = { ...goodFiles };
  badSave['scripts/bad_save.gd'] = `extends Node

func _ready() -> void:
\tvar f := FileAccess.open("res://bad_save.json", FileAccess.WRITE)
\tif f != null:
\t\tf.store_string("{}")
\t\tf.close()
`;
  const saveAudit = auditGodotProject(badSave);
  assert.ok(
    saveAudit.findings.some((f) => f.rule === 'save-path-writable' && f.severity === 'error'),
    'Writing saves to res:// must fail the audit'
  );
});

test('Phase 3 arena passes real Godot 4.4.1 verification with procedural SFX, NPC FSM and save loop', () => {
  const files = buildPhase3ArenaFiles();
  const audit = auditGodotProject(files);
  assert.notEqual(
    audit.status,
    'failed',
    `Static audit errors: ${audit.findings
      .filter((f) => f.severity === 'error')
      .map((f) => f.message)
      .join(' | ')}`
  );

  const registry = buildAssetRegistry(files, audit, 'Godot 4.4+ Forward+ / Mobile');
  const toolkitRecords = registry.filter((r) => r.creationMethod === 'procedural_toolkit');
  assert.ok(
    toolkitRecords.some((r) => r.path === 'scripts/core/physics_kit.gd'),
    'Phase 3 kit files must be traced as procedural_toolkit'
  );
  assert.ok(
    toolkitRecords.some((r) => r.path === 'scripts/core/audio_kit.gd'),
    'Audio kit must be traced'
  );

  const projDir = writeFilesToTempProject('hg-phase3-arena-', files);
  try {
    const verification = runGodotVerification(projDir);
    assert.ok(
      verification.status === 'ok' || verification.status === 'ok_with_warnings',
      `Godot verification failed (${verification.stage}): ${verification.errors.join(' | ')} / ${verification.detail}`
    );
    assert.equal(verification.playtestStatus, 'passed');
    assert.ok((verification.stages?.playtestChecks?.length ?? 0) >= 8);
    // El unico warning tolerado es la fuga conocida del servidor de audio de Godot
    // headless al salir (StringNames internos del motor de audio), ya documentada en
    // el registro de capacidades del proyecto; cualquier otro warning es un defecto.
    for (const w of verification.warnings) {
      assert.match(w, /ObjectDB instances leaked/i, `Unexpected Godot warning: ${w}`);
    }

    const visual = evaluateProjectVisuals(projDir);
    assert.equal(
      visual.status,
      'passed',
      `Visual evaluation unexpected '${visual.status}': defects=${visual.defects.join('; ')} warnings=${visual.warnings.join('; ')}`
    );
    assert.ok(visual.score >= 85, `Expected visual score >= 85, got ${visual.score}`);
    assert.equal(visual.telemetry?.floatingEntityCount, 0, `Floating entities: ${visual.telemetry?.floatingEntities.join(', ')}`);
    assert.equal(visual.telemetry?.magentaWashDetected, false);
  } finally {
    fs.rmSync(projDir, { recursive: true, force: true });
  }
});

