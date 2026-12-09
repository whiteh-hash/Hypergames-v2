import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  auditGodotProject,
  probeGodotBinary,
  probeGodotClassDB,
  runGodotVerification,
} from '../godotValidator.ts';

function readProjectMap(projectDir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.godot' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(projectDir, full).replace(/\\/g, '/');
        if (rel === 'hypergames_manifest.json' || rel.endsWith('.import') || rel.endsWith('.uid')) {
          continue;
        }
        out[rel] = fs.readFileSync(full, 'utf-8');
      }
    }
  };
  walk(projectDir);
  return out;
}

test('probeGodotBinary and probeGodotClassDB detect Godot 4.4+ in environment', () => {
  const probe = probeGodotBinary();
  assert.equal(probe.available, true, `Expected Godot binary, got: ${probe.detail}`);
  assert.ok(probe.version?.startsWith('4.4'), `Expected Godot 4.4.x, got ${probe.version}`);

  const classDb = probeGodotClassDB();
  assert.equal(classDb.available, true);
  assert.ok(classDb.classes.length > 500, 'Expected full ClassDB class list');
  assert.ok(classDb.classes.includes('CharacterBody3D'));
  assert.ok(classDb.classes.includes('StandardMaterial3D'));
});

test('auditGodotProject catches truncated .tscn tags and Godot 3 SpatialMaterial/transparent regressions', () => {
  const truncatedFiles = readProjectMap(
    path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxewlxrb_7ea8ab')
  );
  const brokenAudit = auditGodotProject(truncatedFiles);
  assert.equal(brokenAudit.status, 'failed');
  assert.ok(
    brokenAudit.findings.some((f) => f.rule === 'tscn-unclosed-tag'),
    'Expected tscn-unclosed-tag finding for truncated BottomWall node'
  );

  const citadelFiles = readProjectMap(
    path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxg7j8qq_d2b361')
  );
  const citadelAudit = auditGodotProject(citadelFiles);
  assert.equal(citadelAudit.status, 'failed');
  assert.ok(
    citadelAudit.findings.some((f) => f.rule === 'material-godot4-transparency'),
    'Expected material-godot4-transparency finding for transparent = true in player.tscn/relic.tscn'
  );
});

test('runGodotVerification rejects playtest.gd printing FAIL even when exiting 0', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-val-fail-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'scenes'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="Fail Exit0 Test"\nrun/main_scene="res://scenes/main.tscn"\n',
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'scenes', 'main.tscn'),
      '[gd_scene format=3]\n[node name="Main" type="Node2D"]\n',
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'tests', 'playtest.gd'),
      'extends SceneTree\nfunc _initialize() -> void:\n\tprint("FAIL: simulated broken invariant")\n\tquit(0)\n',
      'utf-8'
    );

    const report = runGodotVerification(tmpDir, () => {});
    assert.equal(report.status, 'failed');
    assert.equal(report.stage, 'playtest');
    assert.equal(report.playtestStatus, 'failed');
    assert.ok(
      report.errors.some((e) => e.includes('FAIL: simulated broken invariant')),
      `Expected FAIL line in errors, got: ${JSON.stringify(report.errors)}`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('runGodotVerification classifies all 5 stored projects honestly on Godot 4.4.1', () => {
  const projectsRoot = path.resolve(process.cwd(), '.hypergames_data/projects');

  const r1 = runGodotVerification(path.join(projectsRoot, 'hg_mxewlxrb_7ea8ab'), () => {});
  assert.equal(r1.status, 'failed', 'Obstacle Dash 2D has parse error in main.tscn:59');

  const r2 = runGodotVerification(path.join(projectsRoot, 'hg_mxexuzv5_bfc42c'), () => {});
  assert.ok(r2.status === 'ok' || r2.status === 'ok_with_warnings');
  assert.equal(r2.playtestStatus, 'passed');

  const r3 = runGodotVerification(path.join(projectsRoot, 'hg_mxg6f9rr_bf21bf'), () => {});
  assert.equal(r3.status, 'ok');
  assert.equal(r3.playtestStatus, 'passed');

  const r4 = runGodotVerification(path.join(projectsRoot, 'hg_mxg6tdmm_78369e'), () => {});
  assert.equal(r4.status, 'failed', 'Synthwave Speeder fails --import due to missing preset.0.options');
  assert.equal(r4.stage, 'import');
  assert.equal(r4.playtestStatus, 'skipped');

  const r5 = runGodotVerification(path.join(projectsRoot, 'hg_mxg7j8qq_d2b361'), () => {});
  assert.equal(r5.status, 'ok_with_warnings');
  assert.equal(r5.playtestStatus, 'passed');
});

test('runGodotVerification rejects [TEST FAIL] output even with exit 0 and multiple PASS lines', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-val-tagfail-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'scenes'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'project.godot'),
      'config_version=5\n[application]\nconfig/name="Tag Fail Test"\nrun/main_scene="res://scenes/main.tscn"\n',
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'scenes', 'main.tscn'),
      '[gd_scene format=3]\n[node name="Main" type="Node2D"]\n',
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'tests', 'playtest.gd'),
      'extends SceneTree\nfunc _initialize() -> void:\n\tprint("[TEST PASS] scene loaded")\n\tprint("[TEST FAIL] enemy damage check")\n\tquit(0)\n',
      'utf-8'
    );

    const report = runGodotVerification(tmpDir, () => {});
    assert.equal(report.status, 'failed');
    assert.equal(report.stage, 'playtest');
    assert.equal(report.playtestStatus, 'failed');
    assert.ok(report.errors.some((e) => e.includes('[TEST FAIL] enemy damage check')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
