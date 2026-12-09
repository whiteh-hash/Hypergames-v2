import type { GameDesignBible } from './types.ts';

export type GameplayModuleId =
  | 'physics_kit'
  | 'input_kit'
  | 'audio_kit'
  | 'save_kit'
  | 'npc_kit';

export interface GameplaySystemsModule {
  id: GameplayModuleId;
  path: string;
  className: string;
  description: string;
  code: string;
}

const PHYSICS_KIT_GD = `class_name HGPhysicsKit
extends RefCounted

## Phase 3 gameplay physics helpers:
## - Coyote time + jump buffering via a serializable Dictionary state
## - Gravity with accelerated-fall clamp (anti-tunneling) and smooth acceleration
## - Ground raycast probe and reusable pickup Area3D builder

static func new_jump_state(coyote_time: float = 0.14, buffer_time: float = 0.12) -> Dictionary:
	return {
		"coyote_timer": 0.0,
		"buffer_timer": 0.0,
		"coyote_window": coyote_time,
		"buffer_window": buffer_time,
		"was_on_floor": true,
		"jumps_used": 0,
	}

static func update_jump_state(state: Dictionary, delta: float, on_floor: bool, jump_pressed: bool) -> bool:
	if jump_pressed:
		state["buffer_timer"] = state["buffer_window"]
	else:
		state["buffer_timer"] = maxf(0.0, float(state["buffer_timer"]) - delta)
	if on_floor:
		state["coyote_timer"] = state["coyote_window"]
		state["jumps_used"] = 0
		state["was_on_floor"] = true
	else:
		if state["was_on_floor"]:
			state["was_on_floor"] = false
		state["coyote_timer"] = maxf(0.0, float(state["coyote_timer"]) - delta)
	if float(state["buffer_timer"]) > 0.0 and float(state["coyote_timer"]) > 0.0:
		state["buffer_timer"] = 0.0
		state["coyote_timer"] = 0.0
		state["jumps_used"] = int(state["jumps_used"]) + 1
		return true
	return false

static func apply_gravity(
	velocity: Vector3,
	delta: float,
	gravity: float = 18.0,
	fall_multiplier: float = 1.45,
	max_fall_speed: float = 26.0
) -> Vector3:
	var mult := 1.0
	if velocity.y < 0.0:
		mult = fall_multiplier
	elif velocity.y > 0.0:
		mult = 0.92
	velocity.y = velocity.y - gravity * mult * delta
	velocity.y = maxf(velocity.y, -max_fall_speed)
	return velocity

static func compute_move_direction(input_vec: Vector2, yaw: float, speed: float) -> Vector3:
	var flat := Vector3(input_vec.x, 0.0, input_vec.y)
	if flat.length_squared() < 0.0004:
		return Vector3.ZERO
	var dir := Basis(Vector3.UP, yaw) * flat
	return dir.normalized() * speed

static func smooth_accel(current: Vector3, target: Vector3, delta: float, accel: float = 12.0) -> Vector3:
	var t := clampf(accel * delta, 0.0, 1.0)
	return current.lerp(target, t)

static func create_ground_probe(parent: Node3D, from_y: float = 0.4, length: float = 1.2) -> RayCast3D:
	var ray := RayCast3D.new()
	ray.name = "GroundProbe"
	ray.position = Vector3(0.0, from_y, 0.0)
	ray.target_position = Vector3(0.0, -length, 0.0)
	ray.enabled = true
	parent.add_child(ray)
	return ray

static func create_pickup_area(
	parent: Node3D,
	pickup_name: String,
	position: Vector3,
	radius: float = 1.1,
	pickup_color: Color = Color(0.98, 0.82, 0.24)
) -> Area3D:
	var area := Area3D.new()
	area.name = pickup_name
	area.monitoring = true
	area.position = position
	var col := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = radius
	col.shape = sphere
	area.add_child(col)
	var mesh_inst := MeshInstance3D.new()
	mesh_inst.name = "OrbVisual"
	var mesh := SphereMesh.new()
	mesh.radius = radius * 0.42
	mesh.height = radius * 0.84
	mesh.radial_segments = 16
	mesh.rings = 8
	mesh_inst.mesh = mesh
	var mat := StandardMaterial3D.new()
	mat.albedo_color = pickup_color
	mat.emission_enabled = true
	mat.emission = pickup_color * 0.55
	mat.emission_energy_multiplier = 1.2
	mat.metallic = 0.2
	mat.roughness = 0.25
	mesh_inst.material_override = mat
	area.add_child(mesh_inst)
	parent.add_child(area)
	return area
`;

