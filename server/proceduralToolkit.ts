import type { GameDesignBible } from './types.ts';

export type ProceduralModuleId =
  | 'procedural_pbr'
  | 'biome_world_builder'
  | 'rig_animator_builder'
  | 'prop_kit';

export interface ProceduralToolkitModule {
  id: ProceduralModuleId;
  path: string;
  className: string;
  description: string;
  code: string;
}

const PROCEDURAL_PBR_GD = `class_name HGProceduralPBR
extends RefCounted

## Generates synchronous PBR ImageTexture sets (albedo, Sobel normal, roughness)
## without external files or threaded NoiseTexture2D headless delays.

static func make_noise(seed_val: int, freq: float = 0.06, octaves: int = 4) -> FastNoiseLite:
\tvar fn := FastNoiseLite.new()
\tfn.seed = seed_val
\tfn.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
\tfn.frequency = freq
\tfn.fractal_type = FastNoiseLite.FRACTAL_FBM
\tfn.fractal_octaves = octaves
\treturn fn

static func build_pbr_texture_set(
\tpreset: String,
\tseed_val: int = 101,
\tsize: int = 128,
\tbase_tint: Color = Color(1, 1, 1, 1)
) -> Dictionary:
\tvar fn := make_noise(seed_val, 0.08 if preset != "bark" else 0.14, 4)
\tvar heights := PackedFloat32Array()
\theights.resize(size * size)

\tvar albedo_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
\tvar rough_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)

\tfor y in range(size):
\t\tfor x in range(size):
\t\t\tvar nx := float(x)
\t\t\tvar ny := float(y)
\t\t\tvar n := 0.0
\t\t\tif preset == "bark":
\t\t\t\t# Vertical furrowed ridges + micro knots
\t\t\t\tn = fn.get_noise_2d(nx * 2.4, ny * 0.35) * 0.65 + sin(nx * 0.45 + fn.get_noise_2d(nx, ny) * 2.2) * 0.25
\t\t\telif preset == "grass":
\t\t\t\tn = fn.get_noise_2d(nx * 1.4, ny * 1.4) * 0.6 + fn.get_noise_2d(nx * 4.2, ny * 4.2) * 0.3
\t\t\telif preset == "stone":
\t\t\t\tn = abs(fn.get_noise_2d(nx * 1.2, ny * 1.2)) * 0.7 + fn.get_noise_2d(nx * 3.8, ny * 3.8) * 0.25
\t\t\telif preset == "wood":
\t\t\t\tn = sin(ny * 0.48 + fn.get_noise_2d(nx * 0.35, ny * 1.5) * 3.0) * 0.4 + 0.15 * fn.get_noise_2d(nx * 2.0, ny * 2.0)
\t\t\telse:
\t\t\t\tn = fn.get_noise_2d(nx, ny)
\t\t\tvar h := clampf(n * 0.5 + 0.5, 0.0, 1.0)
\t\t\theights[y * size + x] = h

\t\t\tvar col := base_tint
\t\t\tvar r_val := 0.75
\t\t\tif preset == "grass":
\t\t\t\tvar c_lo := Color(0.14, 0.34, 0.12) * base_tint
\t\t\t\tvar c_hi := Color(0.28, 0.54, 0.19) * base_tint
\t\t\t\tcol = c_lo.lerp(c_hi, h)
\t\t\t\tr_val = lerpf(0.92, 0.74, h)
\t\t\telif preset == "bark":
\t\t\t\tvar b_lo := Color(0.16, 0.10, 0.06) * base_tint
\t\t\t\tvar b_hi := Color(0.36, 0.24, 0.15) * base_tint
\t\t\t\tcol = b_lo.lerp(b_hi, h)
\t\t\t\tr_val = lerpf(0.96, 0.78, h)
\t\t\telif preset == "stone":
\t\t\t\tvar s_lo := Color(0.28, 0.30, 0.33) * base_tint
\t\t\t\tvar s_hi := Color(0.48, 0.50, 0.53) * base_tint
\t\t\t\tcol = s_lo.lerp(s_hi, h)
\t\t\t\tr_val = lerpf(0.94, 0.72, h)
\t\t\telif preset == "wood":
\t\t\t\tvar w_lo := Color(0.30, 0.20, 0.11) * base_tint
\t\t\t\tvar w_hi := Color(0.52, 0.37, 0.22) * base_tint
\t\t\t\tcol = w_lo.lerp(w_hi, h)
\t\t\t\tr_val = lerpf(0.84, 0.62, h)
\t\t\telse:
\t\t\t\tcol = base_tint * lerpf(0.76, 1.08, h)
\t\t\t\tr_val = lerpf(0.85, 0.45, h)

\t\t\talbedo_img.set_pixel(x, y, col)
\t\t\trough_img.set_pixel(x, y, Color(r_val, r_val, r_val, 1.0))

\t# Sobel gradient normal map generation
\tvar normal_img := Image.create_empty(size, size, false, Image.FORMAT_RGBA8)
\tvar strength := 2.4
\tfor y in range(size):
\t\tvar ym := (y - 1 + size) % size
\t\tvar yp := (y + 1) % size
\t\tfor x in range(size):
\t\t\tvar xm := (x - 1 + size) % size
\t\t\tvar xp := (x + 1) % size
\t\t\tvar dx := (heights[y * size + xp] - heights[y * size + xm]) * strength
\t\t\tvar dy := (heights[yp * size + x] - heights[ym * size + x]) * strength
\t\t\tvar nrm := Vector3(-dx, -dy, 1.0).normalized()
\t\t\tnormal_img.set_pixel(x, y, Color(nrm.x * 0.5 + 0.5, nrm.y * 0.5 + 0.5, nrm.z * 0.5 + 0.5, 1.0))

\treturn {
\t\t"albedo": ImageTexture.create_from_image(albedo_img),
\t\t"normal": ImageTexture.create_from_image(normal_img),
\t\t"roughness": ImageTexture.create_from_image(rough_img),
\t}

static func make_pbr_material(
\tpreset: String,
\tseed_val: int = 101,
\tuv_scale: Vector3 = Vector3(4.0, 4.0, 4.0),
\tbase_tint: Color = Color(1, 1, 1, 1),
\tmetallic: float = 0.0
) -> StandardMaterial3D:
\tvar maps := build_pbr_texture_set(preset, seed_val, 128, base_tint)
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_texture = maps["albedo"]
\tmat.normal_enabled = true
\tmat.normal_texture = maps["normal"]
\tmat.normal_scale = 0.85
\tmat.roughness_texture = maps["roughness"]
\tmat.roughness = 0.95
\tmat.metallic = metallic
\tmat.uv1_scale = uv_scale
\tmat.uv1_triplanar = (preset == "stone" or preset == "grass")
\treturn mat
`;

