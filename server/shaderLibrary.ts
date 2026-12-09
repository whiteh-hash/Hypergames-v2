import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GameDesignBible } from './types.ts';

function resolveGodotBinaryPath(): string | null {
  const dataDir = path.resolve(
    process.env.HIPERGAMES_DATA_DIR || path.join(process.cwd(), '.hypergames_data')
  );
  const candidates: string[] = [];
  if (process.env.HIPERGAMES_GODOT_BIN) candidates.push(process.env.HIPERGAMES_GODOT_BIN);
  candidates.push(path.join(dataDir, 'bin', 'godot'));
  for (const cmd of ['godot', 'godot4']) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf-8' }).trim();
      if (resolved) candidates.push(resolved);
    } catch {
      // not in PATH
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

export type ShaderCategory =
  | 'terrain'
  | 'water'
  | 'foliage'
  | 'stone'
  | 'wood'
  | 'character'
  | 'atmosphere'
  | 'vfx'
  | 'surface_2d';

export type ShaderStylePreset = 'natural_pbr' | 'stylized_indie' | 'twilight_mood' | 'neon_cyber';

export interface ShaderUniformSpec {
  name: string;
  type: 'float' | 'vec2' | 'vec3' | 'vec4' | 'color' | 'int' | 'sampler2D';
  defaultValue: string;
  range?: [number, number];
  description: string;
}

export interface ShaderEntry {
  id: string;
  name: string;
  category: ShaderCategory;
  shaderType: 'spatial' | 'canvas_item' | 'sky';
  version: string;
  tags: string[];
  compatibleRenderers: Array<'Forward+' | 'Mobile' | 'gl_compatibility'>;
  estimatedGpuCost: 'low' | 'medium' | 'high';
  description: string;
  uniforms: ShaderUniformSpec[];
  presets: Partial<Record<ShaderStylePreset, Record<string, string>>>;
  code: string;
}

export interface ShaderValidationResult {
  shaderId?: string;
  path: string;
  valid: boolean;
  godotLoaded: boolean;
  uniformsDetected: string[];
  errors: string[];
  warnings: string[];
  estimatedGpuCost: 'low' | 'medium' | 'high';
}

export const SHADER_LIBRARY: ShaderEntry[] = [
  {
    id: 'biome_terrain_pbr',
    name: 'Triplanar Slope & Height Biome Terrain',
    category: 'terrain',
    shaderType: 'spatial',
    version: '1.1.0',
    tags: ['terrain', '3d', 'grass', 'rock', 'soil', 'forest', 'mountain', 'pbr'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'medium',
    description:
      'Blends meadow grass, soil path, wet shoreline sand, and steep cliff rock by world height and slope normal with micro-variation and procedural roughness.',
    uniforms: [
      { name: 'grass_color', type: 'color', defaultValue: 'vec4(0.16, 0.42, 0.14, 1.0)', description: 'Primary lush meadow tint' },
      { name: 'grass_alt_color', type: 'color', defaultValue: 'vec4(0.24, 0.50, 0.17, 1.0)', description: 'Sunlit grass variation tint' },
      { name: 'rock_color', type: 'color', defaultValue: 'vec4(0.32, 0.34, 0.37, 1.0)', description: 'Exposed cliff & boulder tint' },
      { name: 'soil_color', type: 'color', defaultValue: 'vec4(0.30, 0.22, 0.14, 1.0)', description: 'Shoreline & damp earth tint' },
      { name: 'water_level', type: 'float', defaultValue: '0.2', range: [-20.0, 20.0], description: 'Height below which wet shoreline dirt blends in' },
      { name: 'cliff_slope_threshold', type: 'float', defaultValue: '0.68', range: [0.1, 0.98], description: 'Normal.y cutoff for rock cliffs' },
      { name: 'detail_scale', type: 'float', defaultValue: '0.35', range: [0.05, 4.0], description: 'Procedural micro-noise scale' },
    ],
    presets: {
      natural_pbr: {
        grass_color: 'vec4(0.16, 0.42, 0.14, 1.0)',
        grass_alt_color: 'vec4(0.25, 0.52, 0.18, 1.0)',
        rock_color: 'vec4(0.34, 0.35, 0.38, 1.0)',
      },
      stylized_indie: {
        grass_color: 'vec4(0.18, 0.56, 0.22, 1.0)',
        grass_alt_color: 'vec4(0.36, 0.68, 0.24, 1.0)',
        rock_color: 'vec4(0.38, 0.40, 0.48, 1.0)',
      },
      twilight_mood: {
        grass_color: 'vec4(0.11, 0.27, 0.16, 1.0)',
        grass_alt_color: 'vec4(0.16, 0.35, 0.21, 1.0)',
        rock_color: 'vec4(0.23, 0.25, 0.31, 1.0)',
      },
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
`,
  },
  {
    id: 'animated_river_water',
    name: 'Animated River & Lake Water',
    category: 'water',
    shaderType: 'spatial',
    version: '1.1.0',
    tags: ['water', 'river', 'lake', 'ocean', '3d', 'transparent', 'waves'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'medium',
    description:
      'Dual-wave flowing surface with Fresnel sky sheen, procedural normal ripples, and edge foam highlights compatible with Mobile & Compatibility renderers.',
    uniforms: [
      { name: 'shallow_color', type: 'color', defaultValue: 'vec4(0.11, 0.52, 0.64, 0.84)', description: 'Shallow clear teal color' },
      { name: 'deep_color', type: 'color', defaultValue: 'vec4(0.03, 0.21, 0.34, 0.94)', description: 'Deep water absorption color' },
      { name: 'foam_color', type: 'color', defaultValue: 'vec4(0.88, 0.96, 1.0, 0.95)', description: 'Crest & ripple highlight color' },
      { name: 'flow_speed', type: 'float', defaultValue: '0.65', range: [0.0, 4.0], description: 'Current scroll speed' },
      { name: 'wave_height', type: 'float', defaultValue: '0.045', range: [0.0, 0.35], description: 'Vertex swell amplitude' },
    ],
    presets: {
      natural_pbr: {
        shallow_color: 'vec4(0.10, 0.48, 0.58, 0.82)',
        deep_color: 'vec4(0.03, 0.19, 0.30, 0.94)',
      },
      stylized_indie: {
        shallow_color: 'vec4(0.14, 0.68, 0.84, 0.82)',
        deep_color: 'vec4(0.05, 0.32, 0.56, 0.92)',
      },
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
`,
  },
  {
    id: 'wind_foliage_canopy',
    name: 'Wind-Animated Foliage & Grass',
    category: 'foliage',
    shaderType: 'spatial',
    version: '1.1.0',
    tags: ['foliage', 'grass', 'leaves', 'trees', 'wind', 'forest', 'multimesh'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Lightweight wind-swaying vertex shader designed for MultiMesh grass blades and layered tree leaf crowns with backlit warmth and per-instance tint support.',
    uniforms: [
      { name: 'base_tint', type: 'color', defaultValue: 'vec4(0.18, 0.48, 0.16, 1.0)', description: 'Base foliage hue multiplied with vertex/instance color' },
      { name: 'tip_tint', type: 'color', defaultValue: 'vec4(0.36, 0.66, 0.22, 1.0)', description: 'Upper tip sunlit color' },
      { name: 'wind_speed', type: 'float', defaultValue: '1.8', range: [0.0, 6.0], description: 'Wind oscillation frequency' },
      { name: 'wind_strength', type: 'float', defaultValue: '0.16', range: [0.0, 1.0], description: 'Lateral sway displacement' },
    ],
    presets: {
      natural_pbr: {
        base_tint: 'vec4(0.15, 0.42, 0.14, 1.0)',
        tip_tint: 'vec4(0.32, 0.58, 0.20, 1.0)',
      },
      twilight_mood: {
        base_tint: 'vec4(0.10, 0.28, 0.18, 1.0)',
        tip_tint: 'vec4(0.20, 0.44, 0.26, 1.0)',
      },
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
`,
  },
  {
    id: 'weathered_bark_wood',
    name: 'Procedural Furrowed Bark & Timber',
    category: 'wood',
    shaderType: 'spatial',
    version: '1.0.0',
    tags: ['wood', 'bark', 'trunk', 'tree', 'crate', 'bridge', 'forest'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Procedural vertical bark ridges and weathered wood grain for tree trunks, bridges, and timber props.',
    uniforms: [
      { name: 'bark_dark', type: 'color', defaultValue: 'vec4(0.18, 0.12, 0.08, 1.0)', description: 'Deep bark crevice color' },
      { name: 'bark_light', type: 'color', defaultValue: 'vec4(0.35, 0.24, 0.16, 1.0)', description: 'Sunlit bark ridge color' },
      { name: 'ridge_freq', type: 'float', defaultValue: '14.0', range: [2.0, 40.0], description: 'Bark ridge density' },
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
`,
  },
  {
    id: 'mossy_ruin_stone',
    name: 'Moss-Blended Weathered Stone',
    category: 'stone',
    shaderType: 'spatial',
    version: '1.0.0',
    tags: ['stone', 'rock', 'ruins', 'cliff', 'moss', 'pillar', 'citadel'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Applies procedural stone grain with upward-facing moss accumulation for boulders, ancient ruins, and cliffs.',
    uniforms: [
      { name: 'stone_color', type: 'color', defaultValue: 'vec4(0.36, 0.37, 0.40, 1.0)', description: 'Base weathered granite hue' },
      { name: 'moss_color', type: 'color', defaultValue: 'vec4(0.18, 0.38, 0.14, 1.0)', description: 'Top-surface moss hue' },
      { name: 'moss_amount', type: 'float', defaultValue: '0.45', range: [0.0, 1.0], description: 'Moss coverage intensity' },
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
`,
  },
  {
    id: 'character_rim_cloth',
    name: 'Articulated Character Rim-Lit Fabric & Armor',
    category: 'character',
    shaderType: 'spatial',
    version: '1.0.0',
    tags: ['character', 'rig', 'player', 'npc', 'fabric', 'rim'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Gives hero and creature silhouettes clean readability against dense terrain with subtle Fresnel rim lighting and micro-weave roughness.',
    uniforms: [
      { name: 'albedo_color', type: 'color', defaultValue: 'vec4(0.24, 0.44, 0.68, 1.0)', description: 'Garment / material base color' },
      { name: 'rim_color', type: 'color', defaultValue: 'vec4(0.85, 0.94, 1.0, 1.0)', description: 'Subtle sky rim highlight' },
      { name: 'rim_strength', type: 'float', defaultValue: '0.28', range: [0.0, 1.5], description: 'Rim intensity' },
      { name: 'roughness_val', type: 'float', defaultValue: '0.62', range: [0.05, 1.0], description: 'Surface roughness' },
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
`,
  },
  {
    id: 'portal_energy_fx',
    name: 'Beacon & Energy Vortex FX',
    category: 'vfx',
    shaderType: 'spatial',
    version: '1.0.0',
    tags: ['portal', 'vfx', 'energy', 'goal', 'crystal', 'magic', 'sci-fi'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Swirling translucent energy shader for sanctuary portals, beacons, shields, and power cores.',
    uniforms: [
      { name: 'core_color', type: 'color', defaultValue: 'vec4(0.14, 0.68, 0.96, 1.0)', description: 'Primary energy hue' },
      { name: 'rim_color', type: 'color', defaultValue: 'vec4(0.96, 0.82, 0.28, 1.0)', description: 'Outer edge glow hue' },
      { name: 'speed', type: 'float', defaultValue: '1.6', range: [0.1, 6.0], description: 'Vortex swirl speed' },
    ],
    presets: {
      neon_cyber: {
        core_color: 'vec4(0.08, 0.90, 0.95, 1.0)',
        rim_color: 'vec4(0.95, 0.30, 0.85, 1.0)',
      },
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
`,
  },
  {
    id: 'canvas_2d_atmosphere',
    name: '2D Atmospheric Rim & Wind Trail',
    category: 'surface_2d',
    shaderType: 'canvas_item',
    version: '1.0.0',
    tags: ['2d', 'canvas', 'trail', 'glow', 'sprite', 'parallax'],
    compatibleRenderers: ['Forward+', 'Mobile', 'gl_compatibility'],
    estimatedGpuCost: 'low',
    description:
      'Smooth 2D canvas_item shader adding subtle pulse shimmer and edge tint for articulated sprites, pickups, and energy shields.',
    uniforms: [
      { name: 'glow_tint', type: 'color', defaultValue: 'vec4(0.35, 0.82, 1.0, 1.0)', description: 'Highlight shimmer color' },
      { name: 'pulse_speed', type: 'float', defaultValue: '2.4', range: [0.0, 10.0], description: 'Shimmer pulse speed' },
      { name: 'glow_strength', type: 'float', defaultValue: '0.28', range: [0.0, 1.5], description: 'Highlight intensity' },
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
`,
  },
];

export function listShaderLibrary(filters?: {
  category?: ShaderCategory;
  shaderType?: 'spatial' | 'canvas_item' | 'sky';
  tag?: string;
}): ShaderEntry[] {
  return SHADER_LIBRARY.filter((entry) => {
    if (filters?.category && entry.category !== filters.category) return false;
    if (filters?.shaderType && entry.shaderType !== filters.shaderType) return false;
    if (filters?.tag && !entry.tags.includes(filters.tag.toLowerCase())) return false;
    return true;
  });
}

export function getShaderById(id: string): ShaderEntry | undefined {
  return SHADER_LIBRARY.find((s) => s.id === id);
}

export function customizeShader(
  shaderId: string,
  options?: {
    preset?: ShaderStylePreset;
    uniformOverrides?: Record<string, string>;
  }
): { entry: ShaderEntry; code: string; appliedOverrides: Record<string, string> } | null {
  const entry = getShaderById(shaderId);
  if (!entry) return null;

  const merged: Record<string, string> = {
    ...(options?.preset && entry.presets[options.preset] ? entry.presets[options.preset] : {}),
    ...(options?.uniformOverrides || {}),
  };

  let code = entry.code;
  const appliedOverrides: Record<string, string> = {};

  for (const [uName, rawVal] of Object.entries(merged)) {
    const cleanVal = String(rawVal).trim();
    if (!cleanVal || cleanVal.includes(';') || cleanVal.includes('\n')) continue;
    const re = new RegExp(
      `(^uniform\\s+[a-zA-Z0-9_]+\\s+${uName}(?:\\s*:\\s*[^=;]+)?\\s*=\\s*)([^;]+)(;)`,
      'm'
    );
    if (re.test(code)) {
      code = code.replace(re, `$1${cleanVal}$3`);
      appliedOverrides[uName] = cleanVal;
    }
  }

  return { entry, code, appliedOverrides };
}

export function selectShadersForPrompt(
  prompt: string,
  is3D: boolean,
  bible?: GameDesignBible | null
): ShaderEntry[] {
  if (!is3D) {
    return listShaderLibrary({ shaderType: 'canvas_item' });
  }
  const haystack = `${prompt} ${bible?.visualStyle || ''} ${bible?.world?.setting || ''} ${bible?.lightingAndShader || ''}`.toLowerCase();
  const picked: ShaderEntry[] = [];
  const push = (id: string) => {
    const found = getShaderById(id);
    if (found && !picked.some((p) => p.id === found.id)) picked.push(found);
  };

  if (/(forest|bosque|island|isla|mountain|monta|valley|valle|meadow|pradera|jungle|selva|terrain|terreno|outdoor|natural|world|mundo)/.test(haystack)) {
    push('biome_terrain_pbr');
    push('wind_foliage_canopy');
    push('weathered_bark_wood');
  } else {
    push('mossy_ruin_stone');
  }
  if (/(river|r[ií]o|water|agua|lake|lago|ocean|mar|stream|arroyo|coast|costa)/.test(haystack)) {
    push('animated_river_water');
  }
  if (/(stone|ruin|ruina|rock|roca|citadel|temple|templo|cave|cueva|castle|castillo)/.test(haystack)) {
    push('mossy_ruin_stone');
  }
  push('character_rim_cloth');
  if (/(portal|crystal|cristal|magic|magia|beacon|faro|cyber|neon|energy|energia|sci-fi|espacial)/.test(haystack)) {
    push('portal_energy_fx');
  }
  return picked;
}

export function validateShaderSyntax(
  shaderPath: string,
  code: string
): { errors: string[]; warnings: string[]; uniforms: string[]; estimatedGpuCost: 'low' | 'medium' | 'high' } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const uniforms: string[] = [];

  const typeMatch = /^\s*shader_type\s+(spatial|canvas_item|particles|sky|fog)\s*;/m.exec(code);
  if (!typeMatch) {
    errors.push(`${shaderPath}: missing or invalid "shader_type <spatial|canvas_item|particles|sky|fog>;".`);
  }
  const shaderType = typeMatch?.[1] || '';

  if (/\bshader_type\s+[A-Z]/.test(code)) {
    errors.push(`${shaderPath}: shader_type must be lowercase in Godot 4.`);
  }
  if (/\bhint_albedo\b|\bhint_color\b/.test(code)) {
    errors.push(`${shaderPath}: use Godot 4 ": source_color" instead of Godot 3 hint_albedo/hint_color.`);
  }
  if (/\bHINT_RANGE\b/.test(code)) {
    errors.push(`${shaderPath}: use lowercase ": hint_range(min, max)" in Godot 4.`);
  }
  if (shaderType === 'canvas_item' && /\bALBEDO\b/.test(code)) {
    errors.push(`${shaderPath}: ALBEDO is only valid in spatial shaders; canvas_item uses COLOR.`);
  }
  if (shaderType === 'spatial' && /\bTEXTURE\b/.test(code)) {
    errors.push(`${shaderPath}: built-in TEXTURE is canvas_item-only; spatial shaders declare uniform sampler2D.`);
  }
  if (!/\bvoid\s+(fragment|vertex|light|sky|fog|start|process)\s*\(\s*\)/.test(code)) {
    errors.push(`${shaderPath}: shader must define at least one entry point (fragment() or vertex()).`);
  }

  let braceBalance = 0;
  for (const ch of code) {
    if (ch === '{') braceBalance++;
    else if (ch === '}') braceBalance--;
    if (braceBalance < 0) break;
  }
  if (braceBalance !== 0) {
    errors.push(`${shaderPath}: unbalanced curly braces { } in .gdshader.`);
  }

  const uniformRe = /^\s*uniform\s+[a-zA-Z0-9_]+\s+([a-zA-Z0-9_]+)/gm;
  let um: RegExpExecArray | null;
  while ((um = uniformRe.exec(code)) !== null) {
    uniforms.push(um[1]);
  }

  const loopMatches = (code.match(/\bfor\s*\(/g) || []).length;
  const texSampleMatches = (code.match(/\btexture\s*\(/g) || []).length;
  const estimatedGpuCost: 'low' | 'medium' | 'high' =
    loopMatches >= 2 || texSampleMatches >= 6
      ? 'high'
      : loopMatches === 1 || texSampleMatches >= 3
        ? 'medium'
        : 'low';

  if (estimatedGpuCost === 'high') {
    warnings.push(`${shaderPath}: high GPU cost estimate (${loopMatches} loop(s), ${texSampleMatches} texture fetch(es)) — consider simplifying for Mobile/Android.`);
  }

  return { errors, warnings, uniforms, estimatedGpuCost };
}

export function validateShadersInGodot(
  shaders: Array<{ path: string; code: string; shaderId?: string }>
): ShaderValidationResult[] {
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
      estimatedGpuCost: st.estimatedGpuCost,
    };
  });

  const godotBin = resolveGodotBinaryPath();
  if (!godotBin || shaders.length === 0) {
    return staticResults;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-shader-val-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="ShaderValidator"\n',
      'utf-8'
    );
    const resPaths: string[] = [];
    for (let i = 0; i < shaders.length; i++) {
      const safeName = `shader_${i}.gdshader`;
      fs.writeFileSync(path.join(tmpDir, safeName), shaders[i].code, 'utf-8');
      resPaths.push(`res://${safeName}`);
    }
    fs.writeFileSync(
      path.join(tmpDir, 'validate_shaders.gd'),
      `extends SceneTree
func _initialize() -> void:
\tvar paths := ${JSON.stringify(resPaths)}
\tvar out := []
\tfor p in paths:
\t\tvar sh = load(p)
\t\tif sh == null or not (sh is Shader):
\t\t\tout.append({"path": p, "ok": false, "uniforms": []})
\t\t\tcontinue
\t\tvar u_names: Array[String] = []
\t\tfor u in sh.get_shader_uniform_list():
\t\t\tif u is Dictionary and u.has("name"):
\t\t\t\tu_names.append(String(u["name"]))
\t\tvar mat := ShaderMaterial.new()
\t\tmat.shader = sh
\t\tout.append({"path": p, "ok": sh.code.length() > 0, "uniforms": u_names})
\tprint("HG_SHADER_BEGIN")
\tprint(JSON.stringify(out))
\tprint("HG_SHADER_END")
\tquit(0)
`,
      'utf-8'
    );

    const run = spawnSync(
      godotBin,
      ['--headless', '--path', tmpDir, '--script', 'res://validate_shaders.gd'],
      { encoding: 'utf-8', timeout: 20_000 }
    );
    const combined = `${run.stdout || ''}\n${run.stderr || ''}`;
    const match = /HG_SHADER_BEGIN\s*(\[[\s\S]*?\])\s*HG_SHADER_END/.exec(combined);
    if (match) {
      const parsed = JSON.parse(match[1]) as Array<{
        path: string;
        ok: boolean;
        uniforms: string[];
      }>;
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
      r.warnings.push(`Godot shader probe exception: ${(err as Error).message}`);
    }
    return staticResults;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