const INPUT_KIT_GD = `class_name HGInputKit
extends RefCounted

## Phase 3 adaptive input kit:
## - Guarantees every gameplay action exists in InputMap (keyboard + joypad fallbacks)
## - Bridges UI/touch buttons into real Input actions so there are NO dead controls
## - Safe movement vector reading when actions may be missing

const DEFAULT_KEYBOARD_ACTIONS := {
	"move_forward": KEY_W,
	"move_back": KEY_S,
	"move_left": KEY_A,
	"move_right": KEY_D,
	"jump": KEY_SPACE,
	"interact": KEY_E,
	"attack": KEY_F,
	"pause": KEY_ESCAPE,
	"restart": KEY_R,
}

const OPTIONAL_JOYPAD_ACTIONS := {
	"jump": JOY_BUTTON_A,
	"interact": JOY_BUTTON_B,
	"attack": JOY_BUTTON_X,
	"pause": JOY_BUTTON_START,
}

static func ensure_action(action: String) -> bool:
	var existed := InputMap.has_action(action)
	if not existed:
		InputMap.add_action(action)
		InputMap.action_set_deadzone(action, 0.2)
	return existed

static func ensure_key_binding(action: String, keycode: Key) -> void:
	if not InputMap.has_action(action):
		ensure_action(action)
	var ev := InputEventKey.new()
	ev.physical_keycode = keycode
	InputMap.action_add_event(action, ev)

static func ensure_default_actions() -> void:
	for action in DEFAULT_KEYBOARD_ACTIONS.keys():
		ensure_key_binding(String(action), DEFAULT_KEYBOARD_ACTIONS[action])

static func ensure_move_axis_bindings() -> void:
	var pairs := [
		["move_left", JOY_AXIS_LEFT_X, -1.0],
		["move_right", JOY_AXIS_LEFT_X, 1.0],
		["move_forward", JOY_AXIS_LEFT_Y, -1.0],
		["move_back", JOY_AXIS_LEFT_Y, 1.0],
	]
	for pair in pairs:
		if not InputMap.has_action(String(pair[0])):
			ensure_action(String(pair[0]))
		var ev := InputEventJoypadMotion.new()
		ev.axis = pair[1]
		ev.axis_value = pair[2]
		InputMap.action_add_event(String(pair[0]), ev)

static func ensure_joy_button_bindings() -> void:
	for action in OPTIONAL_JOYPAD_ACTIONS.keys():
		if not InputMap.has_action(String(action)):
			ensure_action(String(action))
		var btn := InputEventJoypadButton.new()
		btn.button_index = OPTIONAL_JOYPAD_ACTIONS[action]
		InputMap.action_add_event(String(action), btn)

static func get_move_vector() -> Vector2:
	for action in ["move_left", "move_right", "move_forward", "move_back"]:
		if not InputMap.has_action(action):
			return Vector2.ZERO
	return Input.get_vector("move_left", "move_right", "move_forward", "move_back")

static func is_action_active(action: String) -> bool:
	if not InputMap.has_action(action):
		return false
	return Input.is_action_pressed(action)

static func bind_touch_button(button: TouchScreenButton, action: String) -> bool:
	if button == null:
		return false
	ensure_action(action)
	button.action = action
	button.passby_press = false
	return true

static func bind_ui_button(button: Button, action: String) -> bool:
	if button == null:
		return false
	ensure_action(action)
	button.button_down.connect(func() -> void: Input.action_press(action))
	button.button_up.connect(func() -> void: Input.action_release(action))
	return true
`;