const BIOME_WORLD_BUILDER_GD = `class_name HGBiomeWorldBuilder
extends RefCounted

## Autonomous procedural 3D world generator:
## - Sculpted FastNoiseLite + SurfaceTool heightfield terrain with river channel & collision
## - Multi-species organic varied trees (tapered trunks, branches, asymmetric foliage clusters)
## - Dense MultiMeshInstance3D grass tufts anchored strictly to height_at(x, z)

static func height_at(noise: FastNoiseLite, x: float, z: float, amplitude: float = 5.5, river_width: float = 4.2) -> float:
\tvar h := noise.get_noise_2d(x, z) * amplitude
\t# Gentle rolling hills + outer mountain rim
\tvar radial := Vector2(x, z).length()
\tif radial > 26.0:
\t\th += pow((radial - 26.0) * 0.16, 1.45)
\t# Carve smooth meandering riverbed along X curve
\tvar river_center_x := sin(z * 0.085) * 6.5
\tvar dist_river := absf(x - river_center_x)
\tif dist_river < river_width * 2.1:
\t\tvar t := clampf(1.0 - dist_river / (river_width * 2.1), 0.0, 1.0)
\t\th = lerpf(h, -1.65, t * t * (3.0 - 2.0 * t))
\treturn h

static func slope_normal_at(noise: FastNoiseLite, x: float, z: float, amplitude: float = 5.5) -> Vector3:
\tvar eps := 0.5
\tvar hL := height_at(noise, x - eps, z, amplitude)
\tvar hR := height_at(noise, x + eps, z, amplitude)
\tvar hD := height_at(noise, x, z - eps, amplitude)
\tvar hU := height_at(noise, x, z + eps, amplitude)
\treturn Vector3(hL - hR, 2.0 * eps, hD - hU).normalized()

static func build_terrain(
\tparent: Node3D,
\tseed_val: int = 42,
\tworld_size: float = 84.0,
\tsegments: int = 56,
\tamplitude: float = 5.5,
\tmaterial: Material = null
) -> Dictionary:
\tvar noise := FastNoiseLite.new()
\tnoise.seed = seed_val
\tnoise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
\tnoise.frequency = 0.024
\tnoise.fractal_octaves = 4

\tvar st := SurfaceTool.new()
\tst.begin(Mesh.PRIMITIVE_TRIANGLES)
\tvar half := world_size * 0.5
\tvar step := world_size / float(segments)

\tfor gz in range(segments):
\t\tfor gx in range(segments):
\t\t\tvar x0 := -half + float(gx) * step
\t\t\tvar x1 := x0 + step
\t\t\tvar z0 := -half + float(gz) * step
\t\t\tvar z1 := z0 + step

\t\t\tvar p00 := Vector3(x0, height_at(noise, x0, z0, amplitude), z0)
\t\t\tvar p10 := Vector3(x1, height_at(noise, x1, z0, amplitude), z0)
\t\t\tvar p01 := Vector3(x0, height_at(noise, x0, z1, amplitude), z1)
\t\t\tvar p11 := Vector3(x1, height_at(noise, x1, z1, amplitude), z1)

\t\t\tvar uv00 := Vector2(float(gx) / float(segments), float(gz) / float(segments))
\t\t\tvar uv10 := Vector2(float(gx + 1) / float(segments), float(gz) / float(segments))
\t\t\tvar uv01 := Vector2(float(gx) / float(segments), float(gz + 1) / float(segments))
\t\t\tvar uv11 := Vector2(float(gx + 1) / float(segments), float(gz + 1) / float(segments))

\t\t\tfor tri in [[p00, p10, p11, uv00, uv10, uv11], [p00, p11, p01, uv00, uv11, uv01]]:
\t\t\t\tfor idx in range(3):
\t\t\t\t\tvar pos: Vector3 = tri[idx]
\t\t\t\t\tvar nrm := slope_normal_at(noise, pos.x, pos.z, amplitude)
\t\t\t\t\tst.set_normal(nrm)
\t\t\t\t\tst.set_uv(tri[idx + 3])
\t\t\t\t\tvar shade := clampf(0.86 + 0.14 * nrm.y, 0.72, 1.08)
\t\t\t\t\tst.set_color(Color(shade, shade, shade, 1.0))
\t\t\t\t\tst.add_vertex(pos)

\tvar array_mesh := st.commit()
\tvar body := StaticBody3D.new()
\tbody.name = "ProceduralTerrain"
\tvar mesh_inst := MeshInstance3D.new()
\tmesh_inst.name = "TerrainMesh"
\tmesh_inst.mesh = array_mesh
\tif material != null:
\t\tmesh_inst.material_override = material
\tvar col := CollisionShape3D.new()
\tcol.name = "TerrainCollision"
\tcol.shape = array_mesh.create_trimesh_shape()
\tbody.add_child(mesh_inst)
\tbody.add_child(col)
\tparent.add_child(body)
\treturn {"noise": noise, "body": body, "mesh": mesh_inst}

static func _add_limb_segment(
\tst: SurfaceTool,
\tp0: Vector3,
\tp1: Vector3,
\tr0: float,
\tr1: float,
\tsides: int,
\tcolor_val: Color
) -> void:
\tvar axis := (p1 - p0)
\tvar length := axis.length()
\tif length < 0.001:
\t\treturn
\tvar dir := axis / length
\tvar ref := Vector3.RIGHT if absf(dir.y) > 0.9 else Vector3.UP
\tvar t1 := dir.cross(ref).normalized()
\tvar t2 := dir.cross(t1).normalized()
\tfor i in range(sides):
\t\tvar a0 := TAU * float(i) / float(sides)
\t\tvar a1 := TAU * float(i + 1) / float(sides)
\t\tvar n0 := t1 * cos(a0) + t2 * sin(a0)
\t\tvar n1 := t1 * cos(a1) + t2 * sin(a1)
\t\tvar b0 := p0 + n0 * r0
\t\tvar b1 := p0 + n1 * r0
\t\tvar u0 := p1 + n0 * r1
\t\tvar u1 := p1 + n1 * r1
\t\tfor v_tri in [[b0, u0, u1, n0, n0, n1], [b0, u1, b1, n0, n1, n1]]:
\t\t\tfor k in range(3):
\t\t\t\tst.set_normal(v_tri[k + 3])
\t\t\t\tst.set_uv(Vector2(float(i) / float(sides), float(k % 2)))
\t\t\t\tst.set_color(color_val)
\t\t\t\tst.add_vertex(v_tri[k])

static func _add_displaced_crown(
\tst: SurfaceTool,
\tcenter: Vector3,
\tradius: Vector3,
\trng: RandomNumberGenerator,
\tbase_col: Color
) -> void:
\tvar sphere := SphereMesh.new()
\tsphere.radius = 1.0
\tsphere.height = 2.0
\tsphere.radial_segments = 10
\tsphere.rings = 6
\tvar arrays := sphere.get_mesh_arrays()
\tvar verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
\tvar indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
\tvar displaced := PackedVector3Array()
\tdisplaced.resize(verts.size())
\tfor i in range(verts.size()):
\t\tvar v := verts[i]
\t\tvar wobble := 0.84 + 0.30 * absf(sin(v.x * 3.7 + center.x) * cos(v.z * 4.1 + center.z))
\t\tdisplaced[i] = center + Vector3(v.x * radius.x, v.y * radius.y, v.z * radius.z) * wobble
\tfor j in range(0, indices.size(), 3):
\t\tvar p0 := displaced[indices[j]]
\t\tvar p1 := displaced[indices[j + 1]]
\t\tvar p2 := displaced[indices[j + 2]]
\t\tvar face_n := (p1 - p0).cross(p2 - p0).normalized()
\t\tvar shade := clampf(0.82 + face_n.y * 0.25 + rng.randf_range(-0.04, 0.06), 0.65, 1.15)
\t\tfor p in [p0, p2, p1]:
\t\t\tst.set_normal(-face_n if face_n.dot((p - center).normalized()) < 0.0 else face_n)
\t\t\tst.set_uv(Vector2(clampf((p.x - center.x) * 0.2 + 0.5, 0.0, 1.0), clampf(1.0 - (p.y - center.y) / maxf(radius.y, 0.4) * 0.5, 0.0, 1.0)))
\t\t\tst.set_color(base_col * shade)
\t\t\tst.add_vertex(p)

static func create_varied_tree(
\ttree_seed: int,
\tbark_mat: Material = null,
\tfoliage_mat: Material = null
) -> Node3D:
\tvar rng := RandomNumberGenerator.new()
\trng.seed = tree_seed
\tvar tree_root := Node3D.new()
\ttree_root.name = "OrganicTree_%d" % tree_seed

\tvar trunk_h := rng.randf_range(3.6, 5.8)
\tvar base_r := rng.randf_range(0.24, 0.38)
\tvar lean_x := rng.randf_range(-0.45, 0.45)
\tvar lean_z := rng.randf_range(-0.45, 0.45)

\tvar trunk_st := SurfaceTool.new()
\ttrunk_st.begin(Mesh.PRIMITIVE_TRIANGLES)
\tvar p0 := Vector3(0.0, -0.2, 0.0)
\tvar p1 := Vector3(lean_x * 0.4, trunk_h * 0.45, lean_z * 0.4)
\tvar p2 := Vector3(lean_x, trunk_h * 0.88, lean_z)
\t_add_limb_segment(trunk_st, p0, p1, base_r * 1.25, base_r * 0.78, 8, Color(0.88, 0.84, 0.80))
\t_add_limb_segment(trunk_st, p1, p2, base_r * 0.78, base_r * 0.42, 7, Color(0.95, 0.90, 0.86))

\tvar branch_tips: Array[Vector3] = [p2 + Vector3(0.0, 0.55, 0.0)]
\tvar branch_count := rng.randi_range(3, 5)
\tfor b in range(branch_count):
\t\tvar ang := TAU * float(b) / float(branch_count) + rng.randf_range(-0.35, 0.35)
\t\tvar attach_t := rng.randf_range(0.58, 0.92)
\t\tvar start_pt := p1.lerp(p2, attach_t)
\t\tvar reach := rng.randf_range(1.1, 2.0)
\t\tvar tip := start_pt + Vector3(cos(ang) * reach, rng.randf_range(0.75, 1.5), sin(ang) * reach)
\t\t_add_limb_segment(trunk_st, start_pt, tip, base_r * 0.38, base_r * 0.14, 6, Color(0.9, 0.85, 0.8))
\t\tbranch_tips.append(tip)

\tvar trunk_mesh := MeshInstance3D.new()
\ttrunk_mesh.name = "TrunkAndBranches"
\ttrunk_mesh.mesh = trunk_st.commit()
\tif bark_mat != null:
\t\ttrunk_mesh.material_override = bark_mat
\ttree_root.add_child(trunk_mesh)

\tvar leaf_st := SurfaceTool.new()
\tleaf_st.begin(Mesh.PRIMITIVE_TRIANGLES)
\tvar hue_shift := rng.randf_range(-0.04, 0.05)
\tvar leaf_tint := Color.from_hsv(clampf(0.30 + hue_shift, 0.22, 0.38), rng.randf_range(0.45, 0.68), rng.randf_range(0.72, 0.95))
\tfor tip in branch_tips:
\t\tvar rx := rng.randf_range(0.95, 1.55)
\t\tvar ry := rng.randf_range(0.72, 1.25)
\t\tvar rz := rng.randf_range(0.95, 1.55)
\t\t_add_displaced_crown(leaf_st, tip + Vector3(0, 0.25, 0), Vector3(rx, ry, rz), rng, leaf_tint)
\t\tif rng.randf() > 0.35:
\t\t\t_add_displaced_crown(leaf_st, tip + Vector3(rng.randf_range(-0.6, 0.6), rng.randf_range(-0.2, 0.5), rng.randf_range(-0.6, 0.6)), Vector3(rx * 0.72, ry * 0.7, rz * 0.72), rng, leaf_tint * 0.92)

\tvar foliage_mesh := MeshInstance3D.new()
\tfoliage_mesh.name = "CanopyClusters"
\tfoliage_mesh.mesh = leaf_st.commit()
\tif foliage_mat != null:
\t\tfoliage_mesh.material_override = foliage_mat
\ttree_root.add_child(foliage_mesh)

\tvar sb := StaticBody3D.new()
\tsb.name = "TrunkCollider"
\tvar col := CollisionShape3D.new()
\tvar cyl := CylinderShape3D.new()
\tcyl.radius = base_r * 1.15
\tcyl.height = trunk_h
\tcol.shape = cyl
\tcol.position = Vector3(lean_x * 0.5, trunk_h * 0.5, lean_z * 0.5)
\tsb.add_child(col)
\ttree_root.add_child(sb)
\treturn tree_root

static func build_grass_tuft_mesh() -> ArrayMesh:
\tvar st := SurfaceTool.new()
\tst.begin(Mesh.PRIMITIVE_TRIANGLES)
\tfor b in range(3):
\t\tvar ang := TAU * float(b) / 3.0
\t\tvar dx := cos(ang) * 0.22
\t\tvar dz := sin(ang) * 0.22
\t\tvar bend_x := -sin(ang) * 0.08
\t\tvar bend_z := cos(ang) * 0.08
\t\tvar b0 := Vector3(-dx, 0.0, -dz)
\t\tvar b1 := Vector3(dx, 0.0, dz)
\t\tvar tip := Vector3(bend_x, 0.56, bend_z)
\t\tvar nrm := Vector3(0.0, 1.0, 0.0)
\t\tst.set_normal(nrm); st.set_uv(Vector2(0.0, 1.0)); st.set_color(Color(0.55, 0.72, 0.45)); st.add_vertex(b0)
\t\tst.set_normal(nrm); st.set_uv(Vector2(1.0, 1.0)); st.set_color(Color(0.55, 0.72, 0.45)); st.add_vertex(b1)
\t\tst.set_normal(nrm); st.set_uv(Vector2(0.5, 0.0)); st.set_color(Color(0.85, 1.0, 0.72)); st.add_vertex(tip)
\treturn st.commit()

static func scatter_grass_multimesh(
\tparent: Node3D,
\tnoise: FastNoiseLite,
\tcount: int = 420,
\tradius: float = 28.0,
\tamplitude: float = 5.5,
\twater_level: float = -0.35,
\tgrass_mat: Material = null,
\tseed_val: int = 777
) -> MultiMeshInstance3D:
\tvar mm := MultiMesh.new()
\tmm.transform_format = MultiMesh.TRANSFORM_3D
\tmm.use_colors = true
\tmm.mesh = build_grass_tuft_mesh()
\tmm.instance_count = count

\tvar rng := RandomNumberGenerator.new()
\trng.seed = seed_val
\tvar placed := 0
\tvar attempts := 0
\twhile placed < count and attempts < count * 8:
\t\tattempts += 1
\t\tvar x := rng.randf_range(-radius, radius)
\t\tvar z := rng.randf_range(-radius, radius)
\t\tvar y := height_at(noise, x, z, amplitude)
\t\tif y < water_level + 0.25:
\t\t\tcontinue
\t\tvar nrm := slope_normal_at(noise, x, z, amplitude)
\t\tif nrm.y < 0.72:
\t\t\tcontinue
\t\tvar basis := Basis(Vector3.UP, rng.randf_range(0.0, TAU))
\t\tvar sx := rng.randf_range(0.8, 1.45)
\t\tvar sy := rng.randf_range(0.75, 1.55)
\t\tbasis = basis.scaled(Vector3(sx, sy, sx))
\t\tmm.set_instance_transform(placed, Transform3D(basis, Vector3(x, y - 0.03, z)))
\t\tvar tint := Color.from_hsv(rng.randf_range(0.24, 0.34), rng.randf_range(0.45, 0.72), rng.randf_range(0.72, 1.0))
\t\tmm.set_instance_color(placed, tint)
\t\tplaced += 1

\tmm.visible_instance_count = placed
\tvar mmi := MultiMeshInstance3D.new()
\tmmi.name = "MeadowGrassMultiMesh"
\tmmi.multimesh = mm
\tif grass_mat != null:
\t\tmmi.material_override = grass_mat
\tparent.add_child(mmi)
\treturn mmi
`;

