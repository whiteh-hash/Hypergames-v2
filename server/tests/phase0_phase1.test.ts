import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { probeApkToolchain, runApkExport } from '../apkBridge.ts';
import { collectHostDiagnostics } from '../diagnostics.ts';
import {
  auditAcceptanceCoverage,
  auditGodotProject,
  buildAssetRegistry,
} from '../godotValidator.ts';
import type { AcceptanceCriterion } from '../types.ts';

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

test('Phase 0 bridge: probeApkToolchain, collectHostDiagnostics, and runApkExport report honest toolchain state', () => {
  const doctor = probeApkToolchain();
  assert.ok(doctor, 'Expected ApkDoctorReport from python3 apk_cli bridge');
  assert.equal(doctor.godot.ok, true, 'Expected bridge to detect .hypergames_data/bin/godot');
  assert.equal(doctor.ready, false, 'Expected ready=false when Android SDK/JDK/templates are absent');
  assert.ok(doctor.builtin_missing.includes('jdk17'));

  const diag = collectHostDiagnostics();
  assert.ok(diag.apkDoctor, 'Expected collectHostDiagnostics() to include apkDoctor');
  assert.equal(diag.apkDoctor?.godot.ok, true);

  const projDir = path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxg6f9rr_bf21bf');
  const exportRes = runApkExport(projDir, 'hg_mxg6f9rr_bf21bf', 'auto');
  assert.equal(exportRes.status, 'needs_setup');
  assert.ok(exportRes.missing && exportRes.missing.length > 0);
});

test('Phase 1 traceability: buildAssetRegistry indexes scenes, scripts, shaders, and SVGs accurately', () => {
  const citadelFiles = readProjectMap(
    path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxg7j8qq_d2b361')
  );
  const citadelAudit = auditGodotProject(citadelFiles);
  const registry3D = buildAssetRegistry(citadelFiles, citadelAudit, 'Godot 4.4+ Forward+ / Mobile 3D');

  assert.equal(registry3D.length, Object.keys(citadelFiles).length);
  const shaderEntry = registry3D.find((r) => r.kind === 'shader');
  assert.ok(shaderEntry, 'Expected shader asset record in Alpine Citadel 3D');
  assert.equal(shaderEntry.creationMethod, 'shader_authored');
  assert.ok(shaderEntry.estimatedComplexity > 0);

  const mainSceneEntry = registry3D.find((r) => r.path === 'scenes/main.tscn');
  assert.ok(mainSceneEntry, 'Expected scenes/main.tscn entry');
  assert.equal(mainSceneEntry.kind, 'scene');
  assert.ok(mainSceneEntry.dependencies.length > 0, 'Expected res:// dependencies tracked on main.tscn');

  const jungleFiles = readProjectMap(
    path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxexuzv5_bfc42c')
  );
  const jungleAudit = auditGodotProject(jungleFiles);
  const registry2D = buildAssetRegistry(jungleFiles, jungleAudit, 'Godot 4.4+ Canvas2D / Mobile');
  const svgEntry = registry2D.find((r) => r.kind === 'svg_art');
  assert.ok(svgEntry, 'Expected svg_art record in Jungle Ruins Explorer');
  assert.equal(svgEntry.creationMethod, 'svg_procedural');
  assert.ok(svgEntry.estimatedComplexity > 0);
});

test('Phase 1 specification contract: auditAcceptanceCoverage enforces target files and playtest linkage', () => {
  const jungleFiles = readProjectMap(
    path.resolve(process.cwd(), '.hypergames_data/projects/hg_mxexuzv5_bfc42c')
  );

  const missingCriteria: AcceptanceCriterion[] = [
    {
      id: 'AC-MISSING',
      mechanic: 'Boss laser phase',
      verificationRule: 'Boss spawns laser hazard and deals damage',
      targetFile: 'scripts/nonexistent_boss.gd',
    },
  ];
  const badFindings = auditAcceptanceCoverage(jungleFiles, missingCriteria);
  assert.ok(
    badFindings.some((f) => f.severity === 'error' && f.rule === 'acceptance-target-missing'),
    'Expected error finding when acceptance criterion targetFile is missing'
  );

  const fullAuditWithMissing = auditGodotProject(jungleFiles, missingCriteria);
  assert.equal(fullAuditWithMissing.status, 'failed');

  const validCriteria: AcceptanceCriterion[] = [
    {
      id: 'AC-1',
      mechanic: 'Player movement and relic collection',
      verificationRule: 'Player moves and collects crystal relics updating score',
      targetFile: 'scenes/main.tscn',
    },
  ];
  const goodFindings = auditAcceptanceCoverage(jungleFiles, validCriteria);
  assert.equal(
    goodFindings.filter((f) => f.severity === 'error').length,
    0,
    'Expected zero error findings when targetFile exists'
  );
});