const AUDIO_KIT_GD = `class_name HGAudioKit
extends RefCounted

## Phase 3 procedural SFX synthesizer: generates PCM16 AudioStreamWAV fully in
## memory (no external audio files, deterministic seeds, headless-safe), with
## attack-decay envelopes, footstep pacing and a looping ambient pad builder.

const SAMPLE_RATE := 22050

static func _tone(
	duration: float,
	freq_start: float,
	freq_end: float,
	kind: String,
	volume: float,
	rng: RandomNumberGenerator
) -> PackedByteArray:
	var frames := int(maxf(1.0, duration * SAMPLE_RATE))
	var data := PackedByteArray()
	data.resize(frames * 2)
	for i in range(frames):
		var t := float(i) / float(SAMPLE_RATE)
		var k := float(i) / float(frames)
		var freq := lerpf(freq_start, freq_end, k)
		var phase := t * freq
		var s := 0.0
		if kind == "square":
			s = 1.0 if fposmod(phase, 1.0) < 0.5 else -1.0
		elif kind == "triangle":
			s = 2.0 * absf(2.0 * fposmod(phase, 1.0) - 1.0) - 1.0
		elif kind == "noise":
			s = rng.randf_range(-1.0, 1.0)
		else:
			s = sin(phase * TAU)
		var attack := minf(1.0, k / 0.02)
		var env := pow(1.0 - k, 1.6) * attack
		var amp := clampf(s * env * volume, -1.0, 1.0)
		data.encode_s16(i * 2, int(amp * 32767.0))
	return data

static func build_sfx(sfx_id: String, volume: float = 0.5) -> AudioStreamWAV:
	var rng := RandomNumberGenerator.new()
	rng.seed = 1337 + abs(sfx_id.hash())
	var pcm := PackedByteArray()
	match sfx_id:
		"footstep":
			pcm = _tone(0.09, 420.0, 180.0, "noise", volume * 0.55, rng)
		"jump":
			pcm = _tone(0.16, 240.0, 520.0, "square", volume * 0.5, rng)
		"land":
			pcm = _tone(0.12, 160.0, 60.0, "sine", volume * 0.8, rng)
		"pickup":
			pcm = _tone(0.09, 660.0, 660.0, "sine", volume, rng)
			pcm = pcm + _tone(0.12, 990.0, 990.0, "sine", volume, rng)
		"hurt":
			pcm = _tone(0.18, 320.0, 110.0, "triangle", volume * 0.7, rng)
		"victory":
			pcm = _tone(0.10, 523.0, 523.0, "sine", volume, rng)
			pcm = pcm + _tone(0.10, 659.0, 659.0, "sine", volume, rng)
			pcm = pcm + _tone(0.22, 784.0, 784.0, "sine", volume, rng)
		"ui_click":
			pcm = _tone(0.05, 880.0, 660.0, "square", volume * 0.4, rng)
		_:
			pcm = _tone(0.10, 440.0, 330.0, "sine", volume, rng)
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = SAMPLE_RATE
	stream.stereo = false
	stream.data = pcm
	return stream

static func make_player(sfx_id: String, volume_db: float = -6.0) -> AudioStreamPlayer:
	var player := AudioStreamPlayer.new()
	player.name = "SFX_" + sfx_id.to_pascal_case()
	player.stream = build_sfx(sfx_id)
	player.volume_db = volume_db
	return player

static func build_ambient_pad(base_freq: float = 110.0, duration: float = 4.0, volume: float = 0.18) -> AudioStreamWAV:
	var frames := int(duration * SAMPLE_RATE)
	var data := PackedByteArray()
	data.resize(frames * 2)
	var partials := [[1.0, 1.0], [1.5, 0.35], [2.0, 0.22]]
	for i in range(frames):
		var t := float(i) / float(SAMPLE_RATE)
		var swell := 0.75 + 0.25 * sin(t * TAU / duration)
		var s := 0.0
		for p in partials:
			s += sin(t * base_freq * float(p[0]) * TAU) * float(p[1])
		var amp := clampf(s * swell * volume, -1.0, 1.0)
		data.encode_s16(i * 2, int(amp * 32767.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = SAMPLE_RATE
	stream.stereo = false
	stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
	stream.loop_begin = 0
	stream.loop_end = frames
	stream.data = data
	return stream

static func make_ambient_player(base_freq: float = 110.0, volume_db: float = -14.0) -> AudioStreamPlayer:
	var player := AudioStreamPlayer.new()
	player.name = "AmbientPad"
	player.stream = build_ambient_pad(base_freq)
	player.volume_db = volume_db
	player.autoplay = false
	return player

static func play_footstep(
	player: AudioStreamPlayer,
	state: Dictionary,
	delta: float,
	body: CharacterBody3D,
	speed_threshold: float = 2.2,
	interval: float = 0.42
) -> void:
	state["timer"] = maxf(0.0, float(state.get("timer", 0.0)) - delta)
	if body == null or not body.is_on_floor():
		return
	var horizontal := Vector2(body.velocity.x, body.velocity.z).length()
	if horizontal < speed_threshold:
		return
	if float(state["timer"]) <= 0.0:
		state["timer"] = interval
		player.play()
`;