const RIG_ANIMATOR_BUILDER_GD = `class_name HGRigBuilder
extends RefCounted

## Builds an articulated humanoid rig with facial detail, limb pivots, HandSocket,
## and procedural AnimationPlayer clips (idle, walk, run, jump, action).

static func _make_box_part(name: String, size: Vector3, pos: Vector3, col: Color, rough: float = 0.6) -> MeshInstance3D:
\tvar mi := MeshInstance3D.new()
\tmi.name = name
\tvar bm := BoxMesh.new()
\tbm.size = size
\tmi.mesh = bm
\tmi.position = pos
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = col
\tmat.roughness = rough
\tmi.material_override = mat
\treturn mi

static func _make_capsule_part(name: String, radius: float, height: float, pos: Vector3, col: Color, rough: float = 0.55) -> MeshInstance3D:
\tvar mi := MeshInstance3D.new()
\tmi.name = name
\tvar cm := CapsuleMesh.new()
\tcm.radius = radius
\tcm.height = height
\tmi.mesh = cm
\tmi.position = pos
\tvar mat := StandardMaterial3D.new()
\tmat.albedo_color = col
\tmat.roughness = rough
\tmi.material_override = mat
\treturn mi

static func build_humanoid_rig(
\tparent: Node3D,
\tpalette: Dictionary = {}
) -> Dictionary:
\tvar skin: Color = palette.get("skin", Color(0.91, 0.73, 0.58))
\tvar shirt: Color = palette.get("shirt", Color(0.20, 0.44, 0.68))
\tvar pants: Color = palette.get("pants", Color(0.22, 0.25, 0.30))
\tvar boots: Color = palette.get("boots", Color(0.24, 0.16, 0.11))
\tvar hair: Color = palette.get("hair", Color(0.18, 0.12, 0.08))

\tvar rig := Node3D.new()
\trig.name = "VisualRig"
\tparent.add_child(rig)

\tvar hips := Node3D.new()
\thips.name = "Hips"
\thips.position = Vector3(0.0, 0.86, 0.0)
\trig.add_child(hips)

\tvar torso := _make_box_part("Torso", Vector3(0.46, 0.52, 0.26), Vector3(0.0, 0.28, 0.0), shirt, 0.68)
\thips.add_child(torso)
\tvar belt := _make_box_part("BeltTrim", Vector3(0.48, 0.08, 0.28), Vector3(0.0, -0.22, 0.0), boots, 0.50)
\ttorso.add_child(belt)

\tvar head := Node3D.new()
\thead.name = "Head"
\thead.position = Vector3(0.0, 0.64, 0.0)
\thips.add_child(head)
\thead.add_child(_make_capsule_part("Skull", 0.18, 0.40, Vector3(0.0, 0.12, 0.0), skin, 0.58))
\thead.add_child(_make_box_part("HairCrown", Vector3(0.36, 0.16, 0.36), Vector3(0.0, 0.25, -0.02), hair, 0.76))
\thead.add_child(_make_box_part("EyeLeft", Vector3(0.05, 0.04, 0.04), Vector3(-0.07, 0.14, -0.17), Color(0.97, 0.98, 1.0), 0.2))
\thead.add_child(_make_box_part("EyeRight", Vector3(0.05, 0.04, 0.04), Vector3(0.07, 0.14, -0.17), Color(0.97, 0.98, 1.0), 0.2))
\thead.add_child(_make_box_part("PupilLeft", Vector3(0.025, 0.025, 0.02), Vector3(-0.07, 0.14, -0.19), Color(0.08, 0.12, 0.18), 0.15))
\thead.add_child(_make_box_part("PupilRight", Vector3(0.025, 0.025, 0.02), Vector3(0.07, 0.14, -0.19), Color(0.08, 0.12, 0.18), 0.15))
\thead.add_child(_make_box_part("Nose", Vector3(0.04, 0.05, 0.06), Vector3(0.0, 0.10, -0.19), skin * 0.92, 0.6))

\tvar left_arm := Node3D.new()
\tleft_arm.name = "LeftArm"
\tleft_arm.position = Vector3(-0.30, 0.48, 0.0)
\thips.add_child(left_arm)
\tleft_arm.add_child(_make_capsule_part("LeftSleeve", 0.08, 0.34, Vector3(0.0, -0.16, 0.0), shirt, 0.66))
\tleft_arm.add_child(_make_capsule_part("LeftHand", 0.065, 0.20, Vector3(0.0, -0.38, 0.0), skin, 0.56))

\tvar right_arm := Node3D.new()
\tright_arm.name = "RightArm"
\tright_arm.position = Vector3(0.30, 0.48, 0.0)
\thips.add_child(right_arm)
\tright_arm.add_child(_make_capsule_part("RightSleeve", 0.08, 0.34, Vector3(0.0, -0.16, 0.0), shirt, 0.66))
\tright_arm.add_child(_make_capsule_part("RightHand", 0.065, 0.20, Vector3(0.0, -0.38, 0.0), skin, 0.56))

\tvar hand_socket := Node3D.new()
\thand_socket.name = "HandSocket"
\thand_socket.position = Vector3(0.0, -0.44, -0.08)
\tright_arm.add_child(hand_socket)

\tvar left_leg := Node3D.new()
\tleft_leg.name = "LeftLeg"
\tleft_leg.position = Vector3(-0.13, 0.0, 0.0)
\thips.add_child(left_leg)
\tleft_leg.add_child(_make_capsule_part("LeftTrouser", 0.095, 0.50, Vector3(0.0, -0.26, 0.0), pants, 0.72))
\tleft_leg.add_child(_make_box_part("LeftBoot", Vector3(0.16, 0.14, 0.26), Vector3(0.0, -0.78, -0.04), boots, 0.55))

\tvar right_leg := Node3D.new()
\tright_leg.name = "RightLeg"
\tright_leg.position = Vector3(0.13, 0.0, 0.0)
\thips.add_child(right_leg)
\tright_leg.add_child(_make_capsule_part("RightTrouser", 0.095, 0.50, Vector3(0.0, -0.26, 0.0), pants, 0.72))
\tright_leg.add_child(_make_box_part("RightBoot", Vector3(0.16, 0.14, 0.26), Vector3(0.0, -0.78, -0.04), boots, 0.55))

\tvar anim := AnimationPlayer.new()
\tanim.name = "AnimationPlayer"
\tparent.add_child(anim)
\tvar lib := AnimationLibrary.new()

\t# Idle breathing animation
\tvar idle_clip := Animation.new()
\tidle_clip.length = 2.0
\tidle_clip.loop_mode = Animation.LOOP_LINEAR
\tvar tid := idle_clip.add_track(Animation.TYPE_VALUE)
\tidle_clip.track_set_path(tid, NodePath("VisualRig/Hips:position:y"))
\tidle_clip.track_insert_key(tid, 0.0, 0.86)
\tidle_clip.track_insert_key(tid, 1.0, 0.89)
\tidle_clip.track_insert_key(tid, 2.0, 0.86)
\tlib.add_animation("idle", idle_clip)

\t# Walk / Run opposing stride animation
\tfor clip_name in ["walk", "run", "jump", "action"]:
\t\tvar clip := Animation.new()
\t\tclip.length = 0.6 if clip_name == "run" else 0.9
\t\tclip.loop_mode = Animation.LOOP_LINEAR if clip_name in ["walk", "run"] else Animation.LOOP_NONE
\t\tvar amp := 0.72 if clip_name == "run" else (0.42 if clip_name == "walk" else 0.5)
\t\tfor spec in [
\t\t\t["VisualRig/Hips/LeftLeg:rotation:x", amp],
\t\t\t["VisualRig/Hips/RightLeg:rotation:x", -amp],
\t\t\t["VisualRig/Hips/LeftArm:rotation:x", -amp * 0.75],
\t\t\t["VisualRig/Hips/RightArm:rotation:x", amp * 0.85],
\t\t]:
\t\t\tvar tr := clip.add_track(Animation.TYPE_VALUE)
\t\t\tclip.track_set_path(tr, NodePath(spec[0]))
\t\t\tvar half_t := clip.length * 0.5
\t\t\tclip.track_insert_key(tr, 0.0, float(spec[1]))
\t\t\tclip.track_insert_key(tr, half_t, -float(spec[1]))
\t\t\tclip.track_insert_key(tr, clip.length, float(spec[1]))
\t\tlib.add_animation(clip_name, clip)

\tanim.add_animation_library("", lib)
\tanim.play("idle")
\treturn {"rig": rig, "hips": hips, "hand_socket": hand_socket, "animation_player": anim}
`;

