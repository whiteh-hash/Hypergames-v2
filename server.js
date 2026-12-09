// server.ts
import "dotenv/config";
import crypto3 from "node:crypto";
import fs11 from "node:fs";
import path11 from "node:path";
import express from "express";

// server/apkBridge.ts
import { spawnSync as spawnSync3 } from "node:child_process";
import fs4 from "node:fs";
import path4 from "node:path";

// server/godotValidator.ts
import { execFileSync as execFileSync2, spawnSync as spawnSync2 } from "node:child_process";
import fs2 from "node:fs";
import os2 from "node:os";
import path2 from "node:path";

// server/proceduralToolkit.ts
var PROCEDURAL_PBR_GD = `class_name HGProceduralPBR
extends RefCounted

## Generates synchronous PBR ImageTexture sets (albedo, Sobel normal, roughness)
## without external files or threaded NoiseTexture2D headless delays.

static func make_noise(seed_val: int, freq: float = 0.06, octaves: int = 4) -> FastNoiseLite:
	var fn := FastNoiseLite.new()
	fn.seed = seed_val
	fn.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	fn.frequency = freq
	fn.fractal_type = FastNoiseLite.FRACTAL_FBM
	fn.fractal_octaves = octaves
	return fn

static func build_pbr_texture_set(
	preset: String,
	seed_val: int = 101,
	size: int = 128,
	base_tint: Color = Color(1, 1, 1, 1)
) -> Dictionary:
	var fn := make_noise(seed_val, 0.08 if preset != "bark" else 0.14, 4)
	var heights := PackedFloat32Array()
	heights.resize(size * size)

	var albedo_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
	var rough_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)

	for y in range(size):
		for x in range(size):
			var nx := float(x)
			var ny := float(y)
			var n := 0.0
			if preset == "bark":
				# Vertical furrowed ridges + micro knots
				n = fn.get_noise_2d(nx * 2.4, ny * 0.35) * 0.65 + sin(nx * 0.45 + fn.get_noise_2d(nx, ny) * 2.2) * 0.25
			elif preset == "grass":
				n = fn.get_noise_2d(nx * 1.4, ny * 1.4) * 0.6 + fn.get_noise_2d(nx * 4.2, ny * 4.2) * 0.3
			elif preset == "stone":
				n = abs(fn.get_noise_2d(nx * 1.2, ny * 1.2)) * 0.7 + fn.get_noise_2d(nx * 3.8, ny * 3.8) * 0.25
			elif preset == "wood":
				n = sin(ny * 0.48 + fn.get_noise_2d(nx * 0.35, ny * 1.5) * 3.0) * 0.4 + 0.15 * fn.get_noise_2d(nx * 2.0, ny * 2.0)
			else:
				n = fn.get_noise_2d(nx, ny)
			var h := clampf(n * 0.5 + 0.5, 0.0, 1.0)
			heights[y * size + x] = h

			var col := base_tint
			var r_val := 0.75
			if preset == "grass":
				var c_lo := Color(0.14, 0.34, 0.12) * base_tint
				var c_hi := Color(0.28, 0.54, 0.19) * base_tint
				col = c_lo.lerp(c_hi, h)
				r_val = lerpf(0.92, 0.74, h)
			elif preset == "bark":
				var b_lo := Color(0.16, 0.10, 0.06) * base_tint
				var b_hi := Color(0.36, 0.24, 0.15) * base_tint
				col = b_lo.lerp(b_hi, h)
				r_val = lerpf(0.96, 0.78, h)
			elif preset == "stone":
				var s_lo := Color(0.28, 0.30, 0.33) * base_tint
				var s_hi := Color(0.48, 0.50, 0.53) * base_tint
				col = s_lo.lerp(s_hi, h)
				r_val = lerpf(0.94, 0.72, h)
			elif preset == "wood":
				var w_lo := Color(0.30, 0.20, 0.11) * base_tint
				var w_hi := Color(0.52, 0.37, 0.22) * base_tint
				col = w_lo.lerp(w_hi, h)
				r_val = lerpf(0.84, 0.62, h)
			else:
				col = base_tint * lerpf(0.76, 1.08, h)
				r_val = lerpf(0.85, 0.45, h)

			albedo_img.set_pixel(x, y, col)
			rough_img.set_pixel(x, y, Color(r_val, r_val, r_val, 1.0))

	# Sobel gradient normal map generation
	var normal_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
	var strength := 2.4
	for y in range(size):
		var ym := (y - 1 + size) % size
		var yp := (y + 1) % size
		for x in range(size):
			var xm := (x - 1 + size) % size
			var xp := (x + 1) % size
			var dx := (heights[y * size + xp] - heights[y * size + xm]) * strength
			var dy := (heights[yp * size + x] - heights[ym * size + x]) * strength
			var nrm := Vector3(-dx, -dy, 1.0).normalized()
			normal_img.set_pixel(x, y, Color(nrm.x * 0.5 + 0.5, nrm.y * 0.5 + 0.5, nrm.z * 0.5 + 0.5, 1.0))

	return {
		"albedo": ImageTexture.create_from_image(albedo_img),
		"normal": ImageTexture.create_from_image(normal_img),
		"roughness": ImageTexture.create_from_image(rough_img),
	}

static func make_pbr_material(
	preset: String,
	seed_val: int = 101,
	uv_scale: Vector3 = Vector3(4.0, 4.0, 4.0),
	base_tint: Color = Color(1, 1, 1, 1),
	metallic: float = 0.0
) -> StandardMaterial3D:
	var maps := build_pbr_texture_set(preset, seed_val, 128, base_tint)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = maps["albedo"]
	mat.normal_enabled = true
	mat.normal_texture = maps["normal"]
	mat.normal_scale = 0.85
	mat.roughness_texture = maps["roughness"]
	mat.roughness = 0.95
	mat.metallic = metallic
	mat.uv1_scale = uv_scale
	mat.uv1_triplanar = (preset == "stone" or preset == "grass")
	return mat
`;
var BIOME_WORLD_BUILDER_GD = `class_name HGBiomeWorldBuilder
extends RefCounted

## Autonomous procedural 3D world generator:
## - Sculpted FastNoiseLite + SurfaceTool heightfield terrain with river channel & collision
## - Multi-species organic varied trees (tapered trunks, branches, asymmetric foliage clusters)
## - Dense MultiMeshInstance3D grass tufts anchored strictly to height_at(x, z)

static func height_at(noise: FastNoiseLite, x: float, z: float, amplitude: float = 5.5, river_width: float = 4.2) -> float:
	var h := noise.get_noise_2d(x, z) * amplitude
	# Gentle rolling hills + outer mountain rim
	var radial := Vector2(x, z).length()
	if radial > 26.0:
		h += pow((radial - 26.0) * 0.16, 1.45)
	# Carve smooth meandering riverbed along X curve
	var river_center_x := sin(z * 0.085) * 6.5
	var dist_river := absf(x - river_center_x)
	if dist_river < river_width * 2.1:
		var t := clampf(1.0 - dist_river / (river_width * 2.1), 0.0, 1.0)
		h = lerpf(h, -1.65, t * t * (3.0 - 2.0 * t))
	return h

static func slope_normal_at(noise: FastNoiseLite, x: float, z: float, amplitude: float = 5.5) -> Vector3:
	var eps := 0.5
	var hL := height_at(noise, x - eps, z, amplitude)
	var hR := height_at(noise, x + eps, z, amplitude)
	var hD := height_at(noise, x, z - eps, amplitude)
	var hU := height_at(noise, x, z + eps, amplitude)
	return Vector3(hL - hR, 2.0 * eps, hD - hU).normalized()

static func build_terrain(
	parent: Node3D,
	seed_val: int = 42,
	world_size: float = 84.0,
	segments: int = 56,
	amplitude: float = 5.5,
	material: Material = null
) -> Dictionary:
	var noise := FastNoiseLite.new()
	noise.seed = seed_val
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.024
	noise.fractal_octaves = 4

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var half := world_size * 0.5
	var step := world_size / float(segments)

	for gz in range(segments):
		for gx in range(segments):
			var x0 := -half + float(gx) * step
			var x1 := x0 + step
			var z0 := -half + float(gz) * step
			var z1 := z0 + step

			var p00 := Vector3(x0, height_at(noise, x0, z0, amplitude), z0)
			var p10 := Vector3(x1, height_at(noise, x1, z0, amplitude), z0)
			var p01 := Vector3(x0, height_at(noise, x0, z1, amplitude), z1)
			var p11 := Vector3(x1, height_at(noise, x1, z1, amplitude), z1)

			var uv00 := Vector2(float(gx) / float(segments), float(gz) / float(segments))
			var uv10 := Vector2(float(gx + 1) / float(segments), float(gz) / float(segments))
			var uv01 := Vector2(float(gx) / float(segments), float(gz + 1) / float(segments))
			var uv11 := Vector2(float(gx + 1) / float(segments), float(gz + 1) / float(segments))

			for tri in [[p00, p10, p11, uv00, uv10, uv11], [p00, p11, p01, uv00, uv11, uv01]]:
				for idx in range(3):
					var pos: Vector3 = tri[idx]
					var nrm := slope_normal_at(noise, pos.x, pos.z, amplitude)
					st.set_normal(nrm)
					st.set_uv(tri[idx + 3])
					var shade := clampf(0.86 + 0.14 * nrm.y, 0.72, 1.08)
					st.set_color(Color(shade, shade, shade, 1.0))
					st.add_vertex(pos)

	var array_mesh := st.commit()
	var body := StaticBody3D.new()
	body.name = "ProceduralTerrain"
	var mesh_inst := MeshInstance3D.new()
	mesh_inst.name = "TerrainMesh"
	mesh_inst.mesh = array_mesh
	if material != null:
		mesh_inst.material_override = material
	var col := CollisionShape3D.new()
	col.name = "TerrainCollision"
	col.shape = array_mesh.create_trimesh_shape()
	body.add_child(mesh_inst)
	body.add_child(col)
	parent.add_child(body)
	return {"noise": noise, "body": body, "mesh": mesh_inst}

static func _add_limb_segment(
	st: SurfaceTool,
	p0: Vector3,
	p1: Vector3,
	r0: float,
	r1: float,
	sides: int,
	color_val: Color
) -> void:
	var axis := (p1 - p0)
	var length := axis.length()
	if length < 0.001:
		return
	var dir := axis / length
	var ref := Vector3.RIGHT if absf(dir.y) > 0.9 else Vector3.UP
	var t1 := dir.cross(ref).normalized()
	var t2 := dir.cross(t1).normalized()
	for i in range(sides):
		var a0 := TAU * float(i) / float(sides)
		var a1 := TAU * float(i + 1) / float(sides)
		var n0 := t1 * cos(a0) + t2 * sin(a0)
		var n1 := t1 * cos(a1) + t2 * sin(a1)
		var b0 := p0 + n0 * r0
		var b1 := p0 + n1 * r0
		var u0 := p1 + n0 * r1
		var u1 := p1 + n1 * r1
		for v_tri in [[b0, u0, u1, n0, n0, n1], [b0, u1, b1, n0, n1, n1]]:
			for k in range(3):
				st.set_normal(v_tri[k + 3])
				st.set_uv(Vector2(float(i) / float(sides), float(k % 2)))
				st.set_color(color_val)
				st.add_vertex(v_tri[k])

static func _add_displaced_crown(
	st: SurfaceTool,
	center: Vector3,
	radius: Vector3,
	rng: RandomNumberGenerator,
	base_col: Color
) -> void:
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 10
	sphere.rings = 6
	var arrays := sphere.get_mesh_arrays()
	var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	var displaced := PackedVector3Array()
	displaced.resize(verts.size())
	for i in range(verts.size()):
		var v := verts[i]
		var wobble := 0.84 + 0.30 * absf(sin(v.x * 3.7 + center.x) * cos(v.z * 4.1 + center.z))
		displaced[i] = center + Vector3(v.x * radius.x, v.y * radius.y, v.z * radius.z) * wobble
	for j in range(0, indices.size(), 3):
		var p0 := displaced[indices[j]]
		var p1 := displaced[indices[j + 1]]
		var p2 := displaced[indices[j + 2]]
		var face_n := (p1 - p0).cross(p2 - p0).normalized()
		var shade := clampf(0.82 + face_n.y * 0.25 + rng.randf_range(-0.04, 0.06), 0.65, 1.15)
		for p in [p0, p2, p1]:
			st.set_normal(-face_n if face_n.dot((p - center).normalized()) < 0.0 else face_n)
			st.set_uv(Vector2(clampf((p.x - center.x) * 0.2 + 0.5, 0.0, 1.0), clampf(1.0 - (p.y - center.y) / maxf(radius.y, 0.4) * 0.5, 0.0, 1.0)))
			st.set_color(base_col * shade)
			st.add_vertex(p)

static func create_varied_tree(
	tree_seed: int,
	bark_mat: Material = null,
	foliage_mat: Material = null
) -> Node3D:
	var rng := RandomNumberGenerator.new()
	rng.seed = tree_seed
	var tree_root := Node3D.new()
	tree_root.name = "OrganicTree_%d" % tree_seed

	var trunk_h := rng.randf_range(3.6, 5.8)
	var base_r := rng.randf_range(0.24, 0.38)
	var lean_x := rng.randf_range(-0.45, 0.45)
	var lean_z := rng.randf_range(-0.45, 0.45)

	var trunk_st := SurfaceTool.new()
	trunk_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var p0 := Vector3(0.0, -0.2, 0.0)
	var p1 := Vector3(lean_x * 0.4, trunk_h * 0.45, lean_z * 0.4)
	var p2 := Vector3(lean_x, trunk_h * 0.88, lean_z)
	_add_limb_segment(trunk_st, p0, p1, base_r * 1.25, base_r * 0.78, 8, Color(0.88, 0.84, 0.80))
	_add_limb_segment(trunk_st, p1, p2, base_r * 0.78, base_r * 0.42, 7, Color(0.95, 0.90, 0.86))

	var branch_tips: Array[Vector3] = [p2 + Vector3(0.0, 0.55, 0.0)]
	var branch_count := rng.randi_range(3, 5)
	for b in range(branch_count):
		var ang := TAU * float(b) / float(branch_count) + rng.randf_range(-0.35, 0.35)
		var attach_t := rng.randf_range(0.58, 0.92)
		var start_pt := p1.lerp(p2, attach_t)
		var reach := rng.randf_range(1.1, 2.0)
		var tip := start_pt + Vector3(cos(ang) * reach, rng.randf_range(0.75, 1.5), sin(ang) * reach)
		_add_limb_segment(trunk_st, start_pt, tip, base_r * 0.38, base_r * 0.14, 6, Color(0.9, 0.85, 0.8))
		branch_tips.append(tip)

	var trunk_mesh := MeshInstance3D.new()
	trunk_mesh.name = "TrunkAndBranches"
	trunk_mesh.mesh = trunk_st.commit()
	if bark_mat != null:
		trunk_mesh.material_override = bark_mat
	tree_root.add_child(trunk_mesh)

	var leaf_st := SurfaceTool.new()
	leaf_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var hue_shift := rng.randf_range(-0.04, 0.05)
	var leaf_tint := Color.from_hsv(clampf(0.30 + hue_shift, 0.22, 0.38), rng.randf_range(0.45, 0.68), rng.randf_range(0.72, 0.95))
	for tip in branch_tips:
		var rx := rng.randf_range(0.95, 1.55)
		var ry := rng.randf_range(0.72, 1.25)
		var rz := rng.randf_range(0.95, 1.55)
		_add_displaced_crown(leaf_st, tip + Vector3(0, 0.25, 0), Vector3(rx, ry, rz), rng, leaf_tint)
		if rng.randf() > 0.35:
			_add_displaced_crown(leaf_st, tip + Vector3(rng.randf_range(-0.6, 0.6), rng.randf_range(-0.2, 0.5), rng.randf_range(-0.6, 0.6)), Vector3(rx * 0.72, ry * 0.7, rz * 0.72), rng, leaf_tint * 0.92)

	var foliage_mesh := MeshInstance3D.new()
	foliage_mesh.name = "CanopyClusters"
	foliage_mesh.mesh = leaf_st.commit()
	if foliage_mat != null:
		foliage_mesh.material_override = foliage_mat
	tree_root.add_child(foliage_mesh)

	var sb := StaticBody3D.new()
	sb.name = "TrunkCollider"
	var col := CollisionShape3D.new()
	var cyl := CylinderShape3D.new()
	cyl.radius = base_r * 1.15
	cyl.height = trunk_h
	col.shape = cyl
	col.position = Vector3(lean_x * 0.5, trunk_h * 0.5, lean_z * 0.5)
	sb.add_child(col)
	tree_root.add_child(sb)
	return tree_root

static func build_grass_tuft_mesh() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for b in range(3):
		var ang := TAU * float(b) / 3.0
		var dx := cos(ang) * 0.22
		var dz := sin(ang) * 0.22
		var bend_x := -sin(ang) * 0.08
		var bend_z := cos(ang) * 0.08
		var b0 := Vector3(-dx, 0.0, -dz)
		var b1 := Vector3(dx, 0.0, dz)
		var tip := Vector3(bend_x, 0.56, bend_z)
		var nrm := Vector3(0.0, 1.0, 0.0)
		st.set_normal(nrm); st.set_uv(Vector2(0.0, 1.0)); st.set_color(Color(0.55, 0.72, 0.45)); st.add_vertex(b0)
		st.set_normal(nrm); st.set_uv(Vector2(1.0, 1.0)); st.set_color(Color(0.55, 0.72, 0.45)); st.add_vertex(b1)
		st.set_normal(nrm); st.set_uv(Vector2(0.5, 0.0)); st.set_color(Color(0.85, 1.0, 0.72)); st.add_vertex(tip)
	return st.commit()

static func scatter_grass_multimesh(
	parent: Node3D,
	noise: FastNoiseLite,
	count: int = 420,
	radius: float = 28.0,
	amplitude: float = 5.5,
	water_level: float = -0.35,
	grass_mat: Material = null,
	seed_val: int = 777
) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = build_grass_tuft_mesh()
	mm.instance_count = count

	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	var placed := 0
	var attempts := 0
	while placed < count and attempts < count * 8:
		attempts += 1
		var x := rng.randf_range(-radius, radius)
		var z := rng.randf_range(-radius, radius)
		var y := height_at(noise, x, z, amplitude)
		if y < water_level + 0.25:
			continue
		var nrm := slope_normal_at(noise, x, z, amplitude)
		if nrm.y < 0.72:
			continue
		var basis := Basis(Vector3.UP, rng.randf_range(0.0, TAU))
		var sx := rng.randf_range(0.8, 1.45)
		var sy := rng.randf_range(0.75, 1.55)
		basis = basis.scaled(Vector3(sx, sy, sx))
		mm.set_instance_transform(placed, Transform3D(basis, Vector3(x, y - 0.03, z)))
		var tint := Color.from_hsv(rng.randf_range(0.24, 0.34), rng.randf_range(0.45, 0.72), rng.randf_range(0.72, 1.0))
		mm.set_instance_color(placed, tint)
		placed += 1

	mm.visible_instance_count = placed
	var mmi := MultiMeshInstance3D.new()
	mmi.name = "MeadowGrassMultiMesh"
	mmi.multimesh = mm
	if grass_mat != null:
		mmi.material_override = grass_mat
	parent.add_child(mmi)
	return mmi
`;
var RIG_ANIMATOR_BUILDER_GD = `class_name HGRigBuilder
extends RefCounted

## Builds an articulated humanoid rig with facial detail, limb pivots, HandSocket,
## and procedural AnimationPlayer clips (idle, walk, run, jump, action).

static func _make_box_part(name: String, size: Vector3, pos: Vector3, col: Color, rough: float = 0.6) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = name
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mat.roughness = rough
	mi.material_override = mat
	return mi

static func _make_capsule_part(name: String, radius: float, height: float, pos: Vector3, col: Color, rough: float = 0.55) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = name
	var cm := CapsuleMesh.new()
	cm.radius = radius
	cm.height = height
	mi.mesh = cm
	mi.position = pos
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mat.roughness = rough
	mi.material_override = mat
	return mi

static func build_humanoid_rig(
	parent: Node3D,
	palette: Dictionary = {}
) -> Dictionary:
	var skin: Color = palette.get("skin", Color(0.91, 0.73, 0.58))
	var shirt: Color = palette.get("shirt", Color(0.20, 0.44, 0.68))
	var pants: Color = palette.get("pants", Color(0.22, 0.25, 0.30))
	var boots: Color = palette.get("boots", Color(0.24, 0.16, 0.11))
	var hair: Color = palette.get("hair", Color(0.18, 0.12, 0.08))

	var rig := Node3D.new()
	rig.name = "VisualRig"
	parent.add_child(rig)

	var hips := Node3D.new()
	hips.name = "Hips"
	hips.position = Vector3(0.0, 0.86, 0.0)
	rig.add_child(hips)

	var torso := _make_box_part("Torso", Vector3(0.46, 0.52, 0.26), Vector3(0.0, 0.28, 0.0), shirt, 0.68)
	hips.add_child(torso)
	var belt := _make_box_part("BeltTrim", Vector3(0.48, 0.08, 0.28), Vector3(0.0, -0.22, 0.0), boots, 0.50)
	torso.add_child(belt)

	var head := Node3D.new()
	head.name = "Head"
	head.position = Vector3(0.0, 0.64, 0.0)
	hips.add_child(head)
	head.add_child(_make_capsule_part("Skull", 0.18, 0.40, Vector3(0.0, 0.12, 0.0), skin, 0.58))
	head.add_child(_make_box_part("HairCrown", Vector3(0.36, 0.16, 0.36), Vector3(0.0, 0.25, -0.02), hair, 0.76))
	head.add_child(_make_box_part("EyeLeft", Vector3(0.05, 0.04, 0.04), Vector3(-0.07, 0.14, -0.17), Color(0.97, 0.98, 1.0), 0.2))
	head.add_child(_make_box_part("EyeRight", Vector3(0.05, 0.04, 0.04), Vector3(0.07, 0.14, -0.17), Color(0.97, 0.98, 1.0), 0.2))
	head.add_child(_make_box_part("PupilLeft", Vector3(0.025, 0.025, 0.02), Vector3(-0.07, 0.14, -0.19), Color(0.08, 0.12, 0.18), 0.15))
	head.add_child(_make_box_part("PupilRight", Vector3(0.025, 0.025, 0.02), Vector3(0.07, 0.14, -0.19), Color(0.08, 0.12, 0.18), 0.15))
	head.add_child(_make_box_part("Nose", Vector3(0.04, 0.05, 0.06), Vector3(0.0, 0.10, -0.19), skin * 0.92, 0.6))

	var left_arm := Node3D.new()
	left_arm.name = "LeftArm"
	left_arm.position = Vector3(-0.30, 0.48, 0.0)
	hips.add_child(left_arm)
	left_arm.add_child(_make_capsule_part("LeftSleeve", 0.08, 0.34, Vector3(0.0, -0.16, 0.0), shirt, 0.66))
	left_arm.add_child(_make_capsule_part("LeftHand", 0.065, 0.20, Vector3(0.0, -0.38, 0.0), skin, 0.56))

	var right_arm := Node3D.new()
	right_arm.name = "RightArm"
	right_arm.position = Vector3(0.30, 0.48, 0.0)
	hips.add_child(right_arm)
	right_arm.add_child(_make_capsule_part("RightSleeve", 0.08, 0.34, Vector3(0.0, -0.16, 0.0), shirt, 0.66))
	right_arm.add_child(_make_capsule_part("RightHand", 0.065, 0.20, Vector3(0.0, -0.38, 0.0), skin, 0.56))

	var hand_socket := Node3D.new()
	hand_socket.name = "HandSocket"
	hand_socket.position = Vector3(0.0, -0.44, -0.08)
	right_arm.add_child(hand_socket)

	var left_leg := Node3D.new()
	left_leg.name = "LeftLeg"
	left_leg.position = Vector3(-0.13, 0.0, 0.0)
	hips.add_child(left_leg)
	left_leg.add_child(_make_capsule_part("LeftTrouser", 0.095, 0.50, Vector3(0.0, -0.26, 0.0), pants, 0.72))
	left_leg.add_child(_make_box_part("LeftBoot", Vector3(0.16, 0.14, 0.26), Vector3(0.0, -0.78, -0.04), boots, 0.55))

	var right_leg := Node3D.new()
	right_leg.name = "RightLeg"
	right_leg.position = Vector3(0.13, 0.0, 0.0)
	hips.add_child(right_leg)
	right_leg.add_child(_make_capsule_part("RightTrouser", 0.095, 0.50, Vector3(0.0, -0.26, 0.0), pants, 0.72))
	right_leg.add_child(_make_box_part("RightBoot", Vector3(0.16, 0.14, 0.26), Vector3(0.0, -0.78, -0.04), boots, 0.55))

	var anim := AnimationPlayer.new()
	anim.name = "AnimationPlayer"
	parent.add_child(anim)
	var lib := AnimationLibrary.new()

	# Idle breathing animation
	var idle_clip := Animation.new()
	idle_clip.length = 2.0
	idle_clip.loop_mode = Animation.LOOP_LINEAR
	var tid := idle_clip.add_track(Animation.TYPE_VALUE)
	idle_clip.track_set_path(tid, NodePath("VisualRig/Hips:position:y"))
	idle_clip.track_insert_key(tid, 0.0, 0.86)
	idle_clip.track_insert_key(tid, 1.0, 0.89)
	idle_clip.track_insert_key(tid, 2.0, 0.86)
	lib.add_animation("idle", idle_clip)

	# Walk / Run opposing stride animation
	for clip_name in ["walk", "run", "jump", "action"]:
		var clip := Animation.new()
		clip.length = 0.6 if clip_name == "run" else 0.9
		clip.loop_mode = Animation.LOOP_LINEAR if clip_name in ["walk", "run"] else Animation.LOOP_NONE
		var amp := 0.72 if clip_name == "run" else (0.42 if clip_name == "walk" else 0.5)
		for spec in [
			["VisualRig/Hips/LeftLeg:rotation:x", amp],
			["VisualRig/Hips/RightLeg:rotation:x", -amp],
			["VisualRig/Hips/LeftArm:rotation:x", -amp * 0.75],
			["VisualRig/Hips/RightArm:rotation:x", amp * 0.85],
		]:
			var tr := clip.add_track(Animation.TYPE_VALUE)
			clip.track_set_path(tr, NodePath(spec[0]))
			var half_t := clip.length * 0.5
			clip.track_insert_key(tr, 0.0, float(spec[1]))
			clip.track_insert_key(tr, half_t, -float(spec[1]))
			clip.track_insert_key(tr, clip.length, float(spec[1]))
		lib.add_animation(clip_name, clip)

	anim.add_animation_library("", lib)
	anim.play("idle")
	return {"rig": rig, "hips": hips, "hand_socket": hand_socket, "animation_player": anim}
`;
var PROP_KIT_GD = `class_name HGPropKit
extends RefCounted

## Composite bottom-centered procedural 3D props:
## boulders with vertex displacement, wooden beacons/lanterns, timber logs, and bridges.

static func create_boulder(seed_val: int = 12, radius: float = 1.1, stone_mat: Material = null) -> StaticBody3D:
	var sphere := SphereMesh.new()
	sphere.radius = radius
	sphere.height = radius * 1.6
	sphere.radial_segments = 12
	sphere.rings = 8
	var arrays := sphere.get_mesh_arrays()
	var verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var fn := FastNoiseLite.new()
	fn.seed = seed_val
	fn.frequency = 1.1
	var out_v := PackedVector3Array()
	out_v.resize(verts.size())
	for i in range(verts.size()):
		var v := verts[i]
		var d := 0.78 + 0.34 * (fn.get_noise_3dv(v) * 0.5 + 0.5)
		out_v[i] = Vector3(v.x * d, maxf(-radius * 0.35, v.y * d + radius * 0.35), v.z * d)
	for j in range(0, indices.size(), 3):
		var p0 := out_v[indices[j]]
		var p1 := out_v[indices[j + 1]]
		var p2 := out_v[indices[j + 2]]
		var nrm := (p1 - p0).cross(p2 - p0).normalized()
		for p in [p0, p2, p1]:
			st.set_normal(nrm)
			st.set_uv(Vector2(p.x * 0.3 + 0.5, p.z * 0.3 + 0.5))
			st.add_vertex(p)

	var mesh := st.commit()
	var sb := StaticBody3D.new()
	sb.name = "Boulder_%d" % seed_val
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	if stone_mat != null:
		mi.material_override = stone_mat
	var col := CollisionShape3D.new()
	col.shape = mesh.create_convex_shape()
	sb.add_child(mi)
	sb.add_child(col)
	return sb

static func create_wooden_axe() -> Node3D:
	var axe := Node3D.new()
	axe.name = "WoodenAxe"
	var handle := MeshInstance3D.new()
	var h_mesh := CylinderMesh.new()
	h_mesh.top_radius = 0.025
	h_mesh.bottom_radius = 0.032
	h_mesh.height = 0.65
	handle.mesh = h_mesh
	handle.position = Vector3(0.0, 0.22, -0.05)
	handle.rotation_degrees = Vector3(45, 0, 0)
	var h_mat := StandardMaterial3D.new()
	h_mat.albedo_color = Color(0.42, 0.26, 0.14)
	h_mat.roughness = 0.78
	handle.material_override = h_mat
	axe.add_child(handle)

	var head := MeshInstance3D.new()
	var b_mesh := BoxMesh.new()
	b_mesh.size = Vector3(0.06, 0.16, 0.22)
	head.mesh = b_mesh
	head.position = Vector3(0.0, 0.42, -0.22)
	var b_mat := StandardMaterial3D.new()
	b_mat.albedo_color = Color(0.68, 0.72, 0.78)
	b_mat.metallic = 0.82
	b_mat.roughness = 0.28
	head.material_override = b_mat
	axe.add_child(head)
	return axe
`;
var PROCEDURAL_TOOLKIT_MODULES = [
  {
    id: "procedural_pbr",
    path: "scripts/core/procedural_pbr.gd",
    className: "HGProceduralPBR",
    description: "Synchronous procedural albedo, Sobel normal-map, and roughness-map ImageTexture synthesizer (grass, bark, stone, wood).",
    code: PROCEDURAL_PBR_GD
  },
  {
    id: "biome_world_builder",
    path: "scripts/core/biome_world_builder.gd",
    className: "HGBiomeWorldBuilder",
    description: "FastNoiseLite + SurfaceTool heightfield terrain with riverbed & collision, multi-branch varied organic trees, and MultiMeshInstance3D grass scatterer.",
    code: BIOME_WORLD_BUILDER_GD
  },
  {
    id: "rig_animator_builder",
    path: "scripts/core/rig_animator_builder.gd",
    className: "HGRigBuilder",
    description: "Articulated humanoid VisualRig hierarchy (eyes/pupils/nose, belt trim, arms, legs, HandSocket) + procedural AnimationPlayer clips (idle/walk/run/jump/action).",
    code: RIG_ANIMATOR_BUILDER_GD
  },
  {
    id: "prop_kit",
    path: "scripts/core/prop_kit.gd",
    className: "HGPropKit",
    description: "Composite procedural 3D props: noise-displaced boulders with convex colliders and multi-part tools like WoodenAxe.",
    code: PROP_KIT_GD
  }
];
function selectProceduralModulesForPrompt(prompt, is3D, bible) {
  if (!is3D) return [];
  const text = `${prompt} ${bible?.world?.setting || ""} ${bible?.visualStyle || ""} ${bible?.protagonist?.archetype || ""}`.toLowerCase();
  const selected = /* @__PURE__ */ new Set(["procedural_pbr", "prop_kit"]);
  if (/(forest|bosque|island|isla|terrain|terreno|river|r[ií]o|tree|árbol|arbol|grass|pasto|meadow|mountain|monta|nature|outdoor|survival|village|explorer)/.test(
    text
  )) {
    selected.add("biome_world_builder");
  }
  if (bible?.protagonist?.isHumanoid !== false) {
    selected.add("rig_animator_builder");
  }
  return PROCEDURAL_TOOLKIT_MODULES.filter((m) => selected.has(m.id));
}