const SAVE_KIT_GD = `class_name HGSaveKit
extends RefCounted

## Phase 3 persistence kit: versioned JSON save slots under user://savegames with
## checksum validation, a forward migration hook and payload sanitization.
## NEVER write save data to res:// (read-only on Android); always use user://.

const SCHEMA_VERSION := 1
const SAVE_DIR := "user://savegames"

static func ensure_save_dir() -> bool:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	return DirAccess.dir_exists_absolute(SAVE_DIR)

static func _slot_path(slot: int) -> String:
	return SAVE_DIR + "/slot_" + str(slot) + ".json"

static func _checksum(text: String) -> int:
	var total := 0
	for i in range(text.length()):
		total = (total + int(text.unicode_at(i))) % 2147483647
	return total

static func sanitize_payload(payload: Dictionary, allowed_keys: Array = []) -> Dictionary:
	if allowed_keys.is_empty():
		return payload.duplicate(true)
	var clean := {}
	for key in allowed_keys:
		if payload.has(key):
			clean[key] = payload[key]
	return clean

static func save_slot(slot: int, payload: Dictionary) -> Dictionary:
	if not ensure_save_dir():
		return {"ok": false, "error": "save directory unavailable", "path": _slot_path(slot)}
	var body_text := JSON.stringify({"schema_version": SCHEMA_VERSION, "data": payload})
	var record := {"checksum": _checksum(body_text), "body_text": body_text}
	var f := FileAccess.open(_slot_path(slot), FileAccess.WRITE)
	if f == null:
		return {"ok": false, "error": "open failed", "path": _slot_path(slot)}
	f.store_string(JSON.stringify(record))
	f.close()
	return {"ok": true, "path": _slot_path(slot), "error": ""}

static func load_slot(slot: int) -> Dictionary:
	var path := _slot_path(slot)
	if not FileAccess.file_exists(path):
		return {"ok": false, "data": {}, "error": "slot not found"}
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return {"ok": false, "data": {}, "error": "open failed"}
	var raw := f.get_as_text()
	f.close()
	var parsed = JSON.parse_string(raw)
	if typeof(parsed) != TYPE_DICTIONARY:
		return {"ok": false, "data": {}, "error": "corrupted save record"}
	var record: Dictionary = parsed
	var body_text := String(record.get("body_text", ""))
	if record.has("checksum") and int(record["checksum"]) != _checksum(body_text):
		return {"ok": false, "data": {}, "error": "checksum mismatch"}
	var body = JSON.parse_string(body_text)
	if typeof(body) != TYPE_DICTIONARY:
		return {"ok": false, "data": {}, "error": "corrupted save body"}
	var schema := int(body.get("schema_version", 0))
	var data = body.get("data", {})
	while schema < SCHEMA_VERSION:
		data = _migrate(data, schema)
		schema += 1
	return {"ok": true, "data": data, "error": ""}

static func _migrate(data, from_version: int):
	var out = data
	if typeof(out) != TYPE_DICTIONARY:
		out = {}
	if from_version < 1 and not out.has("orbs_collected"):
		out["orbs_collected"] = 0
	return out

static func list_slots() -> Array:
	var slots := []
	if not DirAccess.dir_exists_absolute(SAVE_DIR):
		return slots
	var dir := DirAccess.open(SAVE_DIR)
	if dir == null:
		return slots
	dir.list_dir_begin()
	var fname := dir.get_next()
	while fname != "":
		if not dir.current_is_dir() and fname.begins_with("slot_") and fname.ends_with(".json"):
			slots.append(fname)
		fname = dir.get_next()
	dir.list_dir_end()
	return slots

static func delete_slot(slot: int) -> bool:
	var path := _slot_path(slot)
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(path)
		return true
	return false

static func make_autosave_timer(interval: float = 20.0) -> Timer:
	var timer := Timer.new()
	timer.name = "AutosaveTimer"
	timer.wait_time = interval
	timer.autostart = true
	timer.one_shot = false
	return timer
`;