const PROP_KIT_GD = `class_name HGPropKit
extends RefCounted

## Composite bottom-centered procedural 3D props:
## boulders with vertex displacement, wooden beacons/lanterns, timber logs, and bridges.

static func create_boulder(seed_val: int = 12, radius: float = 1.1, stone_mat: Material = null) -> StaticBody3D:
\tvar sphere := SphereMesh.new()
\tsphere.radius = radius
\tsphere.height = radius * 1.6
\tsphere.radial_segments = 12
\tsphere.rings = 8
\tvar arrays := sphere.get_mesh_arrays()
\tvar verts: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
\tvar indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]

\tvar st := SurfaceTool.new()
\tst.begin(Mesh.PRIMITIVE_TRIANGLES)
\tvar fn := FastNoiseLite.new()
\tfn.seed = seed_val
\tfn.frequency = 1.1
\tvar out_v := PackedVector3Array()
\tout_v.resize(verts.size())
\tfor i in range(verts.size()):
\t\tvar v := verts[i]
\t\tvar d := 0.78 + 0.34 * (fn.get_noise_3dv(v) * 0.5 + 0.5)
\t\tout_v[i] = Vector3(v.x * d, maxf(-radius * 0.35, v.y * d + radius * 0.35), v.z * d)
\tfor j in range(0, indices.size(), 3):
\t\tvar p0 := out_v[indices[j]]
\t\tvar p1 := out_v[indices[j + 1]]
\t\tvar p2 := out_v[indices[j + 2]]
\t\tvar nrm := (p1 - p0).cross(p2 - p0).normalized()
\t\tfor p in [p0, p2, p1]:
\t\t\tst.set_normal(nrm)
\t\t\tst.set_uv(Vector2(p.x * 0.3 + 0.5, p.z * 0.3 + 0.5))
\t\t\tst.add_vertex(p)

\tvar mesh := st.commit()
\tvar sb := StaticBody3D.new()
\tsb.name = "Boulder_%d" % seed_val
\tvar mi := MeshInstance3D.new()
\tmi.mesh = mesh
\tif stone_mat != null:
\t\tmi.material_override = stone_mat
\tvar col := CollisionShape3D.new()
\tcol.shape = mesh.create_convex_shape()
\tsb.add_child(mi)
\tsb.add_child(col)
\treturn sb

static func create_wooden_axe() -> Node3D:
\tvar axe := Node3D.new()
\taxe.name = "WoodenAxe"
\tvar handle := MeshInstance3D.new()
\tvar h_mesh := CylinderMesh.new()
\th_mesh.top_radius = 0.025
\th_mesh.bottom_radius = 0.032
\th_mesh.height = 0.65
\thandle.mesh = h_mesh
\thandle.position = Vector3(0.0, 0.22, -0.05)
\thandle.rotation_degrees = Vector3(45, 0, 0)
\tvar h_mat := StandardMaterial3D.new()
\th_mat.albedo_color = Color(0.42, 0.26, 0.14)
\th_mat.roughness = 0.78
\thandle.material_override = h_mat
\taxe.add_child(handle)

\tvar head := MeshInstance3D.new()
\tvar b_mesh := BoxMesh.new()
\tb_mesh.size = Vector3(0.06, 0.16, 0.22)
\thead.mesh = b_mesh
\thead.position = Vector3(0.0, 0.42, -0.22)
\tvar b_mat := StandardMaterial3D.new()
\tb_mat.albedo_color = Color(0.68, 0.72, 0.78)
\tb_mat.metallic = 0.82
\tb_mat.roughness = 0.28
\thead.material_override = b_mat
\taxe.add_child(head)
\treturn axe
`;