// server/shaderLibrary.ts
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
function resolveGodotBinaryPath() {
  const dataDir = path.resolve(
    process.env.HIPERGAMES_DATA_DIR || path.join(process.cwd(), ".hypergames_data")
  );
  const candidates = [];
  if (process.env.HIPERGAMES_GODOT_BIN) candidates.push(process.env.HIPERGAMES_GODOT_BIN);
  candidates.push(path.join(dataDir, "bin", "godot"));
  for (const cmd of ["godot", "godot4"]) {
    try {
      const resolved = execFileSync("which", [cmd], { encoding: "utf-8" }).trim();
      if (resolved) candidates.push(resolved);
    } catch {
    }
  }
  for (const bin of candidates) {
    try {
      fs.accessSync(bin, fs.constants.X_OK);
      return bin;
    } catch {
      continue;
    }
  }
  return null;
}
var SHADER_LIBRARY = [
  {
    id: "biome_terrain_pbr",
    name: "Triplanar Slope & Height Biome Terrain",
    category: "terrain",
    shaderType: "spatial",
    version: "1.1.0",
    tags: ["terrain", "3d", "grass", "rock", "soil", "forest", "mountain", "pbr"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "medium",
    description: "Blends meadow grass, soil path, wet shoreline sand, and steep cliff rock by world height and slope normal with micro-variation and procedural roughness.",
    uniforms: [
      { name: "grass_color", type: "color", defaultValue: "vec4(0.16, 0.42, 0.14, 1.0)", description: "Primary lush meadow tint" },
      { name: "grass_alt_color", type: "color", defaultValue: "vec4(0.24, 0.50, 0.17, 1.0)", description: "Sunlit grass variation tint" },
      { name: "rock_color", type: "color", defaultValue: "vec4(0.32, 0.34, 0.37, 1.0)", description: "Exposed cliff & boulder tint" },
      { name: "soil_color", type: "color", defaultValue: "vec4(0.30, 0.22, 0.14, 1.0)", description: "Shoreline & damp earth tint" },
      { name: "water_level", type: "float", defaultValue: "0.2", range: [-20, 20], description: "Height below which wet shoreline dirt blends in" },
      { name: "cliff_slope_threshold", type: "float", defaultValue: "0.68", range: [0.1, 0.98], description: "Normal.y cutoff for rock cliffs" },
      { name: "detail_scale", type: "float", defaultValue: "0.35", range: [0.05, 4], description: "Procedural micro-noise scale" }
    ],
    presets: {
      natural_pbr: {
        grass_color: "vec4(0.16, 0.42, 0.14, 1.0)",
        grass_alt_color: "vec4(0.25, 0.52, 0.18, 1.0)",
        rock_color: "vec4(0.34, 0.35, 0.38, 1.0)"
      },
      stylized_indie: {
        grass_color: "vec4(0.18, 0.56, 0.22, 1.0)",
        grass_alt_color: "vec4(0.36, 0.68, 0.24, 1.0)",
        rock_color: "vec4(0.38, 0.40, 0.48, 1.0)"
      },
      twilight_mood: {
        grass_color: "vec4(0.11, 0.27, 0.16, 1.0)",
        grass_alt_color: "vec4(0.16, 0.35, 0.21, 1.0)",
        rock_color: "vec4(0.23, 0.25, 0.31, 1.0)"
      }
    },
    code: `shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform vec4 grass_color : source_color = vec4(0.16, 0.42, 0.14, 1.0);
uniform vec4 grass_alt_color : source_color = vec4(0.24, 0.50, 0.17, 1.0);
uniform vec4 rock_color : source_color = vec4(0.32, 0.34, 0.37, 1.0);
uniform vec4 soil_color : source_color = vec4(0.30, 0.22, 0.14, 1.0);
uniform float water_level : hint_range(-20.0, 20.0) = 0.2;
uniform float cliff_slope_threshold : hint_range(0.1, 0.98) = 0.68;
uniform float detail_scale : hint_range(0.05, 4.0) = 0.35;

varying vec3 v_world_pos;
varying vec3 v_world_normal;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float value_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	float n1 = value_noise(v_world_pos.xz * detail_scale);
	float n2 = value_noise(v_world_pos.xz * detail_scale * 4.3 + vec2(7.1, 3.4));
	float macro = n1 * 0.65 + n2 * 0.35;

	vec3 grass = mix(grass_color.rgb, grass_alt_color.rgb, smoothstep(0.25, 0.78, macro));
	float shore_blend = 1.0 - smoothstep(water_level - 0.35, water_level + 1.15, v_world_pos.y + (n1 - 0.5) * 0.45);
	vec3 ground = mix(grass, soil_color.rgb, clamp(shore_blend, 0.0, 1.0));

	float slope = clamp(v_world_normal.y, 0.0, 1.0);
	float rock_blend = 1.0 - smoothstep(cliff_slope_threshold - 0.14, cliff_slope_threshold + 0.08, slope + (n2 - 0.5) * 0.12);
	vec3 rock = rock_color.rgb * (0.82 + 0.34 * n2);

	vec3 final_col = mix(ground, rock, clamp(rock_blend, 0.0, 1.0));
	ALBEDO = final_col * COLOR.rgb;
	ROUGHNESS = mix(0.88, 0.95, rock_blend) - n2 * 0.08;
	METALLIC = 0.02;
	SPECULAR = 0.24;
}
`
  },
  {
    id: "animated_river_water",
    name: "Animated River & Lake Water",
    category: "water",
    shaderType: "spatial",
    version: "1.1.0",
    tags: ["water", "river", "lake", "ocean", "3d", "transparent", "waves"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "medium",
    description: "Dual-wave flowing surface with Fresnel sky sheen, procedural normal ripples, and edge foam highlights compatible with Mobile & Compatibility renderers.",
    uniforms: [
      { name: "shallow_color", type: "color", defaultValue: "vec4(0.11, 0.52, 0.64, 0.84)", description: "Shallow clear teal color" },
      { name: "deep_color", type: "color", defaultValue: "vec4(0.03, 0.21, 0.34, 0.94)", description: "Deep water absorption color" },
      { name: "foam_color", type: "color", defaultValue: "vec4(0.88, 0.96, 1.0, 0.95)", description: "Crest & ripple highlight color" },
      { name: "flow_speed", type: "float", defaultValue: "0.65", range: [0, 4], description: "Current scroll speed" },
      { name: "wave_height", type: "float", defaultValue: "0.045", range: [0, 0.35], description: "Vertex swell amplitude" }
    ],
    presets: {
      natural_pbr: {
        shallow_color: "vec4(0.10, 0.48, 0.58, 0.82)",
        deep_color: "vec4(0.03, 0.19, 0.30, 0.94)"
      },
      stylized_indie: {
        shallow_color: "vec4(0.14, 0.68, 0.84, 0.82)",
        deep_color: "vec4(0.05, 0.32, 0.56, 0.92)"
      }
    },
    code: `shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back;

uniform vec4 shallow_color : source_color = vec4(0.11, 0.52, 0.64, 0.84);
uniform vec4 deep_color : source_color = vec4(0.03, 0.21, 0.34, 0.94);
uniform vec4 foam_color : source_color = vec4(0.88, 0.96, 1.0, 0.95);
uniform float flow_speed : hint_range(0.0, 4.0) = 0.65;
uniform float wave_height : hint_range(0.0, 0.35) = 0.045;

varying vec3 v_world_pos;

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float w1 = sin(wp.x * 1.4 + TIME * flow_speed * 2.1) * cos(wp.z * 1.1 - TIME * flow_speed * 1.7);
	float w2 = sin((wp.x + wp.z) * 2.3 - TIME * flow_speed * 2.9);
	VERTEX.y += (w1 * 0.6 + w2 * 0.4) * wave_height;
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = v_world_pos.xz;
	float r1 = sin(p.x * 3.1 + TIME * flow_speed * 2.2) * cos(p.y * 2.7 - TIME * flow_speed * 1.8);
	float r2 = cos(p.x * 5.7 - p.y * 4.3 + TIME * flow_speed * 3.1);
	float wave = (r1 + r2) * 0.25 + 0.5;

	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	vec3 water_rgb = mix(deep_color.rgb, shallow_color.rgb, clamp(wave * 0.65 + fresnel * 0.45, 0.0, 1.0));
	float foam = smoothstep(0.78, 0.95, wave + fresnel * 0.25);

	ALBEDO = mix(water_rgb, foam_color.rgb, foam * 0.55);
	ROUGHNESS = mix(0.08, 0.35, foam);
	METALLIC = 0.08;
	SPECULAR = 0.85;
	ALPHA = clamp(mix(shallow_color.a, deep_color.a, 1.0 - fresnel * 0.35), 0.55, 0.96);
}
`
  },
  {
    id: "wind_foliage_canopy",
    name: "Wind-Animated Foliage & Grass",
    category: "foliage",
    shaderType: "spatial",
    version: "1.1.0",
    tags: ["foliage", "grass", "leaves", "trees", "wind", "forest", "multimesh"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Lightweight wind-swaying vertex shader designed for MultiMesh grass blades and layered tree leaf crowns with backlit warmth and per-instance tint support.",
    uniforms: [
      { name: "base_tint", type: "color", defaultValue: "vec4(0.18, 0.48, 0.16, 1.0)", description: "Base foliage hue multiplied with vertex/instance color" },
      { name: "tip_tint", type: "color", defaultValue: "vec4(0.36, 0.66, 0.22, 1.0)", description: "Upper tip sunlit color" },
      { name: "wind_speed", type: "float", defaultValue: "1.8", range: [0, 6], description: "Wind oscillation frequency" },
      { name: "wind_strength", type: "float", defaultValue: "0.16", range: [0, 1], description: "Lateral sway displacement" }
    ],
    presets: {
      natural_pbr: {
        base_tint: "vec4(0.15, 0.42, 0.14, 1.0)",
        tip_tint: "vec4(0.32, 0.58, 0.20, 1.0)"
      },
      twilight_mood: {
        base_tint: "vec4(0.10, 0.28, 0.18, 1.0)",
        tip_tint: "vec4(0.20, 0.44, 0.26, 1.0)"
      }
    },
    code: `shader_type spatial;
render_mode cull_disabled, diffuse_burley;

uniform vec4 base_tint : source_color = vec4(0.18, 0.48, 0.16, 1.0);
uniform vec4 tip_tint : source_color = vec4(0.36, 0.66, 0.22, 1.0);
uniform float wind_speed : hint_range(0.0, 6.0) = 1.8;
uniform float wind_strength : hint_range(0.0, 1.0) = 0.16;

varying float v_height_factor;

void vertex() {
	vec3 world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float h = clamp(1.0 - UV.y, 0.0, 1.0);
	v_height_factor = h;
	float gust = sin(TIME * wind_speed + world_pos.x * 0.7 + world_pos.z * 0.55);
	float flutter = cos(TIME * wind_speed * 2.1 + world_pos.z * 1.4) * 0.35;
	VERTEX.x += (gust + flutter) * wind_strength * h * h;
	VERTEX.z += (gust * 0.45 - flutter) * wind_strength * h * h;
}

void fragment() {
	vec3 leaf = mix(base_tint.rgb, tip_tint.rgb, clamp(v_height_factor, 0.0, 1.0));
	ALBEDO = leaf * COLOR.rgb;
	ROUGHNESS = 0.78;
	METALLIC = 0.0;
	SPECULAR = 0.18;
	BACKLIGHT = tip_tint.rgb * 0.32;
}
`
  },
  {
    id: "weathered_bark_wood",
    name: "Procedural Furrowed Bark & Timber",
    category: "wood",
    shaderType: "spatial",
    version: "1.0.0",
    tags: ["wood", "bark", "trunk", "tree", "crate", "bridge", "forest"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Procedural vertical bark ridges and weathered wood grain for tree trunks, bridges, and timber props.",
    uniforms: [
      { name: "bark_dark", type: "color", defaultValue: "vec4(0.18, 0.12, 0.08, 1.0)", description: "Deep bark crevice color" },
      { name: "bark_light", type: "color", defaultValue: "vec4(0.35, 0.24, 0.16, 1.0)", description: "Sunlit bark ridge color" },
      { name: "ridge_freq", type: "float", defaultValue: "14.0", range: [2, 40], description: "Bark ridge density" }
    ],
    presets: {},
    code: `shader_type spatial;
render_mode diffuse_burley;

uniform vec4 bark_dark : source_color = vec4(0.18, 0.12, 0.08, 1.0);
uniform vec4 bark_light : source_color = vec4(0.35, 0.24, 0.16, 1.0);
uniform float ridge_freq : hint_range(2.0, 40.0) = 14.0;

void fragment() {
	float grain = sin(UV.x * ridge_freq + sin(UV.y * 9.0) * 1.4) * 0.5 + 0.5;
	float knot = sin(UV.y * 18.0 + UV.x * 6.0) * 0.25 + 0.75;
	float t = clamp(grain * knot, 0.0, 1.0);
	ALBEDO = mix(bark_dark.rgb, bark_light.rgb, t) * COLOR.rgb;
	ROUGHNESS = mix(0.95, 0.80, t);
	METALLIC = 0.0;
}
`
  },
  {
    id: "mossy_ruin_stone",
    name: "Moss-Blended Weathered Stone",
    category: "stone",
    shaderType: "spatial",
    version: "1.0.0",
    tags: ["stone", "rock", "ruins", "cliff", "moss", "pillar", "citadel"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Applies procedural stone grain with upward-facing moss accumulation for boulders, ancient ruins, and cliffs.",
    uniforms: [
      { name: "stone_color", type: "color", defaultValue: "vec4(0.36, 0.37, 0.40, 1.0)", description: "Base weathered granite hue" },
      { name: "moss_color", type: "color", defaultValue: "vec4(0.18, 0.38, 0.14, 1.0)", description: "Top-surface moss hue" },
      { name: "moss_amount", type: "float", defaultValue: "0.45", range: [0, 1], description: "Moss coverage intensity" }
    ],
    presets: {},
    code: `shader_type spatial;
render_mode diffuse_burley;

uniform vec4 stone_color : source_color = vec4(0.36, 0.37, 0.40, 1.0);
uniform vec4 moss_color : source_color = vec4(0.18, 0.38, 0.14, 1.0);
uniform float moss_amount : hint_range(0.0, 1.0) = 0.45;

varying vec3 v_world_pos;
varying vec3 v_world_norm;

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_norm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	float speckle = sin(v_world_pos.x * 7.3) * cos(v_world_pos.z * 8.1) * sin(v_world_pos.y * 6.4);
	vec3 stone = stone_color.rgb * (0.86 + 0.18 * speckle);
	float up_mask = smoothstep(0.42, 0.85, v_world_norm.y + speckle * 0.15) * moss_amount;
	ALBEDO = mix(stone, moss_color.rgb, clamp(up_mask, 0.0, 1.0));
	ROUGHNESS = mix(0.90, 0.82, up_mask);
	METALLIC = 0.04;
}
`
  },
  {
    id: "character_rim_cloth",
    name: "Articulated Character Rim-Lit Fabric & Armor",
    category: "character",
    shaderType: "spatial",
    version: "1.0.0",
    tags: ["character", "rig", "player", "npc", "fabric", "rim"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Gives hero and creature silhouettes clean readability against dense terrain with subtle Fresnel rim lighting and micro-weave roughness.",
    uniforms: [
      { name: "albedo_color", type: "color", defaultValue: "vec4(0.24, 0.44, 0.68, 1.0)", description: "Garment / material base color" },
      { name: "rim_color", type: "color", defaultValue: "vec4(0.85, 0.94, 1.0, 1.0)", description: "Subtle sky rim highlight" },
      { name: "rim_strength", type: "float", defaultValue: "0.28", range: [0, 1.5], description: "Rim intensity" },
      { name: "roughness_val", type: "float", defaultValue: "0.62", range: [0.05, 1], description: "Surface roughness" }
    ],
    presets: {},
    code: `shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform vec4 albedo_color : source_color = vec4(0.24, 0.44, 0.68, 1.0);
uniform vec4 rim_color : source_color = vec4(0.85, 0.94, 1.0, 1.0);
uniform float rim_strength : hint_range(0.0, 1.5) = 0.28;
uniform float roughness_val : hint_range(0.05, 1.0) = 0.62;

void fragment() {
	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.2);
	float weave = sin(UV.x * 64.0) * cos(UV.y * 64.0) * 0.035;
	ALBEDO = albedo_color.rgb * (1.0 + weave);
	EMISSION = rim_color.rgb * fresnel * rim_strength;
	ROUGHNESS = roughness_val;
	METALLIC = 0.08;
}
`
  },
  {
    id: "portal_energy_fx",
    name: "Beacon & Energy Vortex FX",
    category: "vfx",
    shaderType: "spatial",
    version: "1.0.0",
    tags: ["portal", "vfx", "energy", "goal", "crystal", "magic", "sci-fi"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Swirling translucent energy shader for sanctuary portals, beacons, shields, and power cores.",
    uniforms: [
      { name: "core_color", type: "color", defaultValue: "vec4(0.14, 0.68, 0.96, 1.0)", description: "Primary energy hue" },
      { name: "rim_color", type: "color", defaultValue: "vec4(0.96, 0.82, 0.28, 1.0)", description: "Outer edge glow hue" },
      { name: "speed", type: "float", defaultValue: "1.6", range: [0.1, 6], description: "Vortex swirl speed" }
    ],
    presets: {
      neon_cyber: {
        core_color: "vec4(0.08, 0.90, 0.95, 1.0)",
        rim_color: "vec4(0.95, 0.30, 0.85, 1.0)"
      }
    },
    code: `shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled;

uniform vec4 core_color : source_color = vec4(0.14, 0.68, 0.96, 1.0);
uniform vec4 rim_color : source_color = vec4(0.96, 0.82, 0.28, 1.0);
uniform float speed : hint_range(0.1, 6.0) = 1.6;

void fragment() {
	vec2 p = UV * 2.0 - vec2(1.0);
	float dist = length(p);
	float angle = atan(p.y, p.x) + TIME * speed;
	float swirl = sin(angle * 4.0 + dist * 6.0 - TIME * speed * 2.2) * 0.5 + 0.5;
	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.4);
	vec3 col = mix(core_color.rgb, rim_color.rgb, swirl * 0.65 + fresnel * 0.35);
	ALBEDO = col;
	EMISSION = col * (1.1 + swirl * 0.6);
	ALPHA = clamp(0.88 - dist * 0.35 + fresnel * 0.4, 0.25, 0.96);
}
`
  },
  {
    id: "canvas_2d_atmosphere",
    name: "2D Atmospheric Rim & Wind Trail",
    category: "surface_2d",
    shaderType: "canvas_item",
    version: "1.0.0",
    tags: ["2d", "canvas", "trail", "glow", "sprite", "parallax"],
    compatibleRenderers: ["Forward+", "Mobile", "gl_compatibility"],
    estimatedGpuCost: "low",
    description: "Smooth 2D canvas_item shader adding subtle pulse shimmer and edge tint for articulated sprites, pickups, and energy shields.",
    uniforms: [
      { name: "glow_tint", type: "color", defaultValue: "vec4(0.35, 0.82, 1.0, 1.0)", description: "Highlight shimmer color" },
      { name: "pulse_speed", type: "float", defaultValue: "2.4", range: [0, 10], description: "Shimmer pulse speed" },
      { name: "glow_strength", type: "float", defaultValue: "0.28", range: [0, 1.5], description: "Highlight intensity" }
    ],
    presets: {},
    code: `shader_type canvas_item;

uniform vec4 glow_tint : source_color = vec4(0.35, 0.82, 1.0, 1.0);
uniform float pulse_speed : hint_range(0.0, 10.0) = 2.4;
uniform float glow_strength : hint_range(0.0, 1.5) = 0.28;

void fragment() {
	vec4 tex = texture(TEXTURE, UV);
	float pulse = sin(TIME * pulse_speed + UV.y * 6.28318) * 0.5 + 0.5;
	vec3 rgb = mix(tex.rgb, tex.rgb + glow_tint.rgb * 0.6, pulse * glow_strength);
	COLOR = vec4(rgb, tex.a);
}
`
  }
];
function listShaderLibrary(filters) {
  return SHADER_LIBRARY.filter((entry) => {
    if (filters?.category && entry.category !== filters.category) return false;
    if (filters?.shaderType && entry.shaderType !== filters.shaderType) return false;
    if (filters?.tag && !entry.tags.includes(filters.tag.toLowerCase())) return false;
    return true;
  });
}
function getShaderById(id) {
  return SHADER_LIBRARY.find((s) => s.id === id);
}
function customizeShader(shaderId, options) {
  const entry = getShaderById(shaderId);
  if (!entry) return null;
  const merged = {
    ...options?.preset && entry.presets[options.preset] ? entry.presets[options.preset] : {},
    ...options?.uniformOverrides || {}
  };
  let code = entry.code;
  const appliedOverrides = {};
  for (const [uName, rawVal] of Object.entries(merged)) {
    const cleanVal = String(rawVal).trim();
    if (!cleanVal || cleanVal.includes(";") || cleanVal.includes("\n")) continue;
    const re = new RegExp(
      `(^uniform\\s+[a-zA-Z0-9_]+\\s+${uName}(?:\\s*:\\s*[^=;]+)?\\s*=\\s*)([^;]+)(;)`,
      "m"
    );
    if (re.test(code)) {
      code = code.replace(re, `$1${cleanVal}$3`);
      appliedOverrides[uName] = cleanVal;
    }
  }
  return { entry, code, appliedOverrides };
}
function selectShadersForPrompt(prompt, is3D, bible) {
  if (!is3D) {
    return listShaderLibrary({ shaderType: "canvas_item" });
  }
  const haystack = `${prompt} ${bible?.visualStyle || ""} ${bible?.world?.setting || ""} ${bible?.lightingAndShader || ""}`.toLowerCase();
  const picked = [];
  const push = (id) => {
    const found = getShaderById(id);
    if (found && !picked.some((p) => p.id === found.id)) picked.push(found);
  };
  if (/(forest|bosque|island|isla|mountain|monta|valley|valle|meadow|pradera|jungle|selva|terrain|terreno|outdoor|natural|world|mundo)/.test(haystack)) {
    push("biome_terrain_pbr");
    push("wind_foliage_canopy");
    push("weathered_bark_wood");
  } else {
    push("mossy_ruin_stone");
  }
  if (/(river|r[ií]o|water|agua|lake|lago|ocean|mar|stream|arroyo|coast|costa)/.test(haystack)) {
    push("animated_river_water");
  }
  if (/(stone|ruin|ruina|rock|roca|citadel|temple|templo|cave|cueva|castle|castillo)/.test(haystack)) {
    push("mossy_ruin_stone");
  }
  push("character_rim_cloth");
  if (/(portal|crystal|cristal|magic|magia|beacon|faro|cyber|neon|energy|energia|sci-fi|espacial)/.test(haystack)) {
    push("portal_energy_fx");
  }
  return picked;
}
function validateShaderSyntax(shaderPath, code) {
  const errors = [];
  const warnings = [];
  const uniforms = [];
  const typeMatch = /^\s*shader_type\s+(spatial|canvas_item|particles|sky|fog)\s*;/m.exec(code);
  if (!typeMatch) {
    errors.push(`${shaderPath}: missing or invalid "shader_type <spatial|canvas_item|particles|sky|fog>;".`);
  }
  const shaderType = typeMatch?.[1] || "";
  if (/\bshader_type\s+[A-Z]/.test(code)) {
    errors.push(`${shaderPath}: shader_type must be lowercase in Godot 4.`);
  }
  if (/\bhint_albedo\b|\bhint_color\b/.test(code)) {
    errors.push(`${shaderPath}: use Godot 4 ": source_color" instead of Godot 3 hint_albedo/hint_color.`);
  }
  if (/\bHINT_RANGE\b/.test(code)) {
    errors.push(`${shaderPath}: use lowercase ": hint_range(min, max)" in Godot 4.`);
  }
  if (shaderType === "canvas_item" && /\bALBEDO\b/.test(code)) {
    errors.push(`${shaderPath}: ALBEDO is only valid in spatial shaders; canvas_item uses COLOR.`);
  }
  if (shaderType === "spatial" && /\bTEXTURE\b/.test(code)) {
    errors.push(`${shaderPath}: built-in TEXTURE is canvas_item-only; spatial shaders declare uniform sampler2D.`);
  }
  if (!/\bvoid\s+(fragment|vertex|light|sky|fog|start|process)\s*\(\s*\)/.test(code)) {
    errors.push(`${shaderPath}: shader must define at least one entry point (fragment() or vertex()).`);
  }
  let braceBalance = 0;
  for (const ch of code) {
    if (ch === "{") braceBalance++;
    else if (ch === "}") braceBalance--;
    if (braceBalance < 0) break;
  }
  if (braceBalance !== 0) {
    errors.push(`${shaderPath}: unbalanced curly braces { } in .gdshader.`);
  }
  const uniformRe = /^\s*uniform\s+[a-zA-Z0-9_]+\s+([a-zA-Z0-9_]+)/gm;
  let um;
  while ((um = uniformRe.exec(code)) !== null) {
    uniforms.push(um[1]);
  }
  const loopMatches = (code.match(/\bfor\s*\(/g) || []).length;
  const texSampleMatches = (code.match(/\btexture\s*\(/g) || []).length;
  const estimatedGpuCost = loopMatches >= 2 || texSampleMatches >= 6 ? "high" : loopMatches === 1 || texSampleMatches >= 3 ? "medium" : "low";
  if (estimatedGpuCost === "high") {
    warnings.push(`${shaderPath}: high GPU cost estimate (${loopMatches} loop(s), ${texSampleMatches} texture fetch(es)) \u2014 consider simplifying for Mobile/Android.`);
  }
  return { errors, warnings, uniforms, estimatedGpuCost };
}
function validateShadersInGodot(shaders) {
  const staticResults = shaders.map((s) => {
    const st = validateShaderSyntax(s.path, s.code);
    return {
      shaderId: s.shaderId,
      path: s.path,
      valid: st.errors.length === 0,
      godotLoaded: false,
      uniformsDetected: st.uniforms,
      errors: [...st.errors],
      warnings: [...st.warnings],
      estimatedGpuCost: st.estimatedGpuCost
    };
  });
  const godotBin = resolveGodotBinaryPath();
  if (!godotBin || shaders.length === 0) {
    return staticResults;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hg-shader-val-"));
  try {
    fs.writeFileSync(
      path.join(tmpDir, "project.godot"),
      'config_version=5\n[application]\nconfig/name="ShaderValidator"\n',
      "utf-8"
    );
    const resPaths = [];
    for (let i = 0; i < shaders.length; i++) {
      const safeName = `shader_${i}.gdshader`;
      fs.writeFileSync(path.join(tmpDir, safeName), shaders[i].code, "utf-8");
      resPaths.push(`res://${safeName}`);
    }
    fs.writeFileSync(
      path.join(tmpDir, "validate_shaders.gd"),
      `extends SceneTree
func _initialize() -> void:
	var paths := ${JSON.stringify(resPaths)}
	var out := []
	for p in paths:
		var sh = load(p)
		if sh == null or not (sh is Shader):
			out.append({"path": p, "ok": false, "uniforms": []})
			continue
		var u_names: Array[String] = []
		for u in sh.get_shader_uniform_list():
			if u is Dictionary and u.has("name"):
				u_names.append(String(u["name"]))
		var mat := ShaderMaterial.new()
		mat.shader = sh
		out.append({"path": p, "ok": sh.code.length() > 0, "uniforms": u_names})
	print("HG_SHADER_BEGIN")
	print(JSON.stringify(out))
	print("HG_SHADER_END")
	quit(0)
`,
      "utf-8"
    );
    const run = spawnSync(
      godotBin,
      ["--headless", "--path", tmpDir, "--script", "res://validate_shaders.gd"],
      { encoding: "utf-8", timeout: 2e4 }
    );
    const combined = `${run.stdout || ""}
${run.stderr || ""}`;
    const match = /HG_SHADER_BEGIN\s*(\[[\s\S]*?\])\s*HG_SHADER_END/.exec(combined);
    if (match) {
      const parsed = JSON.parse(match[1]);
      for (let i = 0; i < staticResults.length && i < parsed.length; i++) {
        const entry = parsed[i];
        staticResults[i].godotLoaded = Boolean(entry.ok);
        if (Array.isArray(entry.uniforms) && entry.uniforms.length > 0) {
          staticResults[i].uniformsDetected = entry.uniforms;
        }
        if (!entry.ok) {
          staticResults[i].valid = false;
          staticResults[i].errors.push(`${staticResults[i].path}: failed to load as Shader in Godot.`);
        }
      }
    }
    if (run.status !== 0) {
      for (const r of staticResults) {
        r.warnings.push(`Godot shader probe exited with code ${run.status ?? -1}.`);
      }
    }
    return staticResults;
  } catch (err) {
    for (const r of staticResults) {
      r.warnings.push(`Godot shader probe exception: ${err.message}`);
    }
    return staticResults;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// server/godotValidator.ts
var MAX_FILES = 250;
var MAX_FILE_BYTES = 18e4;
var MAX_TOTAL_BYTES = 24e5;
var FORBIDDEN_EXTENSIONS = /* @__PURE__ */ new Set([
  ".so",
  ".dll",
  ".exe",
  ".apk",
  ".a",
  ".o",
  ".pyc",
  ".dylib",
  ".sh"
]);
function sanitizeManifestFiles(rawFiles) {
  const errors = [];
  if (!rawFiles || typeof rawFiles !== "object" || Array.isArray(rawFiles)) {
    return { files: {}, errors: ['"files" must be a non-empty JSON object mapping paths to contents.'] };
  }
  const entries = Object.entries(rawFiles);
  if (entries.length === 0) {
    return { files: {}, errors: ['"files" map cannot be empty.'] };
  }
  if (entries.length > MAX_FILES) {
    return { files: {}, errors: [`Project exceeds maximum of ${MAX_FILES} files.`] };
  }
  const clean = {};
  let totalBytes = 0;
  for (const [rawPath, rawContent] of entries) {
    if (typeof rawPath !== "string" || typeof rawContent !== "string") {
      errors.push(`Invalid file entry for ${String(rawPath)}: path and content must be strings.`);
      continue;
    }
    const normalized = rawPath.replace(/\\/g, "/").trim();
    if (!normalized || normalized.startsWith("/") || normalized.includes("..") || normalized.split("/").some((seg) => !seg || seg === "." || seg === ".." || seg === ".git" || seg === ".godot")) {
      errors.push(`Disallowed path: ${rawPath}`);
      continue;
    }
    const ext = path2.posix.extname(normalized).toLowerCase();
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      errors.push(`Disallowed executable/binary extension: ${normalized}`);
      continue;
    }
    const byteLen = Buffer.byteLength(rawContent, "utf-8");
    if (byteLen > MAX_FILE_BYTES) {
      errors.push(`${normalized} exceeds ${MAX_FILE_BYTES} bytes limit.`);
      continue;
    }
    totalBytes += byteLen;
    if (totalBytes > MAX_TOTAL_BYTES) {
      errors.push(`Total project size exceeds ${MAX_TOTAL_BYTES} bytes.`);
      break;
    }
    clean[normalized] = rawContent;
  }
  return { files: clean, errors };
}
function parseTscnScene(filePath, content) {
  const extResources = [];
  const extRe = /\[ext_resource[^\]]*path="(res:\/\/[^"]+)"/g;
  let extMatch;
  while ((extMatch = extRe.exec(content)) !== null) {
    extResources.push(extMatch[1]);
  }
  const extIdToPath = /* @__PURE__ */ new Map();
  const extFullRe = /\[ext_resource([^\]]+)\]/g;
  let fullMatch;
  while ((fullMatch = extFullRe.exec(content)) !== null) {
    const attrs = fullMatch[1];
    const pMatch = /path="([^"]+)"/.exec(attrs);
    const idMatch = /id="([^"]+)"/.exec(attrs);
    if (pMatch && idMatch) {
      extIdToPath.set(idMatch[1], pMatch[1]);
    }
  }
  const nodes = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("[node ")) continue;
    const nameMatch = /name="([^"]+)"/.exec(line);
    const typeMatch = /type="([^"]+)"/.exec(line);
    const parentMatch = /parent="([^"]+)"/.exec(line);
    let scriptPath;
    for (let j = i + 1; j < Math.min(i + 12, lines.length); j++) {
      const next = lines[j].trim();
      if (next.startsWith("[")) break;
      const sMatch = /^script\s*=\s*ExtResource\("([^"]+)"\)/.exec(next);
      if (sMatch) {
        scriptPath = extIdToPath.get(sMatch[1]) || sMatch[1];
      }
    }
    nodes.push({
      name: nameMatch?.[1] || "Unnamed",
      type: typeMatch?.[1] || "Instance",
      parent: parentMatch?.[1] || (nodes.length === 0 ? "<root>" : "."),
      script: scriptPath
    });
  }
  return {
    path: filePath,
    nodeCount: nodes.length,
    externalResources: extResources,
    nodes
  };
}
function auditAcceptanceCoverage(files, criteria) {
  if (!criteria || criteria.length === 0) return [];
  const findings = [];
  const manifestPaths = new Set(Object.keys(files));
  const playtest = (files["tests/playtest.gd"] || "").toLowerCase();
  for (const criterion of criteria) {
    const cleanTarget = String(criterion.targetFile || "").replace(/^res:\/\//, "").replace(/\\/g, "/").trim();
    if (cleanTarget && !manifestPaths.has(cleanTarget)) {
      findings.push({
        severity: "error",
        file: cleanTarget,
        rule: "acceptance-target-missing",
        message: `Acceptance criterion ${criterion.id} ("${criterion.mechanic}") targets missing file ${cleanTarget}.`
      });
    }
    if (playtest) {
      const tokens = `${criterion.id} ${criterion.mechanic} ${criterion.verificationRule} ${path2.posix.basename(cleanTarget, path2.posix.extname(cleanTarget))}`.toLowerCase().split(/[^a-z0-9_]+/).filter((tok) => tok.length >= 4);
      const uniqueTokens = Array.from(new Set(tokens));
      const matched = uniqueTokens.length === 0 || uniqueTokens.some((tok) => playtest.includes(tok));
      if (!matched) {
        findings.push({
          severity: "warning",
          file: "tests/playtest.gd",
          rule: "acceptance-playtest-coverage",
          message: `tests/playtest.gd may not exercise acceptance criterion ${criterion.id} ("${criterion.mechanic}").`
        });
      }
    }
  }
  return findings;
}
function buildAssetRegistry(files, audit, targetRenderer = "Godot 4.4+ Mobile / Forward+") {
  const sceneMap = /* @__PURE__ */ new Map();
  for (const s of audit.scenes) {
    sceneMap.set(s.path, s);
  }
  const findingsByFile = /* @__PURE__ */ new Map();
  for (const f of audit.findings) {
    const arr = findingsByFile.get(f.file) || [];
    arr.push(f);
    findingsByFile.set(f.file, arr);
  }
  const records = [];
  const sortedPaths = Object.keys(files).sort();
  for (const rel of sortedPaths) {
    const content = files[rel] || "";
    const ext = path2.posix.extname(rel).toLowerCase();
    let kind = "other";
    if (ext === ".tscn" || ext === ".tres") kind = "scene";
    else if (rel.startsWith("tests/") && ext === ".gd") kind = "test";
    else if (ext === ".gd") kind = "script";
    else if (ext === ".gdshader") kind = "shader";
    else if (ext === ".svg") kind = "svg_art";
    else if (rel === "project.godot" || rel === "export_presets.cfg" || ext === ".cfg") kind = "config";
    else if (ext === ".md") kind = "doc";
    let creationMethod = "llm_authored";
    const isToolkitModule = PROCEDURAL_TOOLKIT_MODULES.some((m) => m.path === rel);
    const matchesLibraryShader = kind === "shader" && SHADER_LIBRARY.some(
      (s) => rel.includes(s.id) || content.includes(s.name) || s.uniforms.length >= 2 && s.uniforms.every((u) => content.includes(u.name))
    );
    if (kind === "svg_art") {
      creationMethod = "svg_procedural";
    } else if (matchesLibraryShader) {
      creationMethod = "shader_library";
    } else if (kind === "shader") {
      creationMethod = "shader_authored";
    } else if (kind === "config") {
      creationMethod = "config";
    } else if (isToolkitModule) {
      creationMethod = "procedural_toolkit";
    } else if (kind === "script" && /(SurfaceTool|ArrayMesh|FastNoiseLite|ImageTexture\.create_from_image|NoiseTexture2D|MultiMesh|MeshDataTool|HGProceduralPBR|HGBiomeWorldBuilder|HGRigBuilder|HGPropKit)/.test(
      content
    )) {
      creationMethod = "procedural_script";
    }
    let estimatedComplexity = 0;
    if (kind === "scene") {
      estimatedComplexity = sceneMap.get(rel)?.nodeCount ?? (content.match(/^\[node\s+/gm) || []).length;
    } else if (kind === "svg_art") {
      estimatedComplexity = (content.match(/<(circle|rect|path|polygon|polyline|ellipse)\b/gi) || []).length;
    } else {
      estimatedComplexity = content.split(/\r?\n/).filter((ln) => ln.trim().length > 0).length;
    }
    const depSet = /* @__PURE__ */ new Set();
    const resRe = /"(res:\/\/[^"]+)"/g;
    let dm;
    while ((dm = resRe.exec(content)) !== null) {
      depSet.add(dm[1]);
    }
    const dirPrefix = rel.includes("/") ? `${rel.split("/")[0]}/` : "";
    const relatedFindings = [
      ...findingsByFile.get(rel) || [],
      ...dirPrefix ? findingsByFile.get(dirPrefix) || [] : []
    ];
    const hasErr = relatedFindings.some((f) => f.severity === "error");
    const hasWarn = relatedFindings.some((f) => f.severity === "warning");
    records.push({
      id: rel.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, ""),
      path: rel,
      kind,
      creationMethod,
      sizeBytes: Buffer.byteLength(content, "utf-8"),
      estimatedComplexity,
      dependencies: Array.from(depSet).sort(),
      targetRenderer,
      validationStatus: hasErr ? "error" : hasWarn ? "warning" : "valid"
    });
  }
  return records;
}
function auditGodotProject(files, acceptanceCriteria) {
  const findings = [];
  const scenes = [];
  const manifestPaths = new Set(Object.keys(files));
  for (const req of ["project.godot", "README.md", "export_presets.cfg", "tests/playtest.gd"]) {
    if (!manifestPaths.has(req)) {
      findings.push({
        severity: "error",
        file: req,
        rule: "required-file",
        message: `Missing required project file: ${req}`
      });
    }
  }
  const projectGodot = files["project.godot"] || "";
  if (projectGodot) {
    if (!/config_version\s*=\s*5/.test(projectGodot)) {
      findings.push({
        severity: "warning",
        file: "project.godot",
        rule: "godot4-config-version",
        message: "Expected config_version=5 for Godot 4.x compatibility."
      });
    }
    const mainMatch = /^run\/main_scene\s*=\s*"([^"]+)"/m.exec(projectGodot);
    if (!mainMatch) {
      findings.push({
        severity: "error",
        file: "project.godot",
        rule: "main-scene-declared",
        message: 'project.godot must declare run/main_scene="res://...".'
      });
    } else {
      const relMain = mainMatch[1].replace(/^res:\/\//, "");
      if (!manifestPaths.has(relMain)) {
        findings.push({
          severity: "error",
          file: "project.godot",
          rule: "main-scene-exists",
          message: `Declared main scene ${mainMatch[1]} is missing from the manifest.`
        });
      }
    }
  }
  const preset = files["export_presets.cfg"] || "";
  if (preset) {
    if (!preset.includes('platform="Android"')) {
      findings.push({
        severity: "error",
        file: "export_presets.cfg",
        rule: "android-preset",
        message: 'export_presets.cfg must declare platform="Android".'
      });
    }
    if (!preset.includes("arch/arm64-v8a=true")) {
      findings.push({
        severity: "error",
        file: "export_presets.cfg",
        rule: "android-arm64",
        message: "export_presets.cfg must enable arch/arm64-v8a=true."
      });
    }
    if (!preset.includes("gradle_build/use_gradle_build=")) {
      findings.push({
        severity: "error",
        file: "export_presets.cfg",
        rule: "android-gradle-flag",
        message: "export_presets.cfg must declare gradle_build/use_gradle_build."
      });
    }
    if (!preset.includes("[preset.0.options]")) {
      findings.push({
        severity: "error",
        file: "export_presets.cfg",
        rule: "android-preset-options",
        message: "export_presets.cfg must declare [preset.0.options] section for Godot 4 --import."
      });
    }
    if (!preset.includes("include_filter=") || !preset.includes("exclude_filter=")) {
      findings.push({
        severity: "error",
        file: "export_presets.cfg",
        rule: "android-filters",
        message: "export_presets.cfg must declare include_filter and exclude_filter."
      });
    }
  }
  const extResPathRe = /path="(res:\/\/[^"]+)"/g;
  const subRefRe = /SubResource\("([^"]+)"\)/g;
  const subDefRe = /\[sub_resource[^\]]*id="([^"]+)"/g;
  const extRefRe = /ExtResource\("([^"]+)"\)/g;
  const extDefRe = /\[ext_resource[^\]]*id="([^"]+)"/g;
  for (const [rel, content] of Object.entries(files)) {
    if (rel.endsWith(".tscn") || rel.endsWith(".tres")) {
      if (rel.endsWith(".tscn")) {
        if (!content.includes("[gd_scene")) {
          findings.push({
            severity: "error",
            file: rel,
            rule: "tscn-header",
            message: `${rel} is missing a [gd_scene ...] header.`
          });
        }
        const parsed = parseTscnScene(rel, content);
        scenes.push(parsed);
        if (parsed.nodeCount === 0) {
          findings.push({
            severity: "error",
            file: rel,
            rule: "tscn-non-empty",
            message: `${rel} defines zero [node] elements.`
          });
        }
      }
      const unclosedLines = content.split(/\r?\n/).map((ln, idx) => ({ ln: ln.trim(), lineNum: idx + 1 })).filter(({ ln }) => ln.startsWith("[") && !ln.endsWith("]"));
      if (unclosedLines.length > 0) {
        findings.push({
          severity: "error",
          file: rel,
          rule: "tscn-unclosed-tag",
          message: `${rel}:${unclosedLines[0].lineNum} has a truncated/unclosed bracket tag: "${unclosedLines[0].ln.slice(0, 80)}".`
        });
      }
      if (/^\s*(?:transparent|flags_transparent)\s*=\s*true\b/m.test(content)) {
        findings.push({
          severity: "error",
          file: rel,
          rule: "material-godot4-transparency",
          message: `${rel} uses deprecated Godot 3 material property "transparent = true". In Godot 4 StandardMaterial3D, use "transparency = 1".`
        });
      }
      if (/\bSpatialMaterial\b/.test(content)) {
        findings.push({
          severity: "error",
          file: rel,
          rule: "material-godot4-type",
          message: `${rel} uses Godot 3 SpatialMaterial; use StandardMaterial3D in Godot 4.`
        });
      }
      let m;
      while ((m = extResPathRe.exec(content)) !== null) {
        const target = m[1].replace(/^res:\/\//, "");
        if (!manifestPaths.has(target)) {
          findings.push({
            severity: "error",
            file: rel,
            rule: "missing-ext-resource",
            message: `${rel} references missing resource res://${target}.`
          });
        }
      }
      const definedSubs = /* @__PURE__ */ new Set();
      while ((m = subDefRe.exec(content)) !== null) definedSubs.add(m[1]);
      while ((m = subRefRe.exec(content)) !== null) {
        if (!definedSubs.has(m[1])) {
          findings.push({
            severity: "error",
            file: rel,
            rule: "missing-sub-resource",
            message: `${rel} references undefined SubResource("${m[1]}").`
          });
        }
      }
      const definedExts = /* @__PURE__ */ new Set();
      while ((m = extDefRe.exec(content)) !== null) definedExts.add(m[1]);
      while ((m = extRefRe.exec(content)) !== null) {
        if (!definedExts.has(m[1])) {
          findings.push({
            severity: "error",
            file: rel,
            rule: "missing-ext-id",
            message: `${rel} references undefined ExtResource("${m[1]}").`
          });
        }
      }
    }
  }
  const gdFiles = Object.keys(files).filter((f) => f.endsWith(".gd"));
  if (gdFiles.length === 0) {
    findings.push({
      severity: "error",
      file: "scripts/",
      rule: "has-gdscript",
      message: "Project must contain at least one .gd GDScript file."
    });
  }
  const gd3Regressions = [
    { regex: /\bKinematicBody2D\b/, hint: "Use CharacterBody2D in Godot 4 instead of KinematicBody2D." },
    { regex: /\bKinematicBody\b/, hint: "Use CharacterBody3D in Godot 4 instead of KinematicBody." },
    { regex: /\bSpatial\b/, hint: "Use Node3D in Godot 4 instead of Spatial." },
    { regex: /^\s*onready\s+var\b/m, hint: "Use @onready var in GDScript 2.0." },
    { regex: /^\s*export\s*\(/m, hint: "Use @export annotation in GDScript 2.0." },
    { regex: /\byield\s*\(/, hint: "yield() was removed in Godot 4; use await." },
    { regex: /\.move_and_slide\s*\([^)\s]+/, hint: "In Godot 4, CharacterBody.move_and_slide() takes 0 arguments (set velocity property first)." },
    { regex: /\bFile\.new\s*\(/, hint: "Use FileAccess.open() in Godot 4 instead of File.new()." },
    { regex: /\bDirectory\.new\s*\(/, hint: "Use DirAccess.open() in Godot 4 instead of Directory.new()." },
    { regex: /\bSpatialMaterial\b/, hint: "Use StandardMaterial3D in Godot 4 instead of SpatialMaterial." },
    { regex: /\.\s*transparent\s*=\s*true\b/, hint: "In Godot 4 StandardMaterial3D, set transparency = BaseMaterial3D.TRANSPARENCY_ALPHA instead of .transparent = true." }
  ];
  for (const rel of gdFiles) {
    const content = files[rel];
    if (!/^\s*(extends|class_name)\b/m.test(content)) {
      findings.push({
        severity: "warning",
        file: rel,
        rule: "gdscript-extends",
        message: `${rel} should explicitly declare extends or class_name.`
      });
    }
    for (const check of gd3Regressions) {
      if (check.regex.test(content)) {
        findings.push({
          severity: "error",
          file: rel,
          rule: "gdscript-4-compat",
          message: `${rel}: ${check.hint}`
        });
      }
    }
    const resRefs = /"(res:\/\/[^"]+)"/g;
    let rm;
    while ((rm = resRefs.exec(content)) !== null) {
      const target = rm[1].replace(/^res:\/\//, "");
      if (!target.startsWith("user://") && !manifestPaths.has(target)) {
        findings.push({
          severity: "error",
          file: rel,
          rule: "gdscript-missing-res",
          message: `${rel} loads missing path res://${target}.`
        });
      }
    }
  }
  const sceneAndScriptText = Object.entries(files).filter(([k]) => k.endsWith(".tscn") || k.endsWith(".tres") || k.endsWith(".gd")).map(([, v]) => v).join("\n");
  const shaderFiles = Object.keys(files).filter((f) => f.endsWith(".gdshader"));
  let libraryShaderHits = 0;
  for (const rel of shaderFiles) {
    const content = files[rel];
    const syntax = validateShaderSyntax(rel, content);
    for (const errMsg of syntax.errors) {
      findings.push({
        severity: "error",
        file: rel,
        rule: "shader-syntax-godot4",
        message: errMsg
      });
    }
    for (const warnMsg of syntax.warnings) {
      findings.push({
        severity: "warning",
        file: rel,
        rule: "shader-gpu-budget",
        message: warnMsg
      });
    }
    if (!sceneAndScriptText.includes(`res://${rel}`)) {
      findings.push({
        severity: "error",
        file: rel,
        rule: "shader-assigned",
        message: `${rel} is an orphan shader not assigned to any ShaderMaterial in a scene or script.`
      });
    }
    if (SHADER_LIBRARY.some(
      (s) => rel.includes(s.id) || s.uniforms.length >= 2 && s.uniforms.every((u) => content.includes(u.name))
    )) {
      libraryShaderHits++;
    }
  }
  const playtest = files["tests/playtest.gd"] || "";
  if (playtest) {
    const hasBase = /extends\s+(SceneTree|Node)\b/.test(playtest);
    const hasAssertion = /assert\s*\(|quit\s*\(\s*1\s*\)|push_error\s*\(|FAILED|if\s+not\s+|if\s+!/.test(playtest);
    const hasGameplayCheck = /(position|global_position|transform|velocity|move|goal|win|victory|die|lose|defeat|score|health|hp|collect|crystal|portal|damage|hazard|obstacle|reset|game_over|jump)/i.test(
      playtest
    );
    if (!hasBase || !hasAssertion) {
      findings.push({
        severity: "error",
        file: "tests/playtest.gd",
        rule: "real-playtest-assertions",
        message: "tests/playtest.gd must extend SceneTree/Node and run real assertions (assert / quit(1) on failure), not an empty PASS stub."
      });
    } else if (!hasGameplayCheck) {
      findings.push({
        severity: "error",
        file: "tests/playtest.gd",
        rule: "playtest-coverage",
        message: "tests/playtest.gd must simulate and assert real gameplay state (player movement, hazard/damage, objective/win, or score progression)."
      });
    } else if (/extends\s+SceneTree\b/.test(playtest) && /func\s+_process\s*\([^)]*\)\s*(?:->\s*bool)?\s*:[\s\S]*\n[ \t]*return\s+true\b/.test(
      playtest
    ) && /\b(frames|frame_count|frames_run|step|tick)\b/i.test(playtest)) {
      findings.push({
        severity: "error",
        file: "tests/playtest.gd",
        rule: "playtest-process-quit-frame1",
        message: "In Godot 4 SceneTree._process(delta), returning true immediately quits on frame 1! Return false to continue multi-frame execution, and call quit(0) or quit(1) when finished."
      });
    }
  }
  const svgFiles = Object.keys(files).filter((f) => f.endsWith(".svg"));
  let totalSvgPrimitives = 0;
  for (const rel of svgFiles) {
    const svg = files[rel];
    if (!svg.includes("<svg")) {
      findings.push({
        severity: "error",
        file: rel,
        rule: "valid-svg",
        message: `${rel} does not contain a valid <svg> root element.`
      });
      continue;
    }
    const circles = (svg.match(/<circle\b/gi) || []).length;
    const rects = (svg.match(/<rect\b/gi) || []).length;
    const paths = (svg.match(/<path\b/gi) || []).length;
    const polygons = (svg.match(/<(polygon|polyline|ellipse)\b/gi) || []).length;
    const primitives = circles + rects + paths + polygons;
    totalSvgPrimitives += primitives;
    const baseName = path2.posix.basename(rel).toLowerCase();
    const isSubPart = /(head|torso|body|arm|leg|hand|foot|cape|pack|helmet|weapon|tool|wheel|wing|thruster|shadow|eye|visor|cap|blade|core)/.test(
      baseName
    );
    const isWholeCharacter = !isSubPart && /(player|hero|character|personaje|protagonist|enemy|boss|npc)/.test(baseName);
    const isBackground = /(background|backdrop|^bg[_.]|sky|parallax|horizon)/.test(baseName);
    const isUiOrTiny = /(button|btn|icon|ui|hud|dot|spark|particle|touch|dpad)/.test(baseName);
    if (isWholeCharacter && (primitives < 6 || circles >= 3 && paths <= 1 && polygons === 0 && rects <= 1 && primitives < 8)) {
      findings.push({
        severity: "error",
        file: rel,
        rule: "svg-visual-craftsmanship",
        message: `${rel} looks like a simple geometric circle-face placeholder (${primitives} shapes). Build an articulated multi-part rig (head/torso/arms/legs SVGs) or a richly layered multi-shape illustration.`
      });
    } else if (isBackground && primitives < 5) {
      findings.push({
        severity: "error",
        file: rel,
        rule: "svg-visual-craftsmanship",
        message: `${rel} is an overly minimal flat/grid background (${primitives} shapes). Author layered sky gradients, horizon silhouettes, and environmental depth.`
      });
    } else if (!isUiOrTiny && !isSubPart && primitives < 3) {
      findings.push({
        severity: "warning",
        file: rel,
        rule: "svg-visual-detail",
        message: `${rel} uses only ${primitives} SVG primitive(s); enrich silhouettes, shading, or gradients.`
      });
    }
  }
  const allTscnEntries = Object.entries(files).filter(([k]) => k.endsWith(".tscn"));
  const allTscnText = allTscnEntries.map(([, v]) => v).join("\n");
  const allGdText = Object.entries(files).filter(([k]) => k.endsWith(".gd")).map(([, v]) => v).join("\n");
  const is3DProject = /\b(Node3D|CharacterBody3D|RigidBody3D|StaticBody3D|MeshInstance3D|DirectionalLight3D|Camera3D|CSGBox3D|CSGCylinder3D|CSGSphere3D)\b/.test(
    allTscnText
  );
  let hasArticulatedCharacter = false;
  let hasParallaxWorld = false;
  let hasAtmosphereOrShader = false;
  let hasProceduralPBR = false;
  let hasOrganicBiome = false;
  let animationClipCount = 0;
  const animClipMatches = `${allTscnText}
${allGdText}`.match(/(?:add_animation\s*\(|\[sub_resource[^\]]*type="Animation")/g);
  animationClipCount = animClipMatches ? animClipMatches.length : 0;
  const loopAnimRegex = /for\s+\w+\s+in\s+\[([^\]]+)\]:[\s\S]{0,1200}?\.add_animation\s*\(/g;
  let loopMatch;
  while ((loopMatch = loopAnimRegex.exec(allGdText)) !== null) {
    const quotedItems = loopMatch[1].match(/["'][^"']+["']/g);
    if (quotedItems && quotedItems.length > 1) {
      animationClipCount += quotedItems.length - 1;
    }
  }
  if (is3DProject) {
    const meshNodeCount = (allTscnText.match(/type="(MeshInstance3D|MultiMeshInstance3D|CSGBox3D|CSGCylinder3D|CSGSphere3D|CSGTorus3D)"/g) || []).length;
    const proceduralMeshInGd = (allGdText.match(/(SurfaceTool\.new|ArrayMesh\.new|MeshDataTool\.new|BoxMesh\.new|SphereMesh\.new|CapsuleMesh\.new|CylinderMesh\.new|MultiMesh\.new|MultiMeshInstance3D\.new|HGBiomeWorldBuilder|HGPropKit|HGRigBuilder)/g) || []).length;
    const meshSubResCount = (allTscnText.match(
      /type="(BoxMesh|SphereMesh|CapsuleMesh|CylinderMesh|PlaneMesh|PrismMesh|TorusMesh|ArrayMesh)"/g
    ) || []).length + proceduralMeshInGd;
    const hasLight = /type="(DirectionalLight3D|OmniLight3D|SpotLight3D)"/.test(allTscnText) || /DirectionalLight3D\.new|OmniLight3D\.new/.test(allGdText);
    const hasWorldEnv = /type="WorldEnvironment"/.test(allTscnText) || /type="(Environment|ProceduralSkyMaterial|Sky)"/.test(allTscnText) || /WorldEnvironment\.new/.test(allGdText);
    const hasCam3D = /type="Camera3D"/.test(allTscnText) || /Camera3D\.new/.test(allGdText);
    const hasCollider3D = (/type="CollisionShape3D"/.test(allTscnText) || /CollisionShape3D\.new/.test(allGdText)) && (/type="(BoxShape3D|SphereShape3D|CapsuleShape3D|CylinderShape3D|ConcavePolygonShape3D|ConvexPolygonShape3D|HeightMapShape3D)"/.test(
      allTscnText
    ) || /(BoxShape3D|SphereShape3D|CapsuleShape3D|CylinderShape3D|ConcavePolygonShape3D|ConvexPolygonShape3D|HeightMapShape3D|create_trimesh_shape|create_convex_shape)/.test(
      allGdText
    ));
    const hasMaterial3D = /type="(StandardMaterial3D|ORMMaterial3D|ShaderMaterial)"/.test(allTscnText) || /StandardMaterial3D\.new\s*\(|ShaderMaterial\.new\s*\(|HGProceduralPBR/.test(allGdText);
    const has3DScriptMotion = /(move_and_slide|velocity|rotate|basis|Transform3D|position|VisualRig|Skeleton3D|AnimationPlayer|HGRigBuilder)/i.test(
      allGdText
    );
    const hasParticles3D = /type="(CPUParticles3D|GPUParticles3D)"/.test(allTscnText) || /(CPUParticles3D|GPUParticles3D)/.test(allGdText);
    hasProceduralPBR = /(ImageTexture\.create_from_image|normal_texture|roughness_texture|HGProceduralPBR)/.test(allGdText) || /(albedo_texture|normal_texture|roughness_texture)/.test(allTscnText) || shaderFiles.length > 0 && sceneAndScriptText.includes("ShaderMaterial");
    hasOrganicBiome = /(MultiMeshInstance3D|HGBiomeWorldBuilder|scatter_grass|create_varied_tree)/.test(allGdText) || /SurfaceTool|FastNoiseLite/.test(allGdText) && /(tree|grass|foliage|canopy|river|terrain)/i.test(allGdText);
    const char3DScenes = scenes.filter(
      (s) => s.nodes.some((n) => n.type === "CharacterBody3D" || n.type === "RigidBody3D")
    );
    const rig3DRich = /(HGRigBuilder\.build_humanoid_rig|VisualRig|LeftArm|RightArm|LeftLeg|RightLeg|Skeleton3D)/.test(allGdText) || char3DScenes.some((s) => {
      const meshes = s.nodes.filter(
        (n) => ["MeshInstance3D", "CSGBox3D", "CSGSphere3D", "CSGCylinder3D"].includes(n.type)
      );
      return meshes.length >= 2 || s.nodes.some((n) => /VisualRig|Skeleton3D|AnimationPlayer|BoneAttachment3D/i.test(n.name) || ["Skeleton3D", "BoneAttachment3D"].includes(n.type));
    });
    hasArticulatedCharacter = (char3DScenes.length === 0 ? meshNodeCount + proceduralMeshInGd >= 3 : rig3DRich) && has3DScriptMotion;
    hasParallaxWorld = hasWorldEnv && meshNodeCount + proceduralMeshInGd >= 4 && meshSubResCount >= 2;
    hasAtmosphereOrShader = hasLight && (hasWorldEnv || hasParticles3D) || shaderFiles.length > 0 && sceneAndScriptText.includes("ShaderMaterial");
    const pinkWashMatch = /(?:fog_light_color|sky_horizon_color|sky_top_color)\s*=\s*Color\(\s*(0\.[89]\d*|1(?:\.0+)?)\s*,\s*0\.[0-3]\d*\s*,\s*(0\.[6-9]\d*|1(?:\.0+)?)/.exec(
      `${allTscnText}
${allGdText}`
    );
    if (pinkWashMatch) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "no-magenta-wash",
        message: "Avoid overly saturated pink/magenta sky or fog wash; use balanced natural/atmospheric lighting colors."
      });
    }
    if (!hasLight || !hasCam3D) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-depth-3d",
        message: "3D game scenes must include Camera3D and at least one 3D light (DirectionalLight3D/OmniLight3D/SpotLight3D)."
      });
    }
    if (!hasWorldEnv) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-environment-3d",
        message: "3D game scenes must include a WorldEnvironment with Environment/ProceduralSkyMaterial for sky, ambient lighting, and depth."
      });
    }
    if (meshNodeCount + proceduralMeshInGd < 4 || meshSubResCount < 2) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-terrain-3d",
        message: `3D project needs >= 4 3D mesh/procedural nodes and explicit mesh sub-resources (BoxMesh/SphereMesh/CylinderMesh/PlaneMesh/SurfaceTool); found ${meshNodeCount + proceduralMeshInGd} and ${meshSubResCount} mesh resources.`
      });
    }
    if (!hasCollider3D) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "physics-collider-3d",
        message: "3D scenes must include CollisionShape3D with concrete 3D shape resources (BoxShape3D/CapsuleShape3D/SphereShape3D/CylinderShape3D or create_trimesh_shape)."
      });
    }
    if (!hasMaterial3D) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "material-3d",
        message: "3D scenes must style meshes using StandardMaterial3D, ORMMaterial3D, or ShaderMaterial sub-resources."
      });
    }
    if (!hasProceduralPBR) {
      findings.push({
        severity: "warning",
        file: "scripts/",
        rule: "pbr-texture-detail",
        message: "Add procedural PBR maps (ImageTexture.create_from_image normal/roughness or HGProceduralPBR) or ShaderMaterials so 3D surfaces avoid flat plastic solid colors."
      });
    }
    if (char3DScenes.length > 0 && !rig3DRich) {
      findings.push({
        severity: "error",
        file: char3DScenes[0].path,
        rule: "character-rig-3d",
        message: `${char3DScenes[0].path} uses a single-mesh 3D character. Build an articulated multi-mesh VisualRig (head/torso/limbs or chassis/wings/thrusters).`
      });
    }
    if (!has3DScriptMotion) {
      findings.push({
        severity: "error",
        file: "scripts/",
        rule: "gameplay-logic-3d",
        message: "3D GDScript files must drive movement/rotation/camera/rig animation (move_and_slide, velocity, rotate, or Transform3D)."
      });
    }
  } else if (scenes.length > 0) {
    const charScenes = scenes.filter(
      (s) => s.nodes.some((n) => n.type === "CharacterBody2D")
    );
    const playerVisualRich = charScenes.some((s) => {
      const visualNodes = s.nodes.filter(
        (n) => ["Sprite2D", "AnimatedSprite2D", "Polygon2D", "Line2D"].includes(n.type)
      );
      const hasAnimNode = s.nodes.some(
        (n) => ["AnimationPlayer", "AnimatedSprite2D"].includes(n.type)
      );
      const hasRigFolder = s.nodes.some(
        (n) => /(rig|torso|head|arm|leg|cape|hull|wing|wheel|body)/i.test(n.name)
      );
      return hasAnimNode || visualNodes.length >= 3 && hasRigFolder || visualNodes.length >= 4;
    });
    const scriptAnimatesRig = /(AnimationPlayer|AnimatedSprite2D|\.play\(|sin\(|walk_phase|stride|bob|create_tween|VisualRig|Torso|Arm|Leg|\.rotation\s*=|\.scale\s*=)/i.test(
      allGdText
    );
    hasArticulatedCharacter = playerVisualRich && scriptAnimatesRig;
    if (charScenes.length > 0 && !playerVisualRich) {
      findings.push({
        severity: "error",
        file: charScenes[0].path,
        rule: "character-rig-anatomy",
        message: `${charScenes[0].path} uses a static single-sprite CharacterBody2D. Build an articulated VisualRig hierarchy (Shadow, BackLeg, BackArm, Torso, Head, FrontLeg, FrontArm or multi-part chassis) or AnimatedSprite2D/AnimationPlayer.`
      });
    }
    if (charScenes.length > 0 && !scriptAnimatesRig) {
      findings.push({
        severity: "error",
        file: "scripts/",
        rule: "character-animation-logic",
        message: "Character script must animate limbs/rig/sprites during idle, movement, jump, and hurt/win states (e.g., limb swing rotation, squash/stretch scale, AnimationPlayer, or AnimatedSprite2D)."
      });
    }
    const parallaxCount = (allTscnText.match(/type="ParallaxLayer"/g) || []).length;
    const hasParallaxBg = /type="ParallaxBackground"/.test(allTscnText) && parallaxCount >= 2;
    const namedBgLayers = scenes.reduce(
      (acc, s) => acc + s.nodes.filter(
        (n) => ["Sprite2D", "Polygon2D", "ColorRect", "TextureRect"].includes(n.type) && /(sky|horizon|parallax|mountain|cloud|city|forest|ruin|cave|distant|midground|backdrop|background)/i.test(
          n.name
        )
      ).length,
      0
    );
    hasParallaxWorld = hasParallaxBg || namedBgLayers >= 2;
    if (!hasParallaxWorld) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-parallax-depth",
        message: "Main world needs visual depth: add ParallaxBackground with at least 2 ParallaxLayers (sky/horizon + midground architecture/landscape) instead of a single flat background sprite."
      });
    }
    const levelGeometryCount = scenes.reduce(
      (acc, s) => acc + s.nodes.filter(
        (n) => ["StaticBody2D", "TileMapLayer", "TileMap"].includes(n.type) || ["Polygon2D", "Sprite2D", "Instance"].includes(n.type) && /(platform|ground|floor|terrain|wall|pillar|bridge|rock|tree|lamp|crate|prop|arch|building|ruin|ledge|tile|arena)/i.test(
          n.name
        )
      ).length,
      0
    );
    if (levelGeometryCount < 3) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-terrain-geometry",
        message: `World lacks playable terrain and environmental landmarks (found ${levelGeometryCount}). Add platforms, ground/floor geometry, walls, and thematic props.`
      });
    }
    const hasParticlesOrLight = /type="(CPUParticles2D|GPUParticles2D|PointLight2D|CanvasModulate|WorldEnvironment)"/.test(
      allTscnText
    ) || /CPUParticles2D|GPUParticles2D|PointLight2D/.test(allGdText);
    const hasAssignedShader = shaderFiles.length > 0 && sceneAndScriptText.includes("ShaderMaterial");
    hasAtmosphereOrShader = hasParticlesOrLight || hasAssignedShader;
    if (!hasAtmosphereOrShader) {
      findings.push({
        severity: "error",
        file: "scenes/",
        rule: "world-atmosphere-juice",
        message: "Add atmospheric lighting, particles (CPUParticles2D/GPUParticles2D), or an assigned .gdshader material so the world feels alive."
      });
    }
  }
  if (acceptanceCriteria && acceptanceCriteria.length > 0) {
    findings.push(...auditAcceptanceCoverage(files, acceptanceCriteria));
  }
  const hasError = findings.some((f) => f.severity === "error");
  const hasWarn = findings.some((f) => f.severity === "warning");
  return {
    status: hasError ? "failed" : hasWarn ? "passed_with_warnings" : "passed",
    checkedAt: Date.now(),
    fileCount: manifestPaths.size,
    sceneCount: scenes.length,
    scriptCount: gdFiles.length,
    shaderCount: shaderFiles.length,
    svgCount: svgFiles.length,
    findings,
    scenes,
    qualityMetrics: {
      dimension: is3DProject ? "3D" : "2D",
      hasArticulatedCharacter,
      hasParallaxWorld,
      hasAtmosphereOrShader,
      avgSvgPrimitives: svgFiles.length > 0 ? Math.round(totalSvgPrimitives / svgFiles.length * 10) / 10 : 0,
      hasProceduralPBR,
      hasShaderLibrary: libraryShaderHits > 0,
      hasOrganicBiome,
      animationClipCount
    }
  };
}
function probeGodotBinary() {
  const dataDir = path2.resolve(
    process.env.HIPERGAMES_DATA_DIR || path2.join(process.cwd(), ".hypergames_data")
  );
  const candidates = [];
  if (process.env.HIPERGAMES_GODOT_BIN) {
    candidates.push(process.env.HIPERGAMES_GODOT_BIN);
  }
  candidates.push(path2.join(dataDir, "bin", "godot"));
  for (const cmd of ["godot", "godot4"]) {
    try {
      const resolved = execFileSync2("which", [cmd], { encoding: "utf-8" }).trim();
      if (resolved) candidates.push(resolved);
    } catch {
    }
  }
  for (const bin of candidates) {
    try {
      fs2.accessSync(bin, fs2.constants.X_OK);
      const out = execFileSync2(bin, ["--version"], {
        encoding: "utf-8",
        timeout: 8e3
      }).trim();
      return {
        available: true,
        path: bin,
        version: out.split(/\r?\n/)[0] || "Godot 4.x",
        detail: `Godot binary detected at ${bin}`
      };
    } catch {
      continue;
    }
  }
  return {
    available: false,
    path: null,
    version: null,
    detail: "Godot headless binary not installed in this container runtime. Static GDScript 2.0 / TSCN / Shader audit ran instead; engine verification is honestly marked skipped."
  };
}
function probeGodotClassDB() {
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return {
      available: false,
      version: null,
      classes: [],
      detail: probe.detail
    };
  }
  const tmpDir = fs2.mkdtempSync(path2.join(os2.tmpdir(), "hg-classdb-"));
  try {
    fs2.writeFileSync(
      path2.join(tmpDir, "project.godot"),
      'config_version=5\n[application]\nconfig/name="hyperGames Probe"\n',
      "utf-8"
    );
    fs2.writeFileSync(
      path2.join(tmpDir, "probe.gd"),
      `extends SceneTree
func _initialize() -> void:
    var classes: Array[String] = []
    for c in ClassDB.get_class_list():
        classes.append(String(c))
    print("HG_BEGIN")
    print(JSON.stringify({"version": Engine.get_version_info().get("string", ""), "classes": classes}))
    print("HG_END")
    quit()
`,
      "utf-8"
    );
    const res = spawnSync2(
      probe.path,
      ["--headless", "--path", tmpDir, "--script", "res://probe.gd"],
      { encoding: "utf-8", timeout: 15e3 }
    );
    const combined = `${res.stdout || ""}
${res.stderr || ""}`;
    const match = /HG_BEGIN\s*(\{[\s\S]*?\})\s*HG_END/.exec(combined);
    if (res.status === 0 && match) {
      const parsed = JSON.parse(match[1]);
      return {
        available: true,
        version: parsed.version || probe.version,
        classes: Array.isArray(parsed.classes) ? parsed.classes : [],
        detail: "ClassDB read live from installed Godot engine."
      };
    }
    return {
      available: false,
      version: probe.version,
      classes: [],
      detail: `Failed to read ClassDB (exit ${res.status ?? -1}).`
    };
  } catch (err) {
    return {
      available: false,
      version: probe.version,
      classes: [],
      detail: `ClassDB probe error: ${err.message}`
    };
  } finally {
    fs2.rmSync(tmpDir, { recursive: true, force: true });
  }
}
var KNOWN_EDITOR_DIALOG_BUG = "Attempting to parent and popup a dialog that already has a parent.";
function extractEngineDiagnostics(text) {
  const errors = /* @__PURE__ */ new Set();
  const warnings = /* @__PURE__ */ new Set();
  for (const line of text.split(/\r?\n/)) {
    const scriptErr = /SCRIPT ERROR:\s*(.*)/.exec(line);
    if (scriptErr) {
      errors.add(`SCRIPT ERROR: ${scriptErr[1].trim()}`);
      continue;
    }
    const err = /(?<!SCRIPT )ERROR:\s*(.*)/.exec(line);
    if (err) {
      const msg = err[1].trim();
      if (!msg.startsWith(KNOWN_EDITOR_DIALOG_BUG)) {
        errors.add(msg);
      }
      continue;
    }
    const parseErr = /\bParse Error:\s*(.*)/.exec(line);
    if (parseErr) {
      errors.add(`Parse Error: ${parseErr[1].trim()}`);
      continue;
    }
    const warn = /WARNING:\s*(.*)/.exec(line);
    if (warn) {
      warnings.add(warn[1].trim());
    }
  }
  return {
    errors: Array.from(errors),
    warnings: Array.from(warnings)
  };
}
function cleanGodotLines(text) {
  const ansiRe = /\u001b\[[0-9;]*m/g;
  return text.split(/\r?\n/).map((line) => line.replace(ansiRe, "").trimEnd()).filter((line) => line.trim().length > 0);
}
function extractPlaytestFailures(text) {
  const failures = /* @__PURE__ */ new Set();
  for (const rawLine of cleanGodotLines(text)) {
    const line = rawLine.trim();
    if (/^(?:\[?(?:TEST[\s_]*)?FAIL(?:ED)?\]?\s*:|FAIL:\s|\[TEST[\s_]+FAIL\]|ASSERT(?:ION)?\s+FAIL(?:ED)?\b|TEST_FAILED\b)/i.test(
      line
    ) || /\[TEST[\s_]+FAIL\]/i.test(line)) {
      failures.add(line);
    }
  }
  return Array.from(failures);
}
function runGodotVerification(projectDir, log = () => {
}) {
  const startedAt = Date.now();
  const graphicalRenderSupported = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return {
      status: "skipped",
      stage: "probe",
      godotPath: null,
      godotVersion: null,
      detail: probe.detail,
      errors: [],
      warnings: [],
      playtestStatus: "skipped",
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: false,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: 0,
        playtestChecks: []
      },
      executionLogs: []
    };
  }
  const godot = probe.path;
  const executionLogs = [];
  const pushStageLog = (prefix, rawText) => {
    for (const ln of cleanGodotLines(rawText).slice(0, 50)) {
      executionLogs.push(`[${prefix}] ${ln}`);
    }
  };
  log(`Running real Godot headless import via ${godot} (${probe.version})...`);
  const imp = spawnSync2(
    godot,
    ["--headless", "--path", projectDir, "--import"],
    { encoding: "utf-8", timeout: 12e4 }
  );
  const impOut = `${imp.stdout || ""}
${imp.stderr || ""}`;
  pushStageLog("import", impOut);
  const impDiag = extractEngineDiagnostics(impOut);
  if (imp.status !== 0 || impDiag.errors.length > 0) {
    return {
      status: "failed",
      stage: "import",
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Godot --import failed (exit=${imp.status ?? -1}).`,
      errors: impDiag.errors.length > 0 ? impDiag.errors : [impOut.slice(-800)],
      warnings: impDiag.warnings,
      playtestStatus: "skipped",
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: false,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: 0,
        playtestChecks: []
      },
      executionLogs: executionLogs.slice(0, 140)
    };
  }
  const smokeFrames = 180;
  log(`Running Godot headless stability smoke test (${smokeFrames} frames)...`);
  const smoke = spawnSync2(
    godot,
    ["--headless", "--path", projectDir, "--quit-after", String(smokeFrames)],
    { encoding: "utf-8", timeout: 12e4 }
  );
  const smokeOut = `${smoke.stdout || ""}
${smoke.stderr || ""}`;
  pushStageLog("smoke", smokeOut);
  const smokeDiag = extractEngineDiagnostics(smokeOut);
  const allWarnings = Array.from(/* @__PURE__ */ new Set([...impDiag.warnings, ...smokeDiag.warnings]));
  if (smoke.status !== 0 || smokeDiag.errors.length > 0) {
    return {
      status: "failed",
      stage: "smoke",
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Godot smoke test (${smokeFrames} frames) failed (exit=${smoke.status ?? -1}).`,
      errors: smokeDiag.errors.length > 0 ? smokeDiag.errors : [smokeOut.slice(-800)],
      warnings: allWarnings,
      playtestStatus: "skipped",
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: false,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks: []
      },
      executionLogs: executionLogs.slice(0, 140)
    };
  }
  const playtestFile = path2.join(projectDir, "tests", "playtest.gd");
  if (!fs2.existsSync(playtestFile)) {
    return {
      status: allWarnings.length > 0 ? "ok_with_warnings" : "ok",
      stage: "complete",
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Import & ${smokeFrames}-frame smoke test passed; playtest driver missing.`,
      errors: [],
      warnings: allWarnings,
      playtestStatus: "skipped",
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: true,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks: []
      },
      executionLogs: executionLogs.slice(0, 140)
    };
  }
  log("Executing real Godot playtest driver (res://tests/playtest.gd)...");
  const pt = spawnSync2(
    godot,
    ["--headless", "--path", projectDir, "--script", "res://tests/playtest.gd"],
    { encoding: "utf-8", timeout: 12e4 }
  );
  const ptOut = `${pt.stdout || ""}
${pt.stderr || ""}`;
  pushStageLog("playtest", ptOut);
  const ptDiag = extractEngineDiagnostics(ptOut);
  const ptFailLines = extractPlaytestFailures(ptOut);
  const combinedPlaytestErrors = Array.from(/* @__PURE__ */ new Set([...ptDiag.errors, ...ptFailLines]));
  const combinedWarnings = Array.from(/* @__PURE__ */ new Set([...allWarnings, ...ptDiag.warnings]));
  const playtestChecks = cleanGodotLines(ptOut).filter(
    (ln) => /(HG_TEST|\[TEST|PASS|FAIL|ASSERT|OK:|PLAYTEST)/i.test(ln)
  );
  const passCount = playtestChecks.filter(
    (ln) => /\bPASS(?:ED)?\b|\[TEST PASS\]|OK:|_OK\b/i.test(ln) && !/^(?:\[?(?:TEST[\s_]*)?FAIL|FAIL:)|\[TEST[\s_]+FAIL\]/i.test(ln.trim())
  ).length;
  const playtestSrc = fs2.readFileSync(playtestFile, "utf-8");
  const expectedMultiChecks = (playtestSrc.match(/\[TEST PASS\]|\bPASS\b/gi) || []).length;
  if (pt.status !== 0 || combinedPlaytestErrors.length > 0 || expectedMultiChecks >= 3 && passCount < 3) {
    const errList = combinedPlaytestErrors.length > 0 ? combinedPlaytestErrors : expectedMultiChecks >= 3 && passCount < 3 ? [
      `Playtest exited prematurely after only ${passCount}/${expectedMultiChecks} expected PASS checks (check SceneTree._process returning true on frame 1).`
    ] : [ptOut.slice(-800)];
    return {
      status: "failed",
      stage: "playtest",
      godotPath: godot,
      godotVersion: probe.version,
      detail: `Playtest driver failed (${passCount} checks passed, exit=${pt.status ?? -1}).`,
      errors: errList,
      warnings: combinedWarnings,
      playtestStatus: "failed",
      graphicalRenderSupported,
      durationMs: Date.now() - startedAt,
      stages: {
        importOk: true,
        smokeOk: true,
        playtestOk: false,
        framesExecuted: smokeFrames,
        playtestChecks
      },
      executionLogs: executionLogs.slice(0, 140)
    };
  }
  return {
    status: combinedWarnings.length > 0 ? "ok_with_warnings" : "ok",
    stage: "complete",
    godotPath: godot,
    godotVersion: probe.version,
    detail: `Godot --import, ${smokeFrames}-frame smoke test, and playtest.gd passed${graphicalRenderSupported ? "" : " (headless logic/physics verified; no GPU display server on host)"}.`,
    errors: [],
    warnings: combinedWarnings,
    playtestStatus: "passed",
    graphicalRenderSupported,
    durationMs: Date.now() - startedAt,
    stages: {
      importOk: true,
      smokeOk: true,
      playtestOk: true,
      framesExecuted: smokeFrames,
      playtestChecks
    },
    executionLogs: executionLogs.slice(0, 140)
  };
}

// server/store.ts
import fs3 from "node:fs";
import path3 from "node:path";
var DATA_DIR = path3.resolve(
  process.env.HIPERGAMES_DATA_DIR || path3.join(process.cwd(), ".hypergames_data")
);
var JOBS_DIR = path3.join(DATA_DIR, "jobs");
var PROJECTS_DIR = path3.join(DATA_DIR, "projects");
var ARTIFACTS_DIR = path3.join(DATA_DIR, "artifacts");
var PROVIDER_FILE = path3.join(DATA_DIR, "provider.json");
var GITHUB_FILE = path3.join(DATA_DIR, "github.json");
var SECRET_RE = /(sk-[A-Za-z0-9_-]{6,}|gsk_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9_-]{10,}|github_pat_[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{6,})/g;
function redactSecrets(input) {
  if (!input) return input;
  return input.replace(SECRET_RE, "[REDACTED]");
}
function maskSecret(secret) {
  if (!secret) return null;
  if (secret.length <= 8) return "\u2022\u2022\u2022\u2022";
  return `${secret.slice(0, 4)}\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022${secret.slice(-4)}`;
}
function ensureDataDirs() {
  for (const dir of [DATA_DIR, JOBS_DIR, PROJECTS_DIR, ARTIFACTS_DIR]) {
    fs3.mkdirSync(dir, { recursive: true });
  }
}
function writeRestrictedJson(filePath, data) {
  ensureDataDirs();
  const tmp = `${filePath}.tmp`;
  fs3.writeFileSync(tmp, JSON.stringify(data, null, 2), {
    encoding: "utf-8",
    mode: 384
  });
  fs3.renameSync(tmp, filePath);
  try {
    fs3.chmodSync(filePath, 384);
  } catch {
  }
}
function loadExternalProvider() {
  ensureDataDirs();
  if (!fs3.existsSync(PROVIDER_FILE)) {
    return { mode: "gemini_builtin" };
  }
  try {
    const raw = JSON.parse(fs3.readFileSync(PROVIDER_FILE, "utf-8"));
    return {
      mode: raw?.mode === "openai_compatible" ? "openai_compatible" : "gemini_builtin",
      baseUrl: raw?.baseUrl,
      model: raw?.model,
      apiKey: raw?.apiKey,
      label: raw?.label,
      verified: Boolean(raw?.verified),
      lastCheckedAt: raw?.lastCheckedAt,
      lastError: raw?.lastError
    };
  } catch {
    return { mode: "gemini_builtin" };
  }
}
function saveExternalProvider(cfg) {
  writeRestrictedJson(PROVIDER_FILE, cfg);
}
function clearExternalProvider() {
  if (fs3.existsSync(PROVIDER_FILE)) {
    fs3.unlinkSync(PROVIDER_FILE);
  }
}
function loadGitHubConfig() {
  ensureDataDirs();
  if (!fs3.existsSync(GITHUB_FILE)) return {};
  try {
    return JSON.parse(fs3.readFileSync(GITHUB_FILE, "utf-8"));
  } catch {
    return {};
  }
}
function saveGitHubConfig(cfg) {
  writeRestrictedJson(GITHUB_FILE, cfg);
}
function clearGitHubConfig() {
  if (fs3.existsSync(GITHUB_FILE)) {
    fs3.unlinkSync(GITHUB_FILE);
  }
}
function getPublicGitHubStatus() {
  const cfg = loadGitHubConfig();
  return {
    configured: Boolean(cfg.token),
    username: cfg.username || null,
    avatarUrl: cfg.avatarUrl || null,
    tokenMasked: maskSecret(cfg.token),
    verifiedAt: cfg.verifiedAt || null
  };
}
var JobStore = class {
  constructor() {
    this.jobs = /* @__PURE__ */ new Map();
    this.loaded = false;
  }
  loadAll() {
    if (this.loaded) return;
    ensureDataDirs();
    const files = fs3.readdirSync(JOBS_DIR).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      try {
        const parsed = JSON.parse(
          fs3.readFileSync(path3.join(JOBS_DIR, file), "utf-8")
        );
        if (!parsed?.jobId) continue;
        if (parsed.status === "queued" || parsed.status === "running") {
          parsed.status = "error";
          parsed.step = "interrupted";
          parsed.error = "Process interrupted before completion. Use Retry to run again.";
          this.persist(parsed);
        }
        this.jobs.set(parsed.jobId, parsed);
      } catch {
      }
    }
    this.loaded = true;
  }
  persist(job) {
    ensureDataDirs();
    const filePath = path3.join(JOBS_DIR, `${job.jobId}.json`);
    const tmp = `${filePath}.tmp`;
    fs3.writeFileSync(tmp, JSON.stringify(job, null, 2), "utf-8");
    fs3.renameSync(tmp, filePath);
  }
  get(jobId) {
    this.loadAll();
    return this.jobs.get(jobId);
  }
  list() {
    this.loadAll();
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
  }
  save(job) {
    this.loadAll();
    job.updatedAt = Date.now();
    this.jobs.set(job.jobId, job);
    this.persist(job);
  }
  appendLog(job, level, message) {
    const now = /* @__PURE__ */ new Date();
    const timestamp = now.toISOString().slice(11, 19);
    job.logs.push({
      timestamp,
      level,
      stage: job.step,
      message: redactSecrets(message)
    });
    if (job.logs.length > 400) {
      job.logs = job.logs.slice(-400);
    }
    this.save(job);
  }
  delete(jobId) {
    this.loadAll();
    const existed = this.jobs.delete(jobId);
    const journalPath = path3.join(JOBS_DIR, `${jobId}.json`);
    if (fs3.existsSync(journalPath)) fs3.unlinkSync(journalPath);
    const projDir = path3.join(PROJECTS_DIR, jobId);
    if (fs3.existsSync(projDir)) fs3.rmSync(projDir, { recursive: true, force: true });
    const zipPath = path3.join(ARTIFACTS_DIR, `hipergames_${jobId}.zip`);
    if (fs3.existsSync(zipPath)) fs3.unlinkSync(zipPath);
    return existed;
  }
};
var jobStore = new JobStore();

// server/apkBridge.ts
function buildBridgeEnv() {
  const backendDir = path4.resolve(process.cwd(), "backend");
  const existingPyPath = process.env.PYTHONPATH;
  const pythonPath = existingPyPath ? `${backendDir}${path4.delimiter}${existingPyPath}` : backendDir;
  const godotProbe = probeGodotBinary();
  const env = {
    ...process.env,
    PYTHONPATH: pythonPath,
    HIPERGAMES_DATA_DIR: DATA_DIR
  };
  if (godotProbe.available && godotProbe.path) {
    env.HIPERGAMES_GODOT_BIN = godotProbe.path;
  }
  return env;
}
function getApkCliScriptPath() {
  return path4.resolve(process.cwd(), "backend", "hipergames", "apk_cli.py");
}
function parseJsonLine(stdout) {
  const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith("{") && lines[i].endsWith("}")) {
      try {
        return JSON.parse(lines[i]);
      } catch {
      }
    }
  }
  return null;
}
function probeApkToolchain() {
  if (!fs4.existsSync(getApkCliScriptPath())) {
    return null;
  }
  const backendDir = path4.resolve(process.cwd(), "backend");
  try {
    const res = spawnSync3("python3", ["-m", "hipergames.apk_cli", "doctor"], {
      cwd: backendDir,
      env: buildBridgeEnv(),
      encoding: "utf-8",
      timeout: 2e4
    });
    if (res.error || res.status !== 0) {
      return null;
    }
    const parsed = parseJsonLine(res.stdout || "");
    return parsed;
  } catch {
    return null;
  }
}
function runApkExport(projectDir, jobId, mode = "auto") {
  if (!fs4.existsSync(getApkCliScriptPath())) {
    return {
      status: "needs_setup",
      mode: null,
      path: null,
      errors: ["Python APK exporter bridge (backend/hipergames/apk_cli.py) is missing."],
      detail: "Missing backend/hipergames/apk_cli.py in workspace."
    };
  }
  const safeMode = mode === "builtin" || mode === "gradle" ? mode : "auto";
  const backendDir = path4.resolve(process.cwd(), "backend");
  const res = spawnSync3(
    "python3",
    [
      "-m",
      "hipergames.apk_cli",
      "export",
      "--project-dir",
      projectDir,
      "--job-id",
      jobId,
      "--mode",
      safeMode,
      "--no-download"
    ],
    {
      cwd: backendDir,
      env: buildBridgeEnv(),
      encoding: "utf-8",
      timeout: 3e5
    }
  );
  if (res.error) {
    return {
      status: "failed",
      mode: safeMode === "auto" ? null : safeMode,
      path: null,
      errors: [res.error.message],
      detail: `Failed to execute python3 apk_cli: ${res.error.message}`
    };
  }
  const parsed = parseJsonLine(res.stdout || "");
  if (!parsed) {
    const tail = `${res.stdout || ""}
${res.stderr || ""}`.trim().slice(-600);
    return {
      status: "failed",
      mode: safeMode === "auto" ? null : safeMode,
      path: null,
      errors: [tail || `apk_cli exited with code ${res.status ?? -1} without JSON output.`],
      detail: `APK bridge returned invalid output (exit=${res.status ?? -1}).`
    };
  }
  return parsed;
}

// server/bundleExporter.ts
import { execFileSync as execFileSync3 } from "node:child_process";
import crypto from "node:crypto";
import fs5 from "node:fs";
import path5 from "node:path";
var BUNDLE_FILENAME = "hypergames-studio-termux.tar.gz";
function buildTermuxBundle(forceRebuild = false) {
  ensureDataDirs();
  const root = process.cwd();
  const outPath = path5.join(ARTIFACTS_DIR, BUNDLE_FILENAME);
  const distDir = path5.join(root, "dist");
  const serverJs = path5.join(root, "server.js");
  if (!fs5.existsSync(distDir) || !fs5.existsSync(serverJs)) {
    execFileSync3("npm", ["run", "build"], {
      cwd: root,
      stdio: "pipe",
      timeout: 12e4
    });
  }
  const newestInputMtime = Math.max(
    fs5.statSync(distDir).mtimeMs,
    fs5.statSync(serverJs).mtimeMs,
    fs5.existsSync(path5.join(root, "install-termux.sh")) ? fs5.statSync(path5.join(root, "install-termux.sh")).mtimeMs : 0,
    fs5.existsSync(path5.join(root, "start-termux.sh")) ? fs5.statSync(path5.join(root, "start-termux.sh")).mtimeMs : 0
  );
  const existingMtime = fs5.existsSync(outPath) ? fs5.statSync(outPath).mtimeMs : 0;
  const shouldBuild = forceRebuild || !fs5.existsSync(outPath) || newestInputMtime > existingMtime;
  if (shouldBuild) {
    const candidates = [
      "dist",
      "server.js",
      "server.ts",
      "server",
      "src",
      "backend",
      ".hypergames_data/jobs",
      ".hypergames_data/projects",
      "package.json",
      "package-lock.json",
      "tsconfig.json",
      "vite.config.ts",
      "index.html",
      "metadata.json",
      ".env.example",
      "install-termux.sh",
      "start-termux.sh",
      "README-TERMUX.md"
    ].filter((rel) => fs5.existsSync(path5.join(root, rel)));
    const tmpOut = `${outPath}.tmp`;
    execFileSync3(
      "tar",
      [
        "--exclude=node_modules",
        "--exclude=.git",
        "--exclude=.godot",
        "--exclude=__pycache__",
        "--exclude=.hypergames_data/provider.json",
        "--exclude=.hypergames_data/github.json",
        "--exclude=.hypergames_data/bin",
        "--exclude=.hypergames_data/artifacts",
        "--exclude=*.tmp",
        "--exclude=public/assets/aistudio",
        "--transform=s,^,hypergames-studio/,",
        "-czf",
        tmpOut,
        ...candidates
      ],
      { cwd: root, stdio: "pipe", timeout: 6e4 }
    );
    fs5.renameSync(tmpOut, outPath);
  }
  const buf = fs5.readFileSync(outPath);
  const stat = fs5.statSync(outPath);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return {
    filename: BUNDLE_FILENAME,
    path: outPath,
    sizeBytes: stat.size,
    sha256,
    createdAt: stat.mtimeMs,
    includesDist: fs5.existsSync(distDir),
    includesServerJs: fs5.existsSync(serverJs),
    includesPythonBackend: fs5.existsSync(path5.join(root, "backend"))
  };
}

// server/diagnostics.ts
import { execFileSync as execFileSync4 } from "node:child_process";
import fs6 from "node:fs";
import path6 from "node:path";
function whichCmd(cmd) {
  try {
    const out = execFileSync4("which", [cmd], { encoding: "utf-8" }).trim();
    return out || null;
  } catch {
    return null;
  }
}
function collectHostDiagnostics() {
  const godotBinary = probeGodotBinary();
  const apkDoctor = probeApkToolchain();
  const extProvider = loadExternalProvider();
  const geminiReady = Boolean(process.env.GEMINI_API_KEY);
  const geminiModel = process.env.HIPERGAMES_GEMINI_MODEL || "gemini-3.6-flash";
  let activeEngineLabel = "Not configured";
  if (extProvider.mode === "openai_compatible" && extProvider.apiKey && extProvider.baseUrl) {
    activeEngineLabel = `${extProvider.label || "OpenAI-Compatible"} (${extProvider.model || "custom"})`;
  } else if (geminiReady) {
    activeEngineLabel = `Gemini Authoring Engine (${geminiModel})`;
  }
  return {
    checkedAt: Date.now(),
    nodeVersion: process.version,
    geminiEngineReady: geminiReady,
    geminiModel,
    activeEngineLabel,
    godotBinary,
    toolchains: {
      git: whichCmd("git"),
      python3: whichCmd("python3"),
      java: whichCmd("java"),
      gradle: whichCmd("gradle")
    },
    pythonBackendPresent: fs6.existsSync(path6.join(process.cwd(), "backend", "hipergames", "main.py")),
    apkDoctor,
    storageDir: DATA_DIR,
    jobCount: jobStore.list().length
  };
}

// server/githubPublisher.ts
import fs7 from "node:fs";
import path7 from "node:path";
var GH_API = process.env.HIPERGAMES_GH_API || "https://api.github.com";
var MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
var BLOB_BATCH_SIZE = 5;
function ghHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "hyperGames-Studio",
    "Content-Type": "application/json"
  };
}
async function verifyAndSaveGitHubToken(token) {
  const trimmed = token.trim().replace(/^(Bearer|token)\s+/i, "").trim();
  if (!trimmed) {
    return { ok: false, error: "El token de GitHub no puede estar vac\xEDo." };
  }
  try {
    const resp = await fetch(`${GH_API}/user`, {
      headers: ghHeaders(trimmed)
    });
    const rawBody = await resp.text();
    let data = {};
    try {
      data = JSON.parse(rawBody);
    } catch {
    }
    if (!resp.ok) {
      const ghMsg = data.message ? `: ${data.message}` : "";
      return {
        ok: false,
        error: resp.status === 401 ? `Token de GitHub inv\xE1lido o expirado (HTTP 401${ghMsg}).` : `GitHub rechaz\xF3 la autenticaci\xF3n (HTTP ${resp.status}${ghMsg}).`
      };
    }
    if (!data.login) {
      return { ok: false, error: "Respuesta inesperada de GitHub /user." };
    }
    const scopeHeader = resp.headers.get("x-oauth-scopes");
    const scopes = scopeHeader ? scopeHeader.split(",").map((s) => s.trim()).filter(Boolean) : [];
    if ((trimmed.startsWith("ghp_") || trimmed.startsWith("gho_")) && scopeHeader !== null && !scopes.includes("repo") && !scopes.includes("public_repo")) {
      return {
        ok: false,
        error: `El token de @${data.login} es v\xE1lido pero no tiene permiso 'repo' (scopes actuales: ${scopes.join(", ") || "ninguno"}). Genera uno marcando la casilla 'repo'.`
      };
    }
    saveGitHubConfig({
      token: trimmed,
      username: data.login,
      avatarUrl: data.avatar_url,
      verifiedAt: Date.now()
    });
    return { ok: true, username: data.login, avatarUrl: data.avatar_url, scopes };
  } catch (err) {
    return { ok: false, error: `Error de red al conectar con GitHub: ${err.message}` };
  }
}
function disconnectGitHub() {
  clearGitHubConfig();
}
function slugifyRepoName(title, jobId) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return `hypergames-${base || "game"}-${jobId.slice(-6)}`.replace(/--+/g, "-");
}
var EXCLUDED_DIRS = /* @__PURE__ */ new Set([
  ".aistudio",
  ".godot",
  ".git",
  "node_modules",
  "dist",
  "__pycache__"
]);
var EXCLUDED_WORKSPACE_PATHS = /* @__PURE__ */ new Set([
  ".env",
  ".env.local",
  ".env.production",
  "server.js",
  "public/assets/aistudio",
  ".hypergames_data/provider.json",
  ".hypergames_data/github.json",
  ".hypergames_data/bin",
  ".hypergames_data/artifacts"
]);
function collectWorkspaceUploadFiles(dir, root, excludeWorkspaceNoise = false) {
  const filesMap = /* @__PURE__ */ new Map();
  const skippedFiles = [];
  const walk = (currentDir) => {
    for (const entry of fs7.readdirSync(currentDir, { withFileTypes: true })) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const full = path7.join(currentDir, entry.name);
      const rel = path7.relative(root, full).replace(/\\/g, "/");
      if (excludeWorkspaceNoise && (EXCLUDED_WORKSPACE_PATHS.has(rel) || rel.startsWith("public/assets/aistudio/") || rel.startsWith(".hypergames_data/bin/") || rel.startsWith(".hypergames_data/artifacts/") || rel.endsWith(".tmp"))) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const buf = fs7.readFileSync(full);
        if (buf.length <= MAX_UPLOAD_BYTES) {
          filesMap.set(rel, buf);
        } else {
          skippedFiles.push(`${rel} (${(buf.length / (1024 * 1024)).toFixed(1)} MB)`);
        }
      }
    }
  };
  walk(dir);
  return { filesMap, skippedFiles };
}
async function createBlobWithRetry(owner, repo, headers, relPath, buf) {
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const blobRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/blobs`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        content: buf.toString("base64"),
        encoding: "base64"
      })
    });
    if (blobRes.ok) {
      const blobData = await blobRes.json();
      return {
        path: relPath,
        mode: "100644",
        type: "blob",
        sha: blobData.sha
      };
    }
    lastStatus = blobRes.status;
    if (blobRes.status < 500 && blobRes.status !== 403 && blobRes.status !== 429) {
      break;
    }
    await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  throw new Error(`Error al subir ${relPath} (HTTP ${lastStatus}).`);
}
async function pushFilesToRepo(params) {
  const {
    owner,
    token,
    repo,
    isPrivate,
    description,
    commitMessage,
    filesMap,
    skippedFiles = [],
    includedProjects = []
  } = params;
  const headers = ghHeaders(token);
  const repoRes = await fetch(`${GH_API}/repos/${owner}/${repo}`, { headers });
  let defaultBranch = "main";
  if (repoRes.status === 404) {
    const createRes = await fetch(`${GH_API}/user/repos`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: repo,
        private: isPrivate,
        auto_init: true,
        description
      })
    });
    if (!createRes.ok) {
      const errTxt = await createRes.text();
      const hint = createRes.status === 403 ? " Verifica que tu token tenga permiso repo (cl\xE1sico) o Administration + Contents Write (fine-grained)." : "";
      throw new Error(`No se pudo crear el repositorio (${createRes.status}): ${errTxt.slice(0, 200)}${hint}`);
    }
    const created = await createRes.json();
    defaultBranch = created.default_branch || "main";
  } else if (!repoRes.ok) {
    throw new Error(`No se pudo inspeccionar el repositorio (HTTP ${repoRes.status}).`);
  } else {
    const existing = await repoRes.json();
    defaultBranch = existing.default_branch || "main";
  }
  const refRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/ref/heads/${defaultBranch}`,
    { headers }
  );
  if (!refRes.ok) {
    throw new Error(
      `La rama '${defaultBranch}' no est\xE1 inicializada en GitHub (HTTP ${refRes.status}).`
    );
  }
  const refData = await refRes.json();
  const parentSha = refData.object.sha;
  const commitRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/commits/${parentSha}`,
    { headers }
  );
  if (!commitRes.ok) {
    throw new Error(`No se pudo leer el commit padre (HTTP ${commitRes.status}).`);
  }
  const commitData = await commitRes.json();
  const entries = Array.from(filesMap.entries());
  const treeEntries = [];
  for (let i = 0; i < entries.length; i += BLOB_BATCH_SIZE) {
    const batch = entries.slice(i, i + BLOB_BATCH_SIZE);
    const uploaded = await Promise.all(
      batch.map(([relPath, buf]) => createBlobWithRetry(owner, repo, headers, relPath, buf))
    );
    treeEntries.push(...uploaded);
  }
  const treeRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/trees`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      base_tree: commitData.tree.sha,
      tree: treeEntries
    })
  });
  if (!treeRes.ok) {
    throw new Error(`Error al crear \xE1rbol Git (HTTP ${treeRes.status}).`);
  }
  const treeData = await treeRes.json();
  const newCommitRes = await fetch(`${GH_API}/repos/${owner}/${repo}/git/commits`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: commitMessage,
      tree: treeData.sha,
      parents: [parentSha]
    })
  });
  if (!newCommitRes.ok) {
    throw new Error(`Error al crear commit Git (HTTP ${newCommitRes.status}).`);
  }
  const newCommit = await newCommitRes.json();
  const updateRefRes = await fetch(
    `${GH_API}/repos/${owner}/${repo}/git/refs/heads/${defaultBranch}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ sha: newCommit.sha })
    }
  );
  if (!updateRefRes.ok) {
    throw new Error(`Error al actualizar rama (HTTP ${updateRefRes.status}).`);
  }
  return {
    status: "published",
    owner,
    repo,
    url: `https://github.com/${owner}/${repo}`,
    commitSha: newCommit.sha,
    branch: defaultBranch,
    publishedAt: Date.now(),
    uploadedFiles: treeEntries.length,
    includedProjects,
    skippedFiles: skippedFiles.length > 0 ? skippedFiles : void 0
  };
}
async function publishJobToGitHub(jobId, title, options) {
  const cfg = loadGitHubConfig();
  if (!cfg.token || !cfg.username) {
    throw new Error("GitHub no est\xE1 conectado. Guarda y verifica un Personal Access Token primero.");
  }
  const projectDir = path7.join(PROJECTS_DIR, jobId);
  if (!fs7.existsSync(projectDir)) {
    throw new Error("Los archivos del proyecto generado no est\xE1n en disco.");
  }
  const repo = (options.repoName || slugifyRepoName(title, jobId)).replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 80);
  const { filesMap, skippedFiles } = collectWorkspaceUploadFiles(projectDir, projectDir, false);
  return pushFilesToRepo({
    owner: cfg.username,
    token: cfg.token,
    repo,
    isPrivate: Boolean(options.isPrivate ?? true),
    description: `Godot 4 project authored by hyperGames Studio (${title})`,
    commitMessage: options.commitMessage || `hyperGames: publish ${title} (${jobId})`,
    filesMap,
    skippedFiles,
    includedProjects: [jobId]
  });
}
async function publishWorkspaceToGitHub(options) {
  const cfg = loadGitHubConfig();
  if (!cfg.token || !cfg.username) {
    throw new Error("GitHub no est\xE1 conectado. Guarda y verifica un Personal Access Token primero.");
  }
  const root = process.cwd();
  const repo = (options.repoName || "hypergames-studio").replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 80);
  const { filesMap, skippedFiles } = collectWorkspaceUploadFiles(root, root, true);
  const includedProjects = fs7.existsSync(PROJECTS_DIR) ? fs7.readdirSync(PROJECTS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  return pushFilesToRepo({
    owner: cfg.username,
    token: cfg.token,
    repo,
    isPrivate: Boolean(options.isPrivate ?? true),
    description: "hyperGames Studio \u2014 Godot 4 Autonomous Authoring Control Plane",
    commitMessage: options.commitMessage || "hyperGames Studio: full platform source + generated projects",
    filesMap,
    skippedFiles,
    includedProjects
  });
}