const NPC_KIT_GD = `class_name HGNpcKit
extends RefCounted

## Phase 3 NPC behavior kit: reusable state machine, patrol waypoints, sight
## perception (range + FOV + line-of-sight raycast), steering and health state.
## Enemies built with this kit always have explicit states: patrol/chase/return.

static func make_state_machine(initial: String, valid_states: Array) -> Dictionary:
	var seen := {}
	for s in valid_states:
		seen[String(s)] = true
	return {
		"current": String(initial),
		"previous": String(initial),
		"time_in_state": 0.0,
		"valid": seen,
		"transitions": 0,
	}

static func tick_state(state: Dictionary, delta: float) -> void:
	state["time_in_state"] = float(state.get("time_in_state", 0.0)) + delta

static func transition(state: Dictionary, next: String) -> bool:
	if String(next) == String(state["current"]):
		return false
	if not state["valid"].has(String(next)):
		return false
	state["previous"] = String(state["current"])
	state["current"] = String(next)
	state["time_in_state"] = 0.0
	state["transitions"] = int(state.get("transitions", 0)) + 1
	return true

static func build_patrol_points(center: Vector3, radius: float, count: int, seed_val: int = 5) -> PackedVector3Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var points := PackedVector3Array()
	for i in range(maxi(1, count)):
		var ang := TAU * float(i) / float(count) + rng.randf_range(-0.25, 0.25)
		var r := radius * rng.randf_range(0.7, 1.0)
		points.append(center + Vector3(cos(ang) * r, 0.0, sin(ang) * r))
	return points

static func build_nav_agent(parent: Node3D, radius: float = 0.5, height: float = 1.6) -> NavigationAgent3D:
	var agent := NavigationAgent3D.new()
	agent.name = "NavAgent"
	agent.radius = radius
	agent.height = height
	agent.avoidance_enabled = false
	agent.path_desired_distance = 0.6
	agent.target_desired_distance = 0.8
	parent.add_child(agent)
	return agent

static func can_see_target(body: Node3D, target: Node3D, sight_range: float = 9.0, fov_deg: float = 130.0) -> bool:
	if body == null or target == null:
		return false
	var to_target := target.global_position - body.global_position
	var flat := Vector2(to_target.x, to_target.z)
	if flat.length() > sight_range:
		return false
	var forward := -body.global_transform.basis.z
	var fwd2 := Vector2(forward.x, forward.z)
	if fwd2.length() > 0.01 and flat.length() > 0.01:
		var cos_ang := fwd2.normalized().dot(flat.normalized())
		if rad_to_deg(acos(clampf(cos_ang, -1.0, 1.0))) > fov_deg * 0.5:
			return false
	var space := body.get_world_3d().direct_space_state
	if space == null:
		return true
	var from := body.global_position + Vector3(0.0, 0.6, 0.0)
	var to := target.global_position + Vector3(0.0, 0.6, 0.0)
	var exclude: Array[RID] = [body.get_rid()]
	if target is CollisionObject3D:
		exclude.append(target.get_rid())
	var query := PhysicsRayQueryParameters3D.create(from, to)
	query.exclude = exclude
	var hit := space.intersect_ray(query)
	return hit.is_empty()

static func steer_towards(current_position: Vector3, target_position: Vector3, speed: float) -> Vector3:
	var to_target := target_position - current_position
	var flat := Vector3(to_target.x, 0.0, to_target.z)
	if flat.length() < 0.05:
		return Vector3.ZERO
	return flat.normalized() * speed

static func new_health_state(max_health: float = 3.0, invuln_time: float = 0.8) -> Dictionary:
	return {
		"health": max_health,
		"max_health": max_health,
		"invuln_timer": 0.0,
		"invuln_time": invuln_time,
		"dead": false,
	}

static func apply_damage(state: Dictionary, damage: float, delta: float) -> Dictionary:
	state["invuln_timer"] = maxf(0.0, float(state.get("invuln_timer", 0.0)) - delta)
	if bool(state.get("dead", false)):
		return state
	if float(state.get("invuln_timer", 0.0)) > 0.0:
		return state
	state["health"] = float(state["health"]) - damage
	state["invuln_timer"] = float(state.get("invuln_time", 0.8))
	if float(state["health"]) <= 0.0:
		state["dead"] = true
	return state

static func build_enemy_body(enemy_name: String, body_color: Color, radius: float = 0.45, height: float = 1.5) -> CharacterBody3D:
	var body := CharacterBody3D.new()
	body.name = enemy_name
	var col := CollisionShape3D.new()
	col.name = "CollisionShape3D"
	var capsule := CapsuleShape3D.new()
	capsule.radius = radius
	capsule.height = height
	col.shape = capsule
	col.position = Vector3(0.0, height * 0.5, 0.0)
	body.add_child(col)
	var mesh_inst := MeshInstance3D.new()
	mesh_inst.name = "BodyMesh"
	var mesh := CapsuleMesh.new()
	mesh.radius = radius * 0.86
	mesh.height = height * 0.92
	mesh_inst.mesh = mesh
	mesh_inst.position = Vector3(0.0, height * 0.5, 0.0)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = body_color
	mat.roughness = 0.62
	mesh_inst.material_override = mat
	body.add_child(mesh_inst)
	var eye := MeshInstance3D.new()
	var eye_mesh := SphereMesh.new()
	eye_mesh.radius = 0.09
	eye_mesh.height = 0.18
	eye_mesh.radial_segments = 8
	eye_mesh.rings = 4
	eye.mesh = eye_mesh
	eye.name = "EyeGlow"
	eye.position = Vector3(0.0, height * 0.82, -radius * 0.62)
	var eye_mat := StandardMaterial3D.new()
	eye_mat.albedo_color = Color(1.0, 0.36, 0.16)
	eye_mat.emission_enabled = true
	eye_mat.emission = Color(1.0, 0.28, 0.1)
	eye_mat.emission_energy_multiplier = 1.6
	eye.material_override = eye_mat
	body.add_child(eye)
	return body
`;