export const PROCEDURAL_TOOLKIT_MODULES: ProceduralToolkitModule[] = [
  {
    id: 'procedural_pbr',
    path: 'scripts/core/procedural_pbr.gd',
    className: 'HGProceduralPBR',
    description:
      'Synchronous procedural albedo, Sobel normal-map, and roughness-map ImageTexture synthesizer (grass, bark, stone, wood).',
    code: PROCEDURAL_PBR_GD,
  },
  {
    id: 'biome_world_builder',
    path: 'scripts/core/biome_world_builder.gd',
    className: 'HGBiomeWorldBuilder',
    description:
      'FastNoiseLite + SurfaceTool heightfield terrain with riverbed & collision, multi-branch varied organic trees, and MultiMeshInstance3D grass scatterer.',
    code: BIOME_WORLD_BUILDER_GD,
  },
  {
    id: 'rig_animator_builder',
    path: 'scripts/core/rig_animator_builder.gd',
    className: 'HGRigBuilder',
    description:
      'Articulated humanoid VisualRig hierarchy (eyes/pupils/nose, belt trim, arms, legs, HandSocket) + procedural AnimationPlayer clips (idle/walk/run/jump/action).',
    code: RIG_ANIMATOR_BUILDER_GD,
  },
  {
    id: 'prop_kit',
    path: 'scripts/core/prop_kit.gd',
    className: 'HGPropKit',
    description:
      'Composite procedural 3D props: noise-displaced boulders with convex colliders and multi-part tools like WoodenAxe.',
    code: PROP_KIT_GD,
  },
];

export function selectProceduralModulesForPrompt(
  prompt: string,
  is3D: boolean,
  bible?: GameDesignBible | null
): ProceduralToolkitModule[] {
  if (!is3D) return [];
  const text = `${prompt} ${bible?.world?.setting || ''} ${bible?.visualStyle || ''} ${bible?.protagonist?.archetype || ''}`.toLowerCase();
  const selected = new Set<ProceduralModuleId>(['procedural_pbr', 'prop_kit']);

  if (
    /(forest|bosque|island|isla|terrain|terreno|river|r[ií]o|tree|árbol|arbol|grass|pasto|meadow|mountain|monta|nature|outdoor|survival|village|explorer)/.test(
      text
    )
  ) {
    selected.add('biome_world_builder');
  }
  if (bible?.protagonist?.isHumanoid !== false) {
    selected.add('rig_animator_builder');
  }
  return PROCEDURAL_TOOLKIT_MODULES.filter((m) => selected.has(m.id));
}