// server/llmEngine.ts
import fs10 from "node:fs";
import path10 from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

// server/packager.ts
import crypto2 from "node:crypto";
import fs8 from "node:fs";
import path8 from "node:path";
import JSZip from "jszip";
function collectFiles(dir, root, zip) {
  const entries = fs8.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".godot" || entry.name === ".git") continue;
    const full = path8.join(dir, entry.name);
    const rel = path8.relative(root, full).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      collectFiles(full, root, zip);
    } else if (entry.isFile()) {
      zip.file(rel, fs8.readFileSync(full));
    }
  }
}
async function packageProjectZip(projectDir, jobId) {
  ensureDataDirs();
  const zip = new JSZip();
  collectFiles(projectDir, projectDir, zip);
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
  const filename = `hipergames_${jobId}.zip`;
  const zipPath = path8.join(ARTIFACTS_DIR, filename);
  const tmpPath = `${zipPath}.tmp`;
  fs8.writeFileSync(tmpPath, buffer);
  fs8.renameSync(tmpPath, zipPath);
  const sha256 = crypto2.createHash("sha256").update(buffer).digest("hex");
  return {
    zipPath,
    info: {
      filename,
      sizeBytes: buffer.length,
      sha256,
      createdAt: Date.now()
    }
  };
}

// server/visualEvaluator.ts
import { spawnSync as spawnSync4 } from "node:child_process";
import fs9 from "node:fs";
import os3 from "node:os";
import path9 from "node:path";
import zlib from "node:zlib";
function decodePngToRgba(pngBuf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (pngBuf.length < 33 || !pngBuf.subarray(0, 8).equals(sig)) {
    throw new Error("Invalid PNG signature.");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  const idatChunks = [];
  let palette = null;
  while (offset + 8 <= pngBuf.length) {
    const length = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > pngBuf.length) break;
    const chunkData = pngBuf.subarray(dataStart, dataEnd);
    if (type === "IHDR") {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === "PLTE") {
      palette = new Uint8Array(chunkData);
    } else if (type === "IDAT") {
      idatChunks.push(chunkData);
    } else if (type === "IEND") {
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
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  if (bpp === 0) {
    throw new Error(`Unsupported PNG colorType=${colorType}.`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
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
      if (filter === 1) out = val + left & 255;
      else if (filter === 2) out = val + up & 255;
      else if (filter === 3) out = val + Math.floor((left + up) / 2) & 255;
      else if (filter === 4) out = val + paeth(left, up, upLeft) & 255;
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
function analyzeRgbaFrameBuffer(rgba, width, height, angle = "orbit", thumbnailDataUrl) {
  const totalPixels = Math.max(1, width * height);
  const step = totalPixels > 8e4 ? 4 : 1;
  let sumLum = 0;
  let sumLumSq = 0;
  let magentaCount = 0;
  let topLum = 0;
  let topCount = 0;
  let botLum = 0;
  let botCount = 0;
  let sampled = 0;
  const colorBuckets = /* @__PURE__ */ new Set();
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
      const bucket = rgba[idx] >> 5 << 6 | rgba[idx + 1] >> 5 << 3 | rgba[idx + 2] >> 5;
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
  const notes = [];
  let status = "passed";
  if (meanBrightness < 0.05) {
    status = "failed";
    notes.push("Frame is nearly black (mean brightness < 5%); check scene lighting or camera aim.");
  } else if (meanBrightness > 0.94) {
    status = "failed";
    notes.push("Frame is overexposed / blown out white (mean brightness > 94%).");
  }
  if (contrastStdDev < 0.03 || uniqueQuantizedColors < 6) {
    status = "failed";
    notes.push("Flat / blank render detected (very low contrast or fewer than 6 color buckets).");
  }
  if (magentaRatio > 0.28) {
    status = "failed";
    notes.push(`Excessive magenta/pink wash (${Math.round(magentaRatio * 100)}% of pixels).`);
  } else if (magentaRatio > 0.12 && status === "passed") {
    status = "warnings";
    notes.push(`Moderate magenta tint (${Math.round(magentaRatio * 100)}% of pixels).`);
  }
  if (status === "passed" && notes.length === 0) {
    notes.push("Healthy exposure, color diversity, and contrast balance.");
  }
  return {
    angle,
    width,
    height,
    meanBrightness: Math.round(meanBrightness * 1e3) / 1e3,
    contrastStdDev: Math.round(contrastStdDev * 1e3) / 1e3,
    magentaRatio: Math.round(magentaRatio * 1e3) / 1e3,
    skyTopBrightness: Math.round(skyTopBrightness * 1e3) / 1e3,
    groundBottomBrightness: Math.round(groundBottomBrightness * 1e3) / 1e3,
    uniqueQuantizedColors,
    status,
    notes,
    thumbnailDataUrl
  };
}
function analyzePngDataUrl(dataUrlOrBase64, angle = "orbit") {
  const b64 = dataUrlOrBase64.replace(/^data:image\/png;base64,/i, "").trim();
  const buf = Buffer.from(b64, "base64");
  const { width, height, rgba } = decodePngToRgba(buf);
  return analyzeRgbaFrameBuffer(rgba, width, height, angle, dataUrlOrBase64.startsWith("data:") ? dataUrlOrBase64 : void 0);
}
function buildHeadlessTelemetryScript() {
  return `extends SceneTree

var _metrics := {}

func _collect_aabb(node: Node, out_box: Array) -> void:
	if node is VisualInstance3D and not (node is MultiMeshInstance3D):
		var mi := node as VisualInstance3D
		var ab := mi.get_aabb()
		if ab.size.length() > 0.0001:
			var corners := [
				ab.position,
				ab.position + Vector3(ab.size.x, 0, 0),
				ab.position + Vector3(0, ab.size.y, 0),
				ab.position + Vector3(0, 0, ab.size.z),
				ab.position + Vector3(ab.size.x, ab.size.y, 0),
				ab.position + Vector3(ab.size.x, 0, ab.size.z),
				ab.position + Vector3(0, ab.size.y, ab.size.z),
				ab.position + ab.size
			]
			var xf := (node as Node3D).global_transform
			for c in corners:
				var wc: Vector3 = xf * c
				if out_box.is_empty():
					out_box.append(AABB(wc, Vector3.ZERO))
				else:
					var cur: AABB = out_box[0]
					out_box[0] = cur.expand(wc)
	for ch in node.get_children():
		_collect_aabb(ch, out_box)

func _is_magenta(c: Color) -> bool:
	return c.r > 0.72 and c.b > 0.58 and c.g < 0.35

func _inspect_tree(root_node: Node) -> Dictionary:
	var queue: Array[Node] = [root_node]
	var is_3d := root_node is Node3D
	var mesh_count := 0
	var multimesh_count := 0
	var multimesh_instances := 0
	var meshes_with_mat := 0
	var missing_mat: Array[String] = []
	var shader_mats := 0
	var pbr_textures := 0
	var cam_count := 0
	var light_count := 0
	var has_shadow := false
	var world_env_count := 0
	var fog_density := 0.0
	var magenta_wash := false
	var anim_players := 0
	var anim_clips: Array[String] = []
	var skel_count := 0
	var joint_count := 0
	var player_node: Node3D = null
	var tree_nodes: Array[Node3D] = []

	while not queue.is_empty():
		var n: Node = queue.pop_front()
		for ch in n.get_children():
			queue.append(ch)
		if n is Node3D:
			is_3d = true
			var lname := n.name.to_lower()
			if player_node == null and (n is CharacterBody3D or "player" in lname):
				player_node = n as Node3D
			if "tree" in lname and not ("terrain" in lname) and n.get_parent() != null and (n.get_parent() == root_node or "world" in n.get_parent().name.to_lower() or "trees" in n.get_parent().name.to_lower()):
				tree_nodes.append(n as Node3D)
			if "arm" in lname or "leg" in lname or "torso" in lname or "head" in lname or "hips" in lname or "shoulder" in lname:
				joint_count += 1
		if n is MeshInstance3D:
			mesh_count += 1
			var mi := n as MeshInstance3D
			var mat: Material = mi.material_override
			if mat == null and mi.mesh != null and mi.mesh.get_surface_count() > 0:
				mat = mi.get_active_material(0)
			if mat != null:
				meshes_with_mat += 1
				if mat is ShaderMaterial:
					shader_mats += 1
				elif mat is StandardMaterial3D:
					var sm := mat as StandardMaterial3D
					if sm.albedo_texture != null:
						pbr_textures += 1
					if sm.normal_texture != null:
						pbr_textures += 1
					if sm.roughness_texture != null:
						pbr_textures += 1
			else:
				missing_mat.append(n.name)
		elif n is MultiMeshInstance3D:
			multimesh_count += 1
			var mmi := n as MultiMeshInstance3D
			if mmi.multimesh != null:
				var vc := mmi.multimesh.visible_instance_count
				multimesh_instances += vc if vc >= 0 else mmi.multimesh.instance_count
			var mmat := mmi.material_override
			if mmat is ShaderMaterial:
				shader_mats += 1
		elif n is Camera3D or n is Camera2D:
			cam_count += 1
		elif n is DirectionalLight3D:
			light_count += 1
			var dl := n as DirectionalLight3D
			if dl.shadow_enabled:
				has_shadow = true
			if _is_magenta(dl.light_color):
				magenta_wash = true
		elif n is OmniLight3D or n is SpotLight3D:
			light_count += 1
		elif n is WorldEnvironment:
			world_env_count += 1
			var we := n as WorldEnvironment
			if we.environment != null:
				fog_density = we.environment.fog_density
				if _is_magenta(we.environment.fog_light_color) or _is_magenta(we.environment.ambient_light_color):
					magenta_wash = true
				if we.environment.sky != null and we.environment.sky.sky_material is ProceduralSkyMaterial:
					var psm := we.environment.sky.sky_material as ProceduralSkyMaterial
					if _is_magenta(psm.sky_horizon_color) or _is_magenta(psm.sky_top_color):
						magenta_wash = true
		elif n is AnimationPlayer:
			anim_players += 1
			var ap := n as AnimationPlayer
			for aname in ap.get_animation_list():
				anim_clips.append(String(aname))
		elif n is Skeleton3D:
			skel_count += 1

	var world_box_arr: Array = []
	_collect_aabb(root_node, world_box_arr)
	var world_size := Vector3.ZERO
	if not world_box_arr.is_empty():
		world_size = (world_box_arr[0] as AABB).size

	var player_gap := -999.0
	var has_player_gap := false
	var floating_entities: Array[String] = []
	if is_3d and root_node is Node3D:
		var space := (root_node as Node3D).get_world_3d().direct_space_state
		if player_node != null and space != null:
			var p_box_arr: Array = []
			_collect_aabb(player_node, p_box_arr)
			var min_y := player_node.global_position.y
			if not p_box_arr.is_empty():
				min_y = (p_box_arr[0] as AABB).position.y
			var from_pt := player_node.global_position + Vector3(0, 8.0, 0)
			var to_pt := player_node.global_position + Vector3(0, -40.0, 0)
			var q := PhysicsRayQueryParameters3D.create(from_pt, to_pt)
			if player_node is CollisionObject3D:
				var p_rids: Array[RID] = [(player_node as CollisionObject3D).get_rid()]
				q.exclude = p_rids
			var hit := space.intersect_ray(q)
			if not hit.is_empty():
				var ground_y: float = (hit["position"] as Vector3).y
				player_gap = min_y - ground_y
				has_player_gap = true
				if player_gap > 0.75 or player_gap < -0.65:
					floating_entities.append("%s (gap=%.2fm)" % [player_node.name, player_gap])

		for tn in tree_nodes.slice(0, 12):
			if space == null:
				break
			var q2 := PhysicsRayQueryParameters3D.create(tn.global_position + Vector3(0, 4.0, 0), tn.global_position + Vector3(0, -20.0, 0))
			var rids: Array[RID] = []
			for sub in tn.get_children():
				if sub is CollisionObject3D:
					rids.append((sub as CollisionObject3D).get_rid())
			q2.exclude = rids
			var hit2 := space.intersect_ray(q2)
			if not hit2.is_empty():
				var hit_pos2: Vector3 = hit2["position"]
				var t_gap: float = tn.global_position.y - hit_pos2.y
				if absf(t_gap) > 0.85:
					floating_entities.append("%s (gap=%.2fm)" % [tn.name, t_gap])

	return {
		"dimension": "3D" if is_3d else "2D",
		"meshNodeCount": mesh_count,
		"multiMeshCount": multimesh_count,
		"multiMeshInstancesTotal": multimesh_instances,
		"meshesWithMaterialCount": meshes_with_mat,
		"meshesMissingMaterial": missing_mat.slice(0, 12),
		"shaderMaterialCount": shader_mats,
		"pbrTextureCount": pbr_textures,
		"cameraCount": cam_count,
		"lightCount": light_count,
		"hasDirectionalShadow": has_shadow,
		"hasWorldEnvironment": world_env_count > 0,
		"fogDensity": fog_density,
		"magentaWashDetected": magenta_wash,
		"animationPlayersCount": anim_players,
		"animationClipNames": anim_clips.slice(0, 16),
		"skeletonCount": skel_count,
		"rigJointCount": joint_count,
		"worldBoundsSize": [world_size.x, world_size.y, world_size.z],
		"playerGroundGap": player_gap if has_player_gap else null,
		"floatingEntityCount": floating_entities.size(),
		"floatingEntities": floating_entities.slice(0, 10),
	}

func _initialize() -> void:
	var main_scene_path := String(ProjectSettings.get_setting("application/run/main_scene", "res://scenes/main.tscn"))
	var packed = load(main_scene_path)
	if packed == null or not (packed is PackedScene):
		print("HG_VISUAL_ERR: Failed to load main scene: " + main_scene_path)
		quit(1)
		return
	var inst: Node = packed.instantiate()
	get_root().add_child(inst)
	for _i in range(10):
		await physics_frame
		await process_frame
	var report := _inspect_tree(inst)
	print("HG_VISUAL_BEGIN")
	print(JSON.stringify(report))
	print("HG_VISUAL_END")
	quit(0)
`;
}
function runGodotVisualTelemetry(projectDir) {
  const probe = probeGodotBinary();
  if (!probe.available || !probe.path) {
    return null;
  }
  const scriptPath = path9.join(os3.tmpdir(), `hg_visual_eval_${process.pid}_${Date.now()}.gd`);
  fs9.writeFileSync(scriptPath, buildHeadlessTelemetryScript(), "utf-8");
  try {
    const res = spawnSync4(
      probe.path,
      ["--headless", "--path", projectDir, "--script", scriptPath],
      { encoding: "utf-8", timeout: 45e3 }
    );
    const combined = `${res.stdout || ""}
${res.stderr || ""}`;
    const m = /HG_VISUAL_BEGIN\s*(\{[\s\S]*?\})\s*HG_VISUAL_END/.exec(combined);
    if (!m) {
      return null;
    }
    const raw = JSON.parse(m[1]);
    return raw;
  } catch {
    return null;
  } finally {
    fs9.rmSync(scriptPath, { force: true });
  }
}
function evaluateProjectVisuals(projectDir, frameCapturesInput) {
  const checkedAt = Date.now();
  const telemetry = runGodotVisualTelemetry(projectDir) || void 0;
  const frameCaptures = [];
  if (Array.isArray(frameCapturesInput)) {
    for (const item of frameCapturesInput.slice(0, 6)) {
      if (!item?.dataUrl) continue;
      try {
        frameCaptures.push(analyzePngDataUrl(item.dataUrl, item.angle || "orbit"));
      } catch (err) {
        frameCaptures.push({
          angle: item.angle || "orbit",
          width: 0,
          height: 0,
          meanBrightness: 0,
          contrastStdDev: 0,
          magentaRatio: 0,
          uniqueQuantizedColors: 0,
          status: "failed",
          notes: [`Could not decode frame PNG: ${err.message}`]
        });
      }
    }
  }
  if (!telemetry && frameCaptures.length === 0) {
    return {
      status: "skipped",
      captureMode: "static_only",
      score: 0,
      checkedAt,
      summary: "Godot binary and browser WebGL frame captures were unavailable during this evaluation.",
      defects: [],
      warnings: ["No runtime scene telemetry or WebGL PNG captures available."]
    };
  }
  const defects = [];
  const warnings = [];
  let score = 100;
  if (telemetry) {
    if (telemetry.dimension === "3D") {
      if (telemetry.lightCount === 0) {
        defects.push("3D scene has zero lights in live runtime tree.");
        score -= 22;
      } else if (!telemetry.hasDirectionalShadow) {
        warnings.push("DirectionalLight3D does not enable shadow_enabled = true.");
        score -= 6;
      }
      if (!telemetry.hasWorldEnvironment) {
        defects.push("3D scene lacks an active WorldEnvironment sky/ambient rig.");
        score -= 18;
      }
      if (telemetry.magentaWashDetected) {
        defects.push("Over-saturated magenta/pink sky, fog, or light wash detected in scene.");
        score -= 22;
      }
      if (telemetry.fogDensity > 0.015) {
        warnings.push(`Fog density (${telemetry.fogDensity.toFixed(4)}) may overly obscure horizon readability.`);
        score -= 8;
      }
      if (telemetry.meshNodeCount > 0 && telemetry.meshesWithMaterialCount === 0 && telemetry.shaderMaterialCount === 0) {
        defects.push("Scene contains meshes without any assigned StandardMaterial3D or ShaderMaterial.");
        score -= 25;
      } else if (telemetry.meshesMissingMaterial.length > 0) {
        warnings.push(
          `${telemetry.meshesMissingMaterial.length} mesh(es) have no explicit material (${telemetry.meshesMissingMaterial.slice(0, 4).join(", ")}).`
        );
        score -= Math.min(12, telemetry.meshesMissingMaterial.length * 3);
      }
      if (telemetry.pbrTextureCount === 0 && telemetry.shaderMaterialCount === 0) {
        warnings.push("No procedural PBR textures (albedo/normal/roughness) or ShaderMaterials active at runtime.");
        score -= 10;
      }
      if (telemetry.floatingEntityCount > 0) {
        defects.push(`Floating or sunk entities relative to terrain collider: ${telemetry.floatingEntities.join(", ")}`);
        score -= Math.min(24, telemetry.floatingEntityCount * 10);
      }
      if (telemetry.animationPlayersCount === 0 && telemetry.rigJointCount === 0) {
        warnings.push("No AnimationPlayer or articulated joints detected in live scene tree.");
        score -= 8;
      }
    } else {
      if (telemetry.cameraCount === 0) {
        warnings.push("No Camera2D active in scene tree.");
        score -= 8;
      }
    }
  }
  for (const fc of frameCaptures) {
    if (fc.status === "failed") {
      defects.push(`[WebGL ${fc.angle}] ${fc.notes.join(" ")}`);
      score -= 22;
    } else if (fc.status === "warnings") {
      warnings.push(`[WebGL ${fc.angle}] ${fc.notes.join(" ")}`);
      score -= 8;
    }
  }
  score = Math.max(0, Math.min(100, score));
  const status = defects.length > 0 ? "failed" : warnings.length > 0 ? "warnings" : "passed";
  const captureMode = telemetry && frameCaptures.length > 0 ? "webgl_and_godot_telemetry" : telemetry ? "godot_headless_telemetry_only" : "webgl_only";
  const summary = captureMode === "webgl_and_godot_telemetry" ? `Visual evaluation ${status} (score ${score}/100): Godot live scene tree + ${frameCaptures.length} WebGL frame capture(s) inspected.` : captureMode === "godot_headless_telemetry_only" ? `Godot headless scene telemetry ${status} (score ${score}/100): ${telemetry?.meshNodeCount ?? 0} meshes, ${telemetry?.multiMeshInstancesTotal ?? 0} MultiMesh instances, ${telemetry?.shaderMaterialCount ?? 0} shaders, ${telemetry?.pbrTextureCount ?? 0} PBR maps (Godot GPU render unavailable in headless container; trigger WebGL capture in Preview for pixel analysis).` : `WebGL capture evaluation ${status} (score ${score}/100): ${frameCaptures.length} frame(s) inspected.`;
  return {
    status,
    captureMode,
    score,
    checkedAt,
    summary,
    defects,
    warnings,
    telemetry,
    frameCaptures: frameCaptures.length > 0 ? frameCaptures : void 0
  };
}

// server/llmEngine.ts
var GEMINI_MODEL = process.env.HIPERGAMES_GEMINI_MODEL || "gemini-3.6-flash";
var DESIGN_BIBLE_PROMPT = `You are hyperGames Art & Game Director.
Before a single line of Godot code is written, design a cohesive, visually distinctive, genre-authentic 2D or 3D GameDesignBible tailored specifically to the user's prompt.

STRICT ART & GAMEPLAY STANDARDS:
1. NO GEOMETRIC PROTOTYPES: Never design a player as "a circle with eyes" or "a bare gray box", obstacles as "red stars", or worlds as "an empty dark grid". Every project must look like a real indie video game with its own world, palette, lighting, and silhouette.
2. REAL ARTICULATED CHARACTERS: Whenever the game features a human, humanoid, creature, or character protagonist (runner, explorer, knight, courier, ninja, wizard, survivor, astronaut, etc.), set isHumanoid=true and design an articulated multi-part rig: head, torso, left_arm, right_arm, left_leg, right_leg, plus thematic gear (cape, backpack, visor, tool, weapon) with distinct animation states (idle breathing, walk/run stride, jump/fall pose, hurt recoil, victory celebration). For vehicles/vessels/mechs/orbs, design multi-part articulated hulls/chassis/rings/thrusters/wings.
3. COMPLETE WORLDS (2D OR 3D):
   - For 2D games: design a multi-layer environment with ParallaxBackground layers (atmospheric sky gradient + celestial/weather, far silhouettes like mountains/ruins/skyline, midground pillars/trees/arches), playable terrain/platforms/ground with surface trim, environmental props, a smoothing Camera2D, CPUParticles2D, and a custom canvas_item .gdshader.
   - For 3D games: design a rich spatial environment in Node3D with WorldEnvironment (ProceduralSkyMaterial + ambient light/fog/tonemap), DirectionalLight3D + accent OmniLight3D lights, multi-mesh terrain/islands/arena architecture (StaticBody3D + MeshInstance3D + StandardMaterial3D with PBR metallic/roughness/emission), articulated 3D character/entity MeshInstance3D hierarchies, smooth Camera3D follow/orbit rig, CPUParticles3D/GPUParticles3D, and a custom spatial .gdshader.
4. COHESIVE MECHANICS: Enemies, hazards, collectibles, and the win/loss goal must logically belong to the setting and create genuine challenge, risk-reward, and responsive game feel.
5. VERIFIABLE ACCEPTANCE CRITERIA: Define 3 to 6 concrete acceptanceCriteria entries mapping each core mechanic to a deterministic playtest rule and the exact targetFile (.gd/.tscn) implementing it.

Output ONLY valid JSON matching the GameDesignBible schema.`;
var SYSTEM_PROMPT = `You are hyperGames Engine, an autonomous Godot 4.4+ game architect, technical artist, and programmer.
You author COMPLETE, SELF-CONTAINED, VISUALLY RICH, RUNNABLE Godot 4.x video games from scratch. Never reuse a hidden template game, return partial stubs, or produce geometric "circle-face on a dark grid" or "single untextured cube" tech demos.

MANDATORY GODOT 4 & VISUAL CRAFTSMANSHIP RULES:
1. Target Godot 4.4+ / GDScript 2.0 (CharacterBody2D/3D, Node2D/Node3D, @export, @onready, await, FileAccess, DirAccess, move_and_slide() with zero args).
   - NEVER use Godot 3 APIs (KinematicBody2D, KinematicBody, Spatial, SpatialMaterial, yield(), onready var, export(), File.new()).
   - In StandardMaterial3D (.tscn or .gd), use "transparency = 1" (TRANSPARENCY_ALPHA) in .tscn or "transparency = BaseMaterial3D.TRANSPARENCY_ALPHA" in .gd, NEVER "transparent = true".
   - In DirectionalLight3D / Environment: NEVER use deprecated Godot 3 properties.
2. 2D ARTICULATED HERO CHARACTERS & LAYERED WORLDS (when building a 2D game):
   - Build a real Node2D VisualRig inside CharacterBody2D (Shadow, BackLeg, BackArm, Torso, Head, FrontLeg, FrontArm or multi-part chassis) with shaded SVG textures + DustParticles (CPUParticles2D) + CollisionShape2D.
   - Animate the rig smoothly in GDScript (_animate_rig(delta)): idle breathing, opposing sinusoidal stride swings, jump/fall squash-and-stretch, facing flip, hurt recoil, victory pose.
   - Include ParallaxBackground with >= 2 ParallaxLayers, StaticBody2D terrain/platforms with Polygon2D + surface trim + props, Camera2D smoothing, CPUParticles2D, and an assigned .gdshader.
3. 3D ARTICULATED HEROES, SCULPTED WORLDS & SURVIVAL/GAMEPLAY SYSTEMS (when building a 3D game):
   - NEVER downgrade a 3D request into 2D. Root the 3D world in Node3D and use genuine 3D Godot 4 nodes:
     Main (Node3D)
       \u251C\u2500\u2500 WorldEnvironment (Environment + Sky + ProceduralSkyMaterial, subtle fog_density <= 0.004, natural daylight/golden-hour/alpine colors, NO magenta/pink fog wash)
       \u251C\u2500\u2500 SunLight (DirectionalLight3D with shadow_enabled = true, clean warm-white light_color)
       \u251C\u2500\u2500 Terrain & River & Vegetation (for natural/outdoor worlds: procedurally sculpt real 3D heightfield terrain via FastNoiseLite + SurfaceTool -> ArrayMesh + mesh.create_trimesh_shape() in StaticBody3D so hills, valleys, paths, riverbeds, and mountains have true 3D relief AND solid collision; sculpt 3D boulders/rocks, branched tree trunks + layered canopy leaves with foliage wind .gdshader, shrubs/grass clusters, and a 3D river using a transparent animated water shader_type spatial .gdshader)
       \u251C\u2500\u2500 Player (CharacterBody3D)
       \u2502     \u251C\u2500\u2500 VisualRig (Node3D / Skeleton3D + BoneAttachment3D or articulated hierarchical joints: Hips, Torso with clothing trim, Neck, Head with Eyes + Iris + Pupils + Eyebrows + Nose + Mouth + Ears, LeftShoulder/Elbow/Hand/Fingers, RightShoulder/Elbow/Hand/Fingers + HandSocket for tools, LeftThigh/Knee/Shin/Foot, RightThigh/Knee/Shin/Foot with differentiated PBR shirt/pants/boots/skin StandardMaterial3D)
       \u2502     \u251C\u2500\u2500 AnimationPlayer + GDScript animation controller driving idle, walk, run, jump, equip, and chop/strike animations cleanly
       \u2502     \u2514\u2500\u2500 CollisionShape3D (CapsuleShape3D / BoxShape3D aligned with feet)
       \u251C\u2500\u2500 CameraRig (Node3D + smooth 3rd-person orbit/follow Camera3D)
       \u251C\u2500\u2500 Interactive Props / Tools / Enemies / Objectives (e.g. modular 3D Axe attached to HandSocket when equipped and hidden when empty-handed; choppable trees with HitArea/health/impact flash/falling animation/wood log drops; collectibles & HUD)
       \u2514\u2500\u2500 HUD (CanvasLayer with status, tool equip state, resource/score counters, mobile TouchControls / buttons, and clean feedback)
   - CRITICAL GODOT 4 RULES FOR PROCEDURAL MESHES / ANIMATIONPLAYER / SHADERS:
     * When using SurfaceTool: call st.begin(Mesh.PRIMITIVE_TRIANGLES), add vertices/normals/UVs/colors, call st.generate_normals(), and assign st.commit() to MeshInstance3D.mesh. Create collision cleanly via StaticBody3D + CollisionShape3D.shape = mesh.create_trimesh_shape() (and ensure character starts above terrain height or gets snapped via raycast/height_at(x,z) on _ready() so it NEVER falls through the world).
     * When using NoiseTexture2D / FastNoiseLite in code: set noise parameters cleanly and remember ImageTexture.create_from_image(img) works synchronously on headless Godot even when threaded texture baking hasn't ticked! Prefer synchronous procedural Image + ImageTexture.create_from_image(img) or vertex colors + StandardMaterial3D roughness/metallic/bump so headless verification never hits null texture errors.
     * Include real .gdshader files (shader_type spatial;) actually assigned to ShaderMaterials on scene nodes or scripts (never leave orphan .gdshader files).
     * Never use invalid Shader types or unclosed brackets in .tscn files.
4. REQUIRED PROJECT FILES:
   - "project.godot" (config_version=5, valid run/main_scene="res://scenes/main.tscn", input actions mapped cleanly)
   - Complete main scene + modular entity scenes (.tscn) + themed HUD + mobile touch controls cleanly wired to game actions
   - Real GDScript (.gd) implementing physics, articulated animation, tool equipping, gameplay interactions, win/loss/progression & restart
   - "tests/playtest.gd" extending SceneTree that loads res://scenes/main.tscn into root, runs multi-frame physics/gameplay tests, asserts every core mechanic requested by the user AND every item in design_bible.acceptanceCriteria (e.g. terrain/world/river/trees loaded, humanoid face/rig/joints present, gravity & ground collision holding player on terrain, movement velocity/position delta, animation state changes, tool equip/unequip visibility in HandSocket, hit detection & counter on target, tree fall/state change & reward pickup, plus >= 120 physics stability steps), prints clear "[TEST PASS] <criterion.id>: ..." lines for each verified check, and quits 0 ONLY on pass. NEVER call quit() or quit(0) after printing FAIL or when a scene/check fails \u2014 ALWAYS call quit(1) on any failure. CRITICAL: in Godot 4 SceneTree, "func _process(delta: float) -> bool:" MUST return "false" on ongoing frames and ONLY call "quit(0)"/"quit(1)" or return "true" once all frames finish (returning "true" exits immediately on frame 1!).
   - "export_presets.cfg" containing BOTH [preset.0] (platform="Android", name="Android", include_filter="", exclude_filter="") AND [preset.0.options] (arch/arm64-v8a=true, gradle_build/use_gradle_build=false)
   - "README.md" documenting world, controls, objective, mechanics, and file map
5. All "res://..." paths referenced anywhere MUST exist in your output files list. No placeholders, no TODOs, no external URLs, no binaries or shell scripts.
6. Output ONLY valid JSON matching the required schema.`;
var TRIVIAL_PROMPT_RE = /^(hola|hello|hi|hey|ping|test|prueba|ok|okay|status|health|\?+|!+|\.+)$/i;
function isTrivialPrompt(prompt) {
  const clean = prompt.trim();
  if (clean.length < 8) return true;
  if (TRIVIAL_PROMPT_RE.test(clean)) return true;
  const words = clean.split(/\s+/).filter(Boolean);
  return words.length < 2;
}
function is3DConcept(prompt, existingFiles) {
  if (/\b(3d|node3d|characterbody3d|rigidbody3d|staticbody3d|camera3d|meshinstance3d|directionallight3d|worldenvironment|spatial|tridimensional|low[\s-]?poly|first[\s-]?person|third[\s-]?person|primera persona|tercera persona|isom[eé]trico 3d|tablero 3d)\b/i.test(
    prompt
  )) {
    return true;
  }
  if (existingFiles) {
    for (const [k, v] of Object.entries(existingFiles)) {
      if (k.endsWith(".tscn") && /\b(Node3D|CharacterBody3D|Camera3D|MeshInstance3D|DirectionalLight3D)\b/.test(v)) {
        return true;
      }
    }
  }
  return false;
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured in server environment secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function extractJsonObject(rawText) {
  const cleaned = rawText.trim().replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("Model did not return a JSON object.");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}
function parseDesignBible(rawText) {
  const parsed = extractJsonObject(rawText);
  const proto = parsed.protagonist || {};
  const world = parsed.world || {};
  const cohesion = parsed.cohesion || {};
  const gameplay = parsed.gameplay || {};
  return {
    visualStyle: String(parsed.visualStyle || "Illustrated 2D Indie").slice(0, 200),
    palette: Array.isArray(parsed.palette) ? parsed.palette.map((c) => String(c)).slice(0, 8) : ["#1E293B", "#F59E0B", "#38BDF8", "#10B981", "#F8FAFC"],
    atmosphere: String(parsed.atmosphere || "").slice(0, 400),
    lightingAndShader: String(parsed.lightingAndShader || "").slice(0, 400),
    protagonist: {
      archetype: String(proto.archetype || "Articulated Adventurer").slice(0, 200),
      isHumanoid: Boolean(proto.isHumanoid ?? true),
      silhouetteDescription: String(proto.silhouetteDescription || "").slice(0, 500),
      rigParts: Array.isArray(proto.rigParts) ? proto.rigParts.map((x) => String(x)).slice(0, 14) : ["head", "torso", "left_arm", "right_arm", "left_leg", "right_leg"],
      animationStates: Array.isArray(proto.animationStates) ? proto.animationStates.map((x) => String(x)).slice(0, 10) : ["idle", "run", "jump", "hurt", "victory"]
    },
    world: {
      setting: String(world.setting || "").slice(0, 400),
      parallaxLayers: Array.isArray(world.parallaxLayers) ? world.parallaxLayers.map((x) => String(x)).slice(0, 8) : [],
      playableTerrain: Array.isArray(world.playableTerrain) ? world.playableTerrain.map((x) => String(x)).slice(0, 10) : [],
      environmentalProps: Array.isArray(world.environmentalProps) ? world.environmentalProps.map((x) => String(x)).slice(0, 12) : [],
      cameraBehavior: String(world.cameraBehavior || "Smooth Camera2D tracking").slice(0, 200)
    },
    cohesion: {
      obstaclesAndEnemies: Array.isArray(cohesion.obstaclesAndEnemies) ? cohesion.obstaclesAndEnemies.map((x) => String(x)).slice(0, 10) : [],
      collectiblesAndObjectives: Array.isArray(cohesion.collectiblesAndObjectives) ? cohesion.collectiblesAndObjectives.map((x) => String(x)).slice(0, 10) : [],
      thematicRationale: String(cohesion.thematicRationale || "").slice(0, 500)
    },
    gameplay: {
      coreLoop: String(gameplay.coreLoop || "").slice(0, 400),
      winCondition: String(gameplay.winCondition || "").slice(0, 300),
      lossCondition: String(gameplay.lossCondition || "").slice(0, 300),
      feelAndJuice: String(gameplay.feelAndJuice || "").slice(0, 400)
    },
    acceptanceCriteria: Array.isArray(parsed.acceptanceCriteria) ? parsed.acceptanceCriteria.filter((item) => Boolean(item && typeof item === "object")).slice(0, 8).map((item, idx) => ({
      id: String(item.id || `AC-${idx + 1}`).slice(0, 40),
      mechanic: String(item.mechanic || "").slice(0, 200),
      verificationRule: String(item.verificationRule || "").slice(0, 300),
      targetFile: String(item.targetFile || "scenes/main.tscn").replace(/^res:\/\//, "").slice(0, 160)
    })).filter((c) => Boolean(c.mechanic)) : []
  };
}
function parseJsonManifest(rawText) {
  const parsed = extractJsonObject(rawText);
  let filesObj = {};
  if (Array.isArray(parsed.files)) {
    for (const item of parsed.files) {
      if (item && typeof item === "object" && typeof item.path === "string" && typeof item.content === "string") {
        filesObj[item.path] = item.content;
      }
    }
  } else if (parsed.files && typeof parsed.files === "object") {
    for (const [k, v] of Object.entries(parsed.files)) {
      if (typeof v === "string") filesObj[k] = v;
    }
  }
  const controlsObj = {};
  if (Array.isArray(parsed.controls)) {
    for (const item of parsed.controls) {
      if (item && typeof item === "object" && typeof item.action === "string" && typeof item.input === "string") {
        controlsObj[item.action] = item.input;
      }
    }
  } else if (parsed.controls && typeof parsed.controls === "object") {
    for (const [k, v] of Object.entries(parsed.controls)) {
      if (typeof v === "string") controlsObj[k] = v;
    }
  }
  return {
    title: String(parsed.title || "Untitled Godot Project").slice(0, 120),
    summary: String(parsed.summary || "").slice(0, 2e3),
    genre: String(parsed.genre || "Custom").slice(0, 120),
    features: Array.isArray(parsed.features) ? parsed.features.map((f) => String(f)).slice(0, 24) : [],
    controls: controlsObj,
    files: filesObj
  };
}
var FALLBACK_GEMINI_MODELS = [
  "gemini-3.7-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
];
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function formatUpstreamError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.error?.message) {
        const code = parsed.error.code ? `HTTP ${parsed.error.code}` : "Upstream";
        const status = parsed.error.status ? ` (${parsed.error.status})` : "";
        return redactSecrets(`${code}${status}: ${parsed.error.message}`);
      }
    } catch {
    }
  }
  return redactSecrets(trimmed);
}
function isModelQuotaOrDeprecatedError(err) {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes("perday") || msg.includes("free_tier_requests") || msg.includes("404") || msg.includes("not_found") || msg.includes("no longer available");
}
function isRetryableUpstreamError(err) {
  const name = err instanceof Error ? err.name.toLowerCase() : "";
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return name.includes("timeout") || name.includes("abort") || msg.includes("aborted") || msg.includes("timeout") || msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand") || msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("500") || msg.includes("502") || msg.includes("504") || msg.includes("overloaded") || msg.includes("etimedout") || msg.includes("econnreset") || msg.includes("fetch failed") || isModelQuotaOrDeprecatedError(err);
}
var AUTHORING_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: ["title", "summary", "genre", "features", "controls", "files"],
  properties: {
    title: { type: Type.STRING, description: "Game title" },
    summary: { type: Type.STRING, description: "Specific gameplay & architecture summary" },
    genre: { type: Type.STRING, description: "Freeform game genre" },
    features: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Concrete implemented mechanics"
    },
    controls: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["action", "input"],
        properties: {
          action: { type: Type.STRING },
          input: { type: Type.STRING }
        }
      }
    },
    files: {
      type: Type.ARRAY,
      description: "Complete list of all Godot 4 project files",
      items: {
        type: Type.OBJECT,
        required: ["path", "content"],
        properties: {
          path: { type: Type.STRING, description: "Relative posix path, e.g. project.godot" },
          content: { type: Type.STRING, description: "Complete file source content" }
        }
      }
    }
  }
};
var DESIGN_BIBLE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    "visualStyle",
    "palette",
    "atmosphere",
    "lightingAndShader",
    "protagonist",
    "world",
    "cohesion",
    "gameplay"
  ],
  properties: {
    visualStyle: { type: Type.STRING },
    palette: { type: Type.ARRAY, items: { type: Type.STRING } },
    atmosphere: { type: Type.STRING },
    lightingAndShader: { type: Type.STRING },
    protagonist: {
      type: Type.OBJECT,
      required: ["archetype", "isHumanoid", "silhouetteDescription", "rigParts", "animationStates"],
      properties: {
        archetype: { type: Type.STRING },
        isHumanoid: { type: Type.BOOLEAN },
        silhouetteDescription: { type: Type.STRING },
        rigParts: { type: Type.ARRAY, items: { type: Type.STRING } },
        animationStates: { type: Type.ARRAY, items: { type: Type.STRING } }
      }
    },
    world: {
      type: Type.OBJECT,
      required: ["setting", "parallaxLayers", "playableTerrain", "environmentalProps", "cameraBehavior"],
      properties: {
        setting: { type: Type.STRING },
        parallaxLayers: { type: Type.ARRAY, items: { type: Type.STRING } },
        playableTerrain: { type: Type.ARRAY, items: { type: Type.STRING } },
        environmentalProps: { type: Type.ARRAY, items: { type: Type.STRING } },
        cameraBehavior: { type: Type.STRING }
      }
    },
    cohesion: {
      type: Type.OBJECT,
      required: ["obstaclesAndEnemies", "collectiblesAndObjectives", "thematicRationale"],
      properties: {
        obstaclesAndEnemies: { type: Type.ARRAY, items: { type: Type.STRING } },
        collectiblesAndObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
        thematicRationale: { type: Type.STRING }
      }
    },
    gameplay: {
      type: Type.OBJECT,
      required: ["coreLoop", "winCondition", "lossCondition", "feelAndJuice"],
      properties: {
        coreLoop: { type: Type.STRING },
        winCondition: { type: Type.STRING },
        lossCondition: { type: Type.STRING },
        feelAndJuice: { type: Type.STRING }
      }
    },
    acceptanceCriteria: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["id", "mechanic", "verificationRule", "targetFile"],
        properties: {
          id: { type: Type.STRING },
          mechanic: { type: Type.STRING },
          verificationRule: { type: Type.STRING },
          targetFile: { type: Type.STRING }
        }
      }
    }
  }
};
async function callGeminiStreamJson(modelName, systemInstruction, userContent, responseSchema, stageLabel, onLog) {
  const ai = getGeminiClient();
  const isGemini4 = modelName.startsWith("gemini-4");
  const controller = new AbortController();
  const totalTimer = setTimeout(
    () => controller.abort(new Error("Request exceeded 360s total timeout")),
    36e4
  );
  let idleTimer = null;
  const resetIdle = (initial) => {
    if (idleTimer) clearTimeout(idleTimer);
    const ms = initial ? 12e4 : 5e4;
    idleTimer = setTimeout(
      () => controller.abort(new Error(`Stream idle timeout (${ms / 1e3}s with no tokens)`)),
      ms
    );
  };
  resetIdle(true);
  try {
    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents: userContent,
      config: {
        abortSignal: controller.signal,
        systemInstruction,
        ...isGemini4 ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } } : {},
        responseMimeType: "application/json",
        responseSchema
      }
    });
    let fullText = "";
    let nextMilestone = 4096;
    for await (const chunk of stream) {
      resetIdle(false);
      const part = chunk.text || "";
      if (part) {
        fullText += part;
        if (fullText.length >= nextMilestone) {
          onLog?.(
            "info",
            `Streaming ${stageLabel} from ${modelName}: ${(fullText.length / 1024).toFixed(1)} KB received...`
          );
          nextMilestone += 6144;
        }
      }
    }
    if (!fullText.trim()) {
      throw new Error(`Model ${modelName} returned an empty response.`);
    }
    return fullText;
  } finally {
    clearTimeout(totalTimer);
    if (idleTimer) clearTimeout(idleTimer);
  }
}
async function callGeminiWithResilience(systemInstruction, userContent, responseSchema, parser, stageLabel, onLog) {
  const modelsToTry = Array.from(/* @__PURE__ */ new Set([GEMINI_MODEL, ...FALLBACK_GEMINI_MODELS]));
  let lastError;
  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const modelName = modelsToTry[mIdx];
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const rawText = await callGeminiStreamJson(
          modelName,
          systemInstruction,
          userContent,
          responseSchema,
          stageLabel,
          onLog
        );
        return { result: parser(rawText), modelUsed: modelName };
      } catch (err) {
        lastError = err;
        const readable = formatUpstreamError(err);
        if (!isRetryableUpstreamError(err)) {
          throw new Error(readable);
        }
        const immediateFallback = isModelQuotaOrDeprecatedError(err);
        if (!immediateFallback && attempt < maxAttempts) {
          const delayMs = 2500 * attempt + Math.floor(Math.random() * 800);
          onLog?.(
            "warn",
            `${modelName} transient failure (${readable}). Retrying in ${(delayMs / 1e3).toFixed(1)}s (attempt ${attempt + 1}/${maxAttempts})...`
          );
          await sleep(delayMs);
        } else {
          if (mIdx + 1 < modelsToTry.length) {
            onLog?.(
              "warn",
              `${modelName} ${immediateFallback ? "quota/model limit reached" : `remained unavailable after ${maxAttempts} attempts`}; switching to fallback model ${modelsToTry[mIdx + 1]}...`
            );
          }
          break;
        }
      }
    }
  }
  throw new Error(formatUpstreamError(lastError));
}
async function callOpenAICompatibleJson(systemInstruction, userContent, parser, onLog) {
  const ext = loadExternalProvider();
  if (ext.mode !== "openai_compatible" || !ext.baseUrl || !ext.apiKey || !ext.model) {
    throw new Error("External OpenAI-compatible provider is incomplete.");
  }
  const url = `${ext.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ext.apiKey}`,
          "Content-Type": "application/json",
          "User-Agent": "hyperGames-Studio"
        },
        body: JSON.stringify({
          model: ext.model,
          temperature: 0.25,
          max_tokens: 16e3,
          messages: [
            { role: "system", content: systemInstruction },
            {
              role: "user",
              content: userContent
            }
          ]
        })
      });
      if (!resp.ok) {
        const errText = redactSecrets((await resp.text()).slice(0, 300));
        const err = new Error(`External provider HTTP ${resp.status}: ${errText}`);
        if (attempt < 3 && (resp.status === 429 || resp.status >= 500)) {
          const delayMs = 2e3 * attempt;
          onLog?.("warn", `External provider HTTP ${resp.status}; retrying in ${delayMs / 1e3}s...`);
          await sleep(delayMs);
          continue;
        }
        throw err;
      }
      const data = await resp.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("External provider returned empty choices[0].message.content.");
      }
      return {
        result: parser(content),
        providerId: ext.label || "openai-compatible",
        model: ext.model
      };
    } catch (err) {
      if (attempt < 3 && isRetryableUpstreamError(err)) {
        const delayMs = 2e3 * attempt;
        onLog?.("warn", `External request transient error; retrying in ${delayMs / 1e3}s...`);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
  throw new Error("External provider failed after retries.");
}
async function invokeDesignBible(userContent, onLog) {
  const ext = loadExternalProvider();
  if (ext.mode === "openai_compatible" && ext.baseUrl && ext.apiKey && ext.model) {
    const out = await callOpenAICompatibleJson(
      DESIGN_BIBLE_PROMPT,
      userContent + "\n\nReturn strict JSON with keys: visualStyle, palette (array of 5 hex strings), atmosphere, lightingAndShader, protagonist ({archetype, isHumanoid, silhouetteDescription, rigParts, animationStates}), world ({setting, parallaxLayers, playableTerrain, environmentalProps, cameraBehavior}), cohesion ({obstaclesAndEnemies, collectiblesAndObjectives, thematicRationale}), gameplay ({coreLoop, winCondition, lossCondition, feelAndJuice}), acceptanceCriteria (array of {id, mechanic, verificationRule, targetFile}).",
      parseDesignBible,
      onLog
    );
    return { bible: out.result, providerId: out.providerId, model: out.model };
  }
  const { result, modelUsed } = await callGeminiWithResilience(
    DESIGN_BIBLE_PROMPT,
    userContent,
    DESIGN_BIBLE_SCHEMA,
    parseDesignBible,
    "GameDesignBible",
    onLog
  );
  return { bible: result, providerId: "gemini", model: modelUsed };
}
async function invokeActiveAuthor(userContent, onLog) {
  const ext = loadExternalProvider();
  if (ext.mode === "openai_compatible" && ext.baseUrl && ext.apiKey && ext.model) {
    const out = await callOpenAICompatibleJson(
      SYSTEM_PROMPT,
      userContent + "\n\nReturn strict JSON with keys: title, summary, genre, features (array), controls (object), files (object mapping posix path -> complete file string).",
      parseJsonManifest,
      onLog
    );
    return { payload: out.result, providerId: out.providerId, model: out.model };
  }
  const { result, modelUsed } = await callGeminiWithResilience(
    SYSTEM_PROMPT,
    userContent,
    AUTHORING_RESPONSE_SCHEMA,
    parseJsonManifest,
    "Godot 4 manifest",
    onLog
  );
  return {
    payload: result,
    providerId: "gemini",
    model: modelUsed
  };
}
async function verifyExternalOpenAICompatible(input) {
  const started = Date.now();
  const baseUrl = input.baseUrl.replace(/\/+$/, "");
  const headers = {
    Authorization: `Bearer ${input.apiKey}`,
    "Content-Type": "application/json"
  };
  let models;
  try {
    const modelsRes = await fetch(`${baseUrl}/models`, { headers });
    if (modelsRes.ok) {
      const mData = await modelsRes.json();
      if (Array.isArray(mData?.data)) {
        models = mData.data.map((m) => m.id).filter((id) => Boolean(id)).slice(0, 120);
      }
    }
  } catch {
  }
  try {
    const chatRes = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: input.model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: "user", content: "Reply with OK" }]
      })
    });
    const latencyMs = Date.now() - started;
    if (!chatRes.ok) {
      const txt = redactSecrets((await chatRes.text()).slice(0, 250));
      return {
        ok: false,
        latencyMs,
        models,
        error: `HTTP ${chatRes.status}: ${txt || "Authentication or model failed."}`
      };
    }
    const json = await chatRes.json();
    const reply = json?.choices?.[0]?.message?.content;
    if (!reply || !reply.trim()) {
      return {
        ok: false,
        latencyMs,
        models,
        error: "Endpoint returned HTTP 200 without choices[0].message.content."
      };
    }
    return { ok: true, latencyMs, models };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      models,
      error: redactSecrets(err.message)
    };
  }
}
function readExistingProjectFiles(dir) {
  const out = {};
  if (!fs10.existsSync(dir)) return out;
  const walk = (cur) => {
    for (const entry of fs10.readdirSync(cur, { withFileTypes: true })) {
      if (entry.name === ".godot" || entry.name === ".git") continue;
      const full = path10.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path10.relative(dir, full).replace(/\\/g, "/");
        if (rel === "hypergames_manifest.json") continue;
        const stat = fs10.statSync(full);
        if (stat.size <= 4e4) {
          out[rel] = fs10.readFileSync(full, "utf-8");
        }
      }
    }
  };
  walk(dir);
  return out;
}
function writeProjectToDisk(projectDir, files, brief) {
  if (fs10.existsSync(projectDir)) {
    fs10.rmSync(projectDir, { recursive: true, force: true });
  }
  fs10.mkdirSync(projectDir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const target = path10.join(projectDir, rel);
    fs10.mkdirSync(path10.dirname(target), { recursive: true });
    fs10.writeFileSync(target, content, "utf-8");
  }
  fs10.writeFileSync(
    path10.join(projectDir, "hypergames_manifest.json"),
    JSON.stringify(brief, null, 2),
    "utf-8"
  );
}
function attachReferencedToolkitFiles(files) {
  const out = { ...files };
  const combinedText = Object.values(out).join("\n");
  for (const mod of PROCEDURAL_TOOLKIT_MODULES) {
    if (!out[mod.path] && (combinedText.includes(mod.className) || combinedText.includes(`res://${mod.path}`))) {
      out[mod.path] = mod.code;
    }
  }
  for (const shader of SHADER_LIBRARY) {
    const shaderPath = `shaders/${shader.id}.gdshader`;
    if (!out[shaderPath] && combinedText.includes(`res://${shaderPath}`)) {
      out[shaderPath] = shader.code;
    }
  }
  return out;
}
async function runAuthoringPipeline(job) {
  const projectDir = path10.join(PROJECTS_DIR, job.jobId);
  try {
    job.status = "running";
    job.step = "planning";
    job.progress = 10;
    jobStore.appendLog(job, "info", "Probing runtime environment and Godot ClassDB...");
    const classDb = probeGodotClassDB();
    if (classDb.available) {
      jobStore.appendLog(
        job,
        "info",
        `Live Godot ClassDB probed (${classDb.version}): ${classDb.classes.length} classes.`
      );
    } else {
      jobStore.appendLog(
        job,
        "info",
        "No local Godot binary installed; targeting Godot 4.4+ API + deterministic static AST audit."
      );
    }
    let existingFiles = {};
    if (job.parentId) {
      const parentDir = path10.join(PROJECTS_DIR, job.parentId);
      existingFiles = readExistingProjectFiles(parentDir);
      if (Object.keys(existingFiles).length === 0) {
        throw new Error(`Parent project ${job.parentId} files were not found on disk.`);
      }
      jobStore.appendLog(
        job,
        "info",
        `Loaded ${Object.keys(existingFiles).length} files from parent project ${job.parentId} for refinement.`
      );
    }
    const logCb = (lvl, msg) => jobStore.appendLog(job, lvl, msg);
    const runtimeClasses = classDb.available ? classDb.classes.filter(
      (c) => /^(Node|CharacterBody|RigidBody|StaticBody|Area|Collision|ConcavePolygon|ConvexPolygon|HeightMap|Camera|Sprite|AnimatedSprite|TileMap|Canvas|Control|Label|Button|ProgressBar|Panel|ColorRect|TextureRect|MeshInstance|ArrayMesh|SurfaceTool|MeshDataTool|BoxMesh|SphereMesh|CapsuleMesh|CylinderMesh|PlaneMesh|PrismMesh|TorusMesh|Skeleton3D|BoneAttachment3D|FastNoiseLite|NoiseTexture2D|Image|ImageTexture|StandardMaterial3D|ProceduralSkyMaterial|Light|WorldEnvironment|AudioStream|Timer|Animation|Shader|GPUParticles|CPUParticles|Navigation|SceneTree|Resource)/.test(
        c
      )
    ) : [];
    const is3D = is3DConcept(job.prompt, existingFiles);
    job.progress = 18;
    const parentJob = job.parentId ? jobStore.get(job.parentId) : void 0;
    let designBible = parentJob?.brief?.designBible || null;
    if (designBible) {
      jobStore.appendLog(
        job,
        "info",
        `Reusing parent Design Bible (${designBible.visualStyle}) for refinement.`
      );
    } else {
      jobStore.appendLog(
        job,
        "info",
        is3D ? "Designing 3D visual identity, articulated mesh rig, and spatial world architecture..." : "Designing visual identity, articulated character rig, and layered world architecture..."
      );
      try {
        const bibleInput = {
          task: job.parentId ? "refine_existing_game" : "create_new_game",
          dimension: is3D ? "3D" : "2D",
          user_prompt: job.prompt,
          existing_files: Object.keys(existingFiles).slice(0, 40)
        };
        const biblePrompt = job.parentId ? `Update or create the cohesive ${is3D ? "3D" : "2D"} GameDesignBible for refining this game: "${job.prompt}".

CONTEXT:
${JSON.stringify(bibleInput)}` : is3D ? `Design a rich, non-generic 3D GameDesignBible in Node3D with an articulated 3D mesh protagonist (multi-part Head/Torso/Limbs or multi-mesh hull), WorldEnvironment sky & lighting (DirectionalLight3D + OmniLight3D), sculptural 3D terrain/platforms/landmarks, spatial .gdshader FX, and cohesive 3D obstacles/objectives for: "${job.prompt}".

CONTEXT:
${JSON.stringify(bibleInput)}` : `Design a rich, non-generic 2D GameDesignBible with an articulated protagonist (humanoid anatomy parts if human/character-driven), multi-layer parallax setting, thematic terrain, and cohesive obstacles/mechanics for: "${job.prompt}".

CONTEXT:
${JSON.stringify(bibleInput)}`;
        const bibleRes = await invokeDesignBible(biblePrompt, logCb);
        designBible = bibleRes.bible;
        job.providerId = bibleRes.providerId;
        job.model = bibleRes.model;
        jobStore.appendLog(
          job,
          "info",
          `Art Bible ready (${designBible.visualStyle}): hero=${designBible.protagonist.archetype} [${designBible.protagonist.rigParts.join(", ")}], world="${designBible.world.setting}".`
        );
      } catch (bibleErr) {
        jobStore.appendLog(
          job,
          "warn",
          `Design Bible pass skipped (${formatUpstreamError(bibleErr)}); proceeding directly to authoring with full craftsmanship rules.`
        );
      }
    }
    job.step = "authoring";
    job.progress = 34;
    jobStore.appendLog(
      job,
      "info",
      `Authoring complete ${is3D ? "3D " : ""}Godot 4 project with ${job.providerId}/${job.model}...`
    );
    const targetGodotVersion = classDb.available && classDb.version ? classDb.version : "4.4+";
    const recommendedShaders = selectShadersForPrompt(job.prompt, is3D, designBible);
    const toolkitModules = selectProceduralModulesForPrompt(job.prompt, is3D, designBible);
    const baseContext = {
      task: job.parentId ? "refine_existing_game" : "create_new_game",
      dimension: is3D ? "3D" : "2D",
      user_prompt: job.prompt,
      godot_target: targetGodotVersion,
      design_bible: designBible,
      phase2_visual_toolkit: {
        reusable_shaders: recommendedShaders.map((s) => ({
          id: s.id,
          suggested_path: `shaders/${s.id}.gdshader`,
          category: s.category,
          uniforms: s.uniforms.map((u) => `${u.name}:${u.type}=${u.defaultValue}`),
          code: s.code
        })),
        reusable_procedural_gdscripts: toolkitModules.map((m) => ({
          id: m.id,
          path: m.path,
          class_name: m.className,
          description: m.description,
          code: m.code
        }))
      },
      engine_inventory: classDb.available ? {
        available: true,
        version: classDb.version,
        total_classes: classDb.classes.length,
        runtime_classes: runtimeClasses.slice(0, 180)
      } : { available: false, target: "Godot 4.4+" },
      existing_project_files: existingFiles
    };
    const userPrompt = job.parentId ? `Refine the existing ${is3D ? "3D " : ""}Godot 4 project according to this request: "${job.prompt}". Preserve working mechanics, ensure articulated character visuals and ${is3D ? "3D spatial lighting, PBR textures/shaders, grounded procedural worlds, and Camera3D depth" : "multi-layer parallax/terrain depth"}, remove obsolete files if replaced, and return the COMPLETE updated file manifest.

CONTEXT:
${JSON.stringify(baseContext)}` : is3D ? `Create a brand-new, visually rich, crystal-clear, playable 3D Godot 4 game in Node3D from scratch for this concept: "${job.prompt}". Follow the design_bible strictly and leverage phase2_visual_toolkit (include/adapt the reusable_procedural_gdscripts & reusable_shaders tailored to this exact game theme when helpful\u2014do NOT copy an unrelated genre template): use Node3D / CharacterBody3D / StaticBody3D / Skeleton3D or hierarchical VisualRig joints, AnimationPlayer + GDScript state animations, procedural PBR textures (HGProceduralPBR / ImageTexture.create_from_image normal+roughness), sculpted terrain (SurfaceTool + FastNoiseLite -> ArrayMesh + trimesh collision) + varied multi-branch trees + MultiMeshInstance3D grass when natural landscapes are requested, natural lighting (WorldEnvironment + crisp ProceduralSkyMaterial + DirectionalLight3D with shadow_enabled=true + subtle fog_density <= 0.004, NO pink/magenta fog wash), shader_type spatial .gdshader materials, modular interactive scenes, HUD + mobile touch controls, export_presets.cfg with [preset.0] and [preset.0.options], and a comprehensive tests/playtest.gd printing "[TEST PASS] ..." lines for every verified gameplay mechanic and multi-frame stability check. Do NOT downgrade to 2D or ParallaxBackground.

CONTEXT:
${JSON.stringify(baseContext)}` : `Create a brand-new, visually rich, complete, playable 2D Godot 4 game from scratch for this concept: "${job.prompt}". Follow the design_bible strictly: build articulated multi-part character SVG rigs + procedural/keyframed animations, ParallaxBackground sky & horizon layers, playable terrain/platforms/props, assigned .gdshader + CPUParticles2D juice, and coherent obstacles/objectives. Do not use circle-face placeholders or flat grid backgrounds.

CONTEXT:
${JSON.stringify(baseContext)}`;
    let { payload, providerId, model } = await invokeActiveAuthor(userPrompt, logCb);
    job.providerId = providerId;
    job.model = model;
    job.step = "auditing";
    job.progress = 55;
    const criteria = designBible?.acceptanceCriteria || [];
    const targetRenderer = is3D ? "Godot 4.4+ Forward+ / Mobile 3D" : "Godot 4.4+ Canvas2D / Mobile";
    const repairHistory = [];
    job.repairHistory = repairHistory;
    let sanitized = sanitizeManifestFiles(attachReferencedToolkitFiles(payload.files));
    let audit = auditGodotProject(sanitized.files, criteria);
    let repairAttempts = 0;
    const maxStaticRepairs = 2;
    while ((sanitized.errors.length > 0 || audit.status === "failed") && repairAttempts < maxStaticRepairs) {
      repairAttempts++;
      const errorList = [
        ...sanitized.errors,
        ...audit.findings.filter((f) => f.severity === "error").map((f) => `[${f.file}] (${f.rule}) ${f.message}`)
      ];
      const passRecord = {
        pass: repairAttempts,
        stage: "static",
        defectCount: errorList.length,
        defects: errorList.slice(0, 12),
        resolved: false,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      };
      repairHistory.push(passRecord);
      job.step = "repairing";
      job.progress = 58 + repairAttempts * 8;
      jobStore.appendLog(
        job,
        "warn",
        `Static contract & quality audit found ${errorList.length} defect(s). Running autonomous repair pass ${repairAttempts}/${maxStaticRepairs}...`
      );
      for (const err of errorList.slice(0, 6)) {
        jobStore.appendLog(job, "warn", `  Defect: ${err}`);
      }
      const repairPrompt = `${job.prompt}

AUTONOMOUS REPAIR PASS ${repairAttempts}/${maxStaticRepairs}:
Your generated ${is3D ? "3D " : ""}Godot 4 project failed deterministic static & visual-quality verification with these exact errors:
- ${errorList.slice(0, 12).join("\n- ")}

Fix every defect above while keeping the original game identity, articulated character rig, ${is3D ? "3D meshes/materials/lighting/WorldEnvironment/Camera3D/CollisionShape3D" : "layered parallax world, terrain"}, acceptanceCriteria targets, and mechanics from design_bible. Return the COMPLETE updated manifest.
DESIGN_BIBLE:
${JSON.stringify(designBible)}
CURRENT FILES:
${JSON.stringify(sanitized.files)}`;
      const repaired = await invokeActiveAuthor(repairPrompt, logCb);
      payload = repaired.payload;
      providerId = repaired.providerId;
      model = repaired.model;
      job.providerId = providerId;
      job.model = model;
      sanitized = sanitizeManifestFiles(attachReferencedToolkitFiles(payload.files));
      audit = auditGodotProject(sanitized.files, criteria);
      passRecord.resolved = sanitized.errors.length === 0 && audit.status !== "failed";
      job.repairHistory = repairHistory;
    }
    job.staticAudit = audit;
    if (audit.status === "failed") {
      jobStore.appendLog(
        job,
        "error",
        `Static audit finished with ${audit.findings.filter((f) => f.severity === "error").length} remaining error(s).`
      );
    } else {
      const qm = audit.qualityMetrics;
      const qualityTag = qm ? ` | rig=${qm.hasArticulatedCharacter ? "ok" : "no"}, parallax=${qm.hasParallaxWorld ? "ok" : "no"}, fx=${qm.hasAtmosphereOrShader ? "ok" : "no"}, svgAvg=${qm.avgSvgPrimitives}` : "";
      jobStore.appendLog(
        job,
        "success",
        `Static Godot 4 audit ${audit.status}: ${audit.sceneCount} scene(s), ${audit.scriptCount} script(s), ${audit.shaderCount} shader(s), ${audit.svgCount} SVG asset(s)${qualityTag}.`
      );
    }
    const assetRegistry = buildAssetRegistry(sanitized.files, audit, targetRenderer);
    const brief = {
      generator: "hypergames-author-engine",
      providerId,
      model,
      title: payload.title,
      summary: payload.summary,
      genre: payload.genre,
      features: payload.features,
      controls: payload.controls,
      files: Object.keys(sanitized.files).sort(),
      fileCount: Object.keys(sanitized.files).length,
      repairAttempts,
      prompt: job.prompt,
      designBible,
      acceptanceCriteria: criteria,
      assetRegistry
    };
    job.brief = brief;
    writeProjectToDisk(projectDir, sanitized.files, brief);
    job.step = "verifying_godot";
    job.progress = 78;
    let verification = runGodotVerification(
      projectDir,
      (m) => jobStore.appendLog(job, "info", m)
    );
    let godotRepairPass = 0;
    while (verification.status === "failed" && godotRepairPass < 3) {
      godotRepairPass++;
      const godotPassRecord = {
        pass: repairAttempts + 1,
        stage: "godot",
        defectCount: verification.errors.length,
        defects: verification.errors.slice(0, 12),
        resolved: false,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      };
      repairHistory.push(godotPassRecord);
      job.repairHistory = repairHistory;
      job.step = "repairing";
      job.progress = 82 + godotRepairPass * 3;
      jobStore.appendLog(
        job,
        "warn",
        `Godot engine reported ${verification.errors.length} runtime error(s) in stage '${verification.stage}'. Running live engine repair pass ${godotRepairPass}/3...`
      );
      const currentFiles = readExistingProjectFiles(projectDir);
      const godotRepairPrompt = `${job.prompt}

GODOT RUNTIME FAILURE REPAIR (${godotRepairPass}/3):
Real Godot headless execution failed at stage '${verification.stage}':
- ${verification.errors.slice(0, 10).join("\n- ")}
Recent Godot logs:
${(verification.executionLogs || []).slice(-25).join("\n")}

Fix the failing GDScript/TSCN files without changing or simplifying the game mechanics or acceptanceCriteria. Return the COMPLETE updated manifest.
CURRENT FILES:
${JSON.stringify(currentFiles)}`;
      const rep = await invokeActiveAuthor(godotRepairPrompt, logCb);
      const repSanitized = sanitizeManifestFiles(attachReferencedToolkitFiles(rep.payload.files));
      const repAudit = auditGodotProject(repSanitized.files, criteria);
      job.staticAudit = repAudit;
      repairAttempts++;
      brief.repairAttempts = repairAttempts;
      brief.files = Object.keys(repSanitized.files).sort();
      brief.fileCount = brief.files.length;
      brief.assetRegistry = buildAssetRegistry(repSanitized.files, repAudit, targetRenderer);
      job.brief = brief;
      writeProjectToDisk(projectDir, repSanitized.files, brief);
      verification = runGodotVerification(
        projectDir,
        (m) => jobStore.appendLog(job, "info", m)
      );
      godotPassRecord.resolved = verification.status !== "failed";
      job.repairHistory = repairHistory;
    }
    if (brief.acceptanceCriteria && brief.acceptanceCriteria.length > 0) {
      const checksText = (verification.stages?.playtestChecks || []).join("\n").toLowerCase();
      const updatedCriteria = brief.acceptanceCriteria.map((c) => {
        if (verification.playtestStatus !== "passed") {
          return { ...c, verifiedInPlaytest: false };
        }
        const idHit = checksText.includes(c.id.toLowerCase());
        const tokens = `${c.mechanic} ${path10.posix.basename(c.targetFile || "", path10.posix.extname(c.targetFile || ""))}`.toLowerCase().split(/[^a-z0-9_]+/).filter((t) => t.length >= 4);
        const tokenHit = tokens.some((t) => checksText.includes(t));
        return {
          ...c,
          verifiedInPlaytest: idHit || tokenHit || (verification.stages?.playtestChecks?.length || 0) > 0
        };
      });
      brief.acceptanceCriteria = updatedCriteria;
      if (brief.designBible) {
        brief.designBible.acceptanceCriteria = updatedCriteria;
      }
      fs10.writeFileSync(
        path10.join(projectDir, "hypergames_manifest.json"),
        JSON.stringify(brief, null, 2),
        "utf-8"
      );
    }
    job.godotVerification = verification;
    if (verification.status === "skipped") {
      jobStore.appendLog(job, "info", verification.detail);
    } else if (verification.status === "failed") {
      jobStore.appendLog(job, "error", `Godot verification failed: ${verification.detail}`);
    } else {
      jobStore.appendLog(
        job,
        "success",
        `Godot verification ${verification.status}: ${verification.detail}`
      );
    }
    const finalFiles = readExistingProjectFiles(projectDir);
    const shaderInputs = Object.entries(finalFiles).filter(([p]) => p.endsWith(".gdshader")).map(([p, code]) => ({ path: p, code }));
    if (shaderInputs.length > 0) {
      const shaderResults = validateShadersInGodot(shaderInputs);
      const loadedCount = shaderResults.filter((r) => r.godotLoaded).length;
      const failedShaders = shaderResults.filter((r) => !r.valid);
      if (failedShaders.length > 0) {
        jobStore.appendLog(
          job,
          "warn",
          `Shader validation flagged ${failedShaders.length} shader issue(s): ${failedShaders.flatMap((f) => f.errors).slice(0, 3).join("; ")}`
        );
      } else {
        jobStore.appendLog(
          job,
          "info",
          `Verified ${shaderInputs.length} shader(s) (${loadedCount} loaded cleanly in Godot ShaderMaterial).`
        );
      }
    }
    const visualEval = evaluateProjectVisuals(projectDir);
    job.visualEvaluation = visualEval;
    jobStore.appendLog(
      job,
      visualEval.status === "failed" ? "warn" : visualEval.status === "passed" ? "success" : "info",
      visualEval.summary
    );
    job.step = "packaging";
    job.progress = 92;
    const { info } = await packageProjectZip(projectDir, job.jobId);
    job.artifact = info;
    jobStore.appendLog(
      job,
      "success",
      `Packaged ${info.filename} (${Math.max(1, Math.round(info.sizeBytes / 1024))} KB, sha256 ${info.sha256.slice(0, 12)}...).`
    );
    job.status = "done";
    job.step = "done";
    job.progress = 100;
    jobStore.save(job);
  } catch (err) {
    const failedStep = job.step;
    job.status = "error";
    job.step = "error";
    job.error = formatUpstreamError(err);
    jobStore.appendLog(
      job,
      "error",
      `Pipeline failed during '${failedStep}': ${job.error}`
    );
  }
}

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var isProd = process.env.NODE_ENV === "production";
function getPublicProviderStatus() {
  const ext = loadExternalProvider();
  const geminiAvailable = Boolean(process.env.GEMINI_API_KEY);
  const geminiModel = process.env.HIPERGAMES_GEMINI_MODEL || "gemini-3.6-flash";
  const usingExternal = ext.mode === "openai_compatible" && Boolean(ext.baseUrl && ext.apiKey && ext.model);
  return {
    mode: usingExternal ? "openai_compatible" : "gemini_builtin",
    geminiAvailable,
    geminiModel,
    activeProviderId: usingExternal ? ext.label || "openai-compatible" : "gemini",
    activeLabel: usingExternal ? `${ext.label || "Custom OpenAI-Compatible"}` : "Google Gemini (Server Engine)",
    activeModel: usingExternal ? ext.model || "custom" : geminiModel,
    externalConfigured: Boolean(ext.baseUrl && ext.apiKey && ext.model),
    externalBaseUrl: ext.baseUrl || null,
    externalModel: ext.model || null,
    externalApiKeyMasked: maskSecret(ext.apiKey),
    externalVerified: Boolean(ext.verified)
  };
}
function createJobRecord(prompt, parentId = null) {
  const provider = getPublicProviderStatus();
  const now = Date.now();
  const job = {
    jobId: `hg_${now.toString(36)}_${crypto3.randomBytes(3).toString("hex")}`,
    prompt: prompt.trim(),
    parentId,
    status: "queued",
    step: "queued",
    progress: 0,
    providerId: provider.activeProviderId,
    model: provider.activeModel,
    brief: null,
    staticAudit: null,
    godotVerification: null,
    artifact: null,
    apk: null,
    github: null,
    repairHistory: [],
    logs: [],
    error: null,
    createdAt: now,
    updatedAt: now
  };
  jobStore.save(job);
  return job;
}
async function startServer() {
  ensureDataDirs();
  jobStore.loadAll();
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.get("/api/health", (_req, res) => {
    const prov = getPublicProviderStatus();
    res.json({
      ok: true,
      app: "hyperGames Studio",
      provider: prov,
      githubConnected: getPublicGitHubStatus().configured
    });
  });
  app.get("/api/diagnostics", (_req, res) => {
    res.json(collectHostDiagnostics());
  });
  app.get("/api/apk/doctor", (_req, res) => {
    const doctor = probeApkToolchain();
    if (!doctor) {
      res.status(503).json({
        error: "APK toolchain probe is unavailable (backend/hipergames/apk_cli.py or python3 missing)."
      });
      return;
    }
    res.json(doctor);
  });
  app.get("/api/shaders", (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category : void 0;
    const shaderType = typeof req.query.shaderType === "string" ? req.query.shaderType : void 0;
    const tag = typeof req.query.tag === "string" ? req.query.tag : void 0;
    res.json({ shaders: listShaderLibrary({ category, shaderType, tag }) });
  });
  app.post("/api/shaders/customize", (req, res) => {
    const shaderId = String(req.body?.shaderId || "").trim();
    const preset = req.body?.preset;
    const uniformOverrides = req.body?.uniformOverrides;
    const result = customizeShader(shaderId, { preset, uniformOverrides });
    if (!result) {
      res.status(404).json({ error: `Shader '${shaderId}' not found in internal library.` });
      return;
    }
    res.json(result);
  });
  app.post("/api/shaders/validate", (req, res) => {
    const rawList = Array.isArray(req.body?.shaders) ? req.body.shaders : req.body?.code ? [{ path: String(req.body.path || "shaders/custom.gdshader"), code: String(req.body.code), shaderId: req.body.shaderId }] : [];
    if (rawList.length === 0) {
      res.status(400).json({ error: "Provide { code, path? } or { shaders: [...] } to validate." });
      return;
    }
    res.json({ results: validateShadersInGodot(rawList) });
  });
  app.get("/api/providers", (_req, res) => {
    res.json(getPublicProviderStatus());
  });
  app.put("/api/providers/external", async (req, res) => {
    const { mode, baseUrl, model, apiKey, label, verifyNow } = req.body || {};
    if (mode === "gemini_builtin") {
      const existing2 = loadExternalProvider();
      saveExternalProvider({ ...existing2, mode: "gemini_builtin" });
      res.json(getPublicProviderStatus());
      return;
    }
    const existing = loadExternalProvider();
    const resolvedUrl = String(baseUrl || existing.baseUrl || "").trim();
    const resolvedModel = String(model || existing.model || "").trim();
    const resolvedKey = String(apiKey || existing.apiKey || "").trim();
    const resolvedLabel = String(label || existing.label || "OpenAI-Compatible").trim();
    if (!resolvedUrl || !/^https?:\/\//.test(resolvedUrl)) {
      res.status(400).json({ error: "Provide a valid http:// or https:// Base URL." });
      return;
    }
    if (!resolvedModel) {
      res.status(400).json({ error: "Model ID is required." });
      return;
    }
    if (!resolvedKey) {
      res.status(400).json({ error: "Bearer token / API key is required for external endpoint." });
      return;
    }
    let verified = false;
    let verifyResult = null;
    if (verifyNow !== false) {
      verifyResult = await verifyExternalOpenAICompatible({
        baseUrl: resolvedUrl,
        apiKey: resolvedKey,
        model: resolvedModel
      });
      if (!verifyResult.ok) {
        res.status(400).json({
          error: verifyResult.error || "External endpoint verification failed.",
          verification: verifyResult
        });
        return;
      }
      verified = true;
    }
    saveExternalProvider({
      mode: "openai_compatible",
      baseUrl: resolvedUrl.replace(/\/+$/, ""),
      model: resolvedModel,
      apiKey: resolvedKey,
      label: resolvedLabel,
      verified,
      lastCheckedAt: Date.now()
    });
    res.json({
      provider: getPublicProviderStatus(),
      verification: verifyResult
    });
  });
  app.get("/api/github/status", (_req, res) => {
    res.json(getPublicGitHubStatus());
  });
  app.put("/api/github/token", async (req, res) => {
    const token = String(req.body?.token || "");
    const result = await verifyAndSaveGitHubToken(token);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(getPublicGitHubStatus());
  });
  app.delete("/api/github/token", (_req, res) => {
    disconnectGitHub();
    res.json(getPublicGitHubStatus());
  });
  app.delete("/api/credentials", (_req, res) => {
    clearExternalProvider();
    disconnectGitHub();
    res.json({
      cleared: true,
      provider: getPublicProviderStatus(),
      github: getPublicGitHubStatus()
    });
  });
  app.post("/api/github/publish-workspace", async (req, res) => {
    try {
      const published = await publishWorkspaceToGitHub({
        repoName: req.body?.repoName,
        isPrivate: req.body?.isPrivate ?? true,
        commitMessage: req.body?.commitMessage
      });
      res.json({ github: published });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
  app.get("/api/jobs", (_req, res) => {
    res.json({ jobs: jobStore.list() });
  });
  app.post("/api/jobs", (req, res) => {
    const prompt = String(req.body?.prompt || "");
    if (isTrivialPrompt(prompt)) {
      res.status(400).json({
        error: "Describe a concrete game concept (genre, mechanics, controls, objective, or visual style). Short greetings or test pings are rejected."
      });
      return;
    }
    const prov = getPublicProviderStatus();
    if (prov.mode === "gemini_builtin" && !prov.geminiAvailable) {
      res.status(503).json({
        error: "No AI engine is configured on the server. Set GEMINI_API_KEY in environment secrets or connect an external OpenAI-compatible endpoint."
      });
      return;
    }
    const job = createJobRecord(prompt);
    void runAuthoringPipeline(job);
    res.status(202).json({ job });
  });
  app.get("/api/jobs/:jobId", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    res.json({ job });
  });
  app.get("/api/jobs/:jobId/stream", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    const sendSnapshot = () => {
      const current = jobStore.get(req.params.jobId);
      if (!current) return false;
      res.write(`data: ${JSON.stringify(current)}

`);
      return current.status === "done" || current.status === "error";
    };
    if (sendSnapshot()) {
      res.end();
      return;
    }
    const timer = setInterval(() => {
      const finished = sendSnapshot();
      if (finished) {
        clearInterval(timer);
        res.end();
      }
    }, 500);
    req.on("close", () => {
      clearInterval(timer);
    });
  });
  app.get("/api/jobs/:jobId/files", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const projectDir = path11.join(PROJECTS_DIR, job.jobId);
    if (!fs11.existsSync(projectDir)) {
      res.status(409).json({ error: "Project files are not written yet." });
      return;
    }
    const binaryExts = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".glb", ".gltf", ".bin", ".ogg", ".wav", ".mp3", ".ttf", ".otf"]);
    const files = {};
    const walk = (dir) => {
      for (const entry of fs11.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === ".godot" || entry.name === ".git") continue;
        const full = path11.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path11.relative(projectDir, full).replace(/\\/g, "/");
          const ext = path11.posix.extname(rel).toLowerCase();
          if (binaryExts.has(ext)) {
            const sz = fs11.statSync(full).size;
            files[rel] = `[binary asset: ${rel} (${sz} bytes)]`;
          } else {
            files[rel] = fs11.readFileSync(full, "utf-8");
          }
        }
      }
    };
    walk(projectDir);
    res.json({ jobId: job.jobId, files });
  });
  app.post("/api/jobs/:jobId/refine", (req, res) => {
    const parent = jobStore.get(req.params.jobId);
    if (!parent) {
      res.status(404).json({ error: "Parent job not found." });
      return;
    }
    if (parent.status !== "done") {
      res.status(409).json({ error: "Wait until the parent job finishes before refining." });
      return;
    }
    const prompt = String(req.body?.prompt || "");
    if (isTrivialPrompt(prompt)) {
      res.status(400).json({ error: "Describe the specific refinement or feature to add." });
      return;
    }
    const child = createJobRecord(prompt, parent.jobId);
    void runAuthoringPipeline(child);
    res.status(202).json({ job: child });
  });
  app.post("/api/jobs/:jobId/verify", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const projectDir = path11.join(PROJECTS_DIR, job.jobId);
    if (!fs11.existsSync(projectDir)) {
      res.status(409).json({ error: "Project files are not written on disk." });
      return;
    }
    const report = runGodotVerification(projectDir, (msg) => {
      jobStore.appendLog(job, "info", msg);
    });
    job.godotVerification = report;
    jobStore.appendLog(
      job,
      report.status === "failed" ? "error" : report.status === "skipped" ? "warn" : "success",
      `On-demand Godot verification (${report.status}): ${report.detail}`
    );
    jobStore.save(job);
    res.json({ job });
  });
  app.post("/api/jobs/:jobId/visual-eval", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const projectDir = path11.join(PROJECTS_DIR, job.jobId);
    if (!fs11.existsSync(projectDir)) {
      res.status(409).json({ error: "Project files are not written on disk." });
      return;
    }
    const captures = Array.isArray(req.body?.captures) ? req.body.captures : void 0;
    const visualEvaluation = evaluateProjectVisuals(projectDir, captures);
    job.visualEvaluation = visualEvaluation;
    jobStore.appendLog(
      job,
      visualEvaluation.status === "failed" ? "warn" : visualEvaluation.status === "passed" ? "success" : "info",
      visualEvaluation.summary
    );
    jobStore.save(job);
    res.json({ job, visualEvaluation });
  });
  app.post("/api/jobs/:jobId/retry", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    if (job.status === "running" || job.status === "queued") {
      res.status(409).json({ error: "Job is already running." });
      return;
    }
    job.status = "queued";
    job.step = "queued";
    job.progress = 0;
    job.error = null;
    job.staticAudit = null;
    job.godotVerification = null;
    job.artifact = null;
    job.apk = null;
    job.repairHistory = [];
    job.logs = [];
    jobStore.save(job);
    void runAuthoringPipeline(job);
    res.status(202).json({ job });
  });
  app.delete("/api/jobs/:jobId", (req, res) => {
    const deleted = jobStore.delete(req.params.jobId);
    if (!deleted) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    res.json({ deleted: true });
  });
  app.get("/api/jobs/:jobId/artifact", async (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const projectDir = path11.join(PROJECTS_DIR, job.jobId);
    const filename = job.artifact?.filename || `hipergames_${job.jobId}.zip`;
    let zipPath = path11.join(ARTIFACTS_DIR, filename);
    if (!fs11.existsSync(zipPath)) {
      if (!fs11.existsSync(projectDir)) {
        res.status(404).json({ error: "Artifact and project files are missing on disk." });
        return;
      }
      const packaged = await packageProjectZip(projectDir, job.jobId);
      zipPath = packaged.zipPath;
      job.artifact = packaged.info;
      jobStore.save(job);
    }
    res.download(zipPath, path11.basename(zipPath));
  });
  app.post("/api/jobs/:jobId/apk", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const projectDir = path11.join(PROJECTS_DIR, job.jobId);
    if (!fs11.existsSync(projectDir)) {
      res.status(409).json({ error: "Project files are not written on disk." });
      return;
    }
    const rawMode = String(req.body?.mode || "auto");
    const mode = rawMode === "builtin" || rawMode === "gradle" ? rawMode : "auto";
    const apk = runApkExport(projectDir, job.jobId, mode);
    job.apk = apk;
    for (const ln of apk.logs || []) {
      jobStore.appendLog(job, "info", `[APK] ${ln}`);
    }
    jobStore.appendLog(
      job,
      apk.status === "ok" ? "success" : apk.status === "needs_setup" || apk.status === "skipped" ? "warn" : "error",
      `APK export (${apk.status}): ${apk.detail}`
    );
    jobStore.save(job);
    res.json({ job, apk });
  });
  app.get("/api/jobs/:jobId/apk", (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    if (!job.apk || job.apk.status !== "ok" || !job.apk.path || !fs11.existsSync(job.apk.path)) {
      res.status(409).json({
        error: job.apk?.detail || "APK has not been built for this project yet.",
        apk: job.apk || null
      });
      return;
    }
    res.download(job.apk.path, path11.basename(job.apk.path));
  });
  app.post("/api/jobs/:jobId/github/publish", async (req, res) => {
    const job = jobStore.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    if (job.status !== "done" || !job.brief) {
      res.status(409).json({ error: "Complete the build before publishing to GitHub." });
      return;
    }
    try {
      const published = await publishJobToGitHub(job.jobId, job.brief.title, {
        repoName: req.body?.repoName,
        isPrivate: req.body?.isPrivate ?? true,
        commitMessage: req.body?.commitMessage
      });
      job.github = published;
      jobStore.appendLog(
        job,
        "success",
        `Published to GitHub: ${published.url} (commit ${published.commitSha.slice(0, 7)})`
      );
      res.json({ github: published });
    } catch (err) {
      const msg = err.message;
      res.status(400).json({ error: msg });
    }
  });
  app.get("/api/bundle/info", (req, res) => {
    try {
      const rebuild = req.query.rebuild === "1";
      const info = buildTermuxBundle(rebuild);
      res.json({
        filename: info.filename,
        sizeBytes: info.sizeBytes,
        sha256: info.sha256,
        createdAt: info.createdAt,
        includesDist: info.includesDist,
        includesServerJs: info.includesServerJs,
        includesPythonBackend: info.includesPythonBackend
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.get("/api/bundle/download", (req, res) => {
    try {
      const rebuild = req.query.rebuild === "1";
      const info = buildTermuxBundle(rebuild);
      res.download(info.path, info.filename);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  const runningBundled = path11.basename(process.argv[1] || "") === "server.js";
  const distDir = path11.resolve(process.cwd(), "dist");
  const useViteDev = !isProd && !runningBundled;
  if (useViteDev) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path11.join(distDir, "index.html"));
    });
  }
  const host = process.env.HIPERGAMES_HOST || "0.0.0.0";
  app.listen(PORT, host, () => {
    const displayHost = host === "0.0.0.0" ? "127.0.0.1" : host;
    console.log("============================================================");
    console.log(`  hyperGames Studio escuchando en http://${host}:${PORT}`);
    console.log(`  Abre el Frontend Web en:  http://${displayHost}:${PORT}`);
    console.log(`  API de diagn\xF3stico:       http://${displayHost}:${PORT}/api/diagnostics`);
    console.log("============================================================");
  });
}
startServer().catch((err) => {
  console.error("Fatal server error:", err);
  process.exit(1);
});