export const GAMEPLAY_MODULES: GameplaySystemsModule[] = [
  {
    id: 'physics_kit',
    path: 'scripts/core/physics_kit.gd',
    className: 'HGPhysicsKit',
    description:
      'Coyote time + jump-buffer jump state, gravity with accelerated-fall clamp, smooth acceleration, ground probe raycast and pickup Area3D builder.',
    code: PHYSICS_KIT_GD,
  },
  {
    id: 'input_kit',
    path: 'scripts/core/input_kit.gd',
    className: 'HGInputKit',
    description:
      'Guaranteed InputMap actions (keyboard + joypad + axes), safe move vector, and UI/touch button bridging into real Input actions (no dead controls).',
    code: INPUT_KIT_GD,
  },
  {
    id: 'audio_kit',
    path: 'scripts/core/audio_kit.gd',
    className: 'HGAudioKit',
    description:
      'In-memory procedural PCM16 AudioStreamWAV SFX (footstep/jump/land/pickup/hurt/victory/ui_click), footstep pacing and looping ambient pad builder.',
    code: AUDIO_KIT_GD,
  },
  {
    id: 'save_kit',
    path: 'scripts/core/save_kit.gd',
    className: 'HGSaveKit',
    description:
      'Versioned JSON save slots under user://savegames with checksum validation, migration hook, payload sanitization and autosave timer builder.',
    code: SAVE_KIT_GD,
  },
  {
    id: 'npc_kit',
    path: 'scripts/core/npc_kit.gd',
    className: 'HGNpcKit',
    description:
      'NPC/enemy state machine (patrol/chase/return), patrol waypoints, FOV+line-of-sight perception raycast, steering, health state and enemy body builder.',
    code: NPC_KIT_GD,
  },
];

export function selectGameplayModulesForPrompt(
  prompt: string,
  is3D: boolean,
  bible?: GameDesignBible | null
): GameplaySystemsModule[] {
  const text =
    `${prompt} ${bible?.gameplay?.coreLoop || ''} ${bible?.gameplay?.winCondition || ''} ${
      bible?.cohesion?.obstaclesAndEnemies?.join(' ') || ''
    } ${bible?.cohesion?.collectiblesAndObjectives?.join(' ') || ''}`.toLowerCase();
  const selected = new Set<GameplayModuleId>(['input_kit']);
  if (is3D) {
    selected.add('physics_kit');
    selected.add('audio_kit');
  }
  if (/(sonido|audio|m[uú]sica|sound|music|sfx|efectos)/.test(text)) {
    selected.add('audio_kit');
  }
  if (
    /(enemigo|enemigos|enemy|npc|golem|drone|guardia|guard|monster|monstruo|zombie|criatura|creature|lobo|wolf|bandit|persecuci|chase|combate|combat|batalla|battle)/.test(
      text
    )
  ) {
    selected.add('npc_kit');
  }
  if (
    /(guardar|guardado|save|checkpoint|progreso|persist|inventario|inventory|coleccion|collect|survival|supervivencia|monedas|coins|orbes|objetivos)/.test(
      text
    )
  ) {
    selected.add('save_kit');
  }
  return GAMEPLAY_MODULES.filter((m) => selected.has(m.id));
}
