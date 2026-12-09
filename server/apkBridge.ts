import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { probeGodotBinary } from './godotValidator.ts';
import { DATA_DIR } from './store.ts';
import type { ApkDoctorReport, ApkExportResult } from './types.ts';

function buildBridgeEnv(): NodeJS.ProcessEnv {
  const backendDir = path.resolve(process.cwd(), 'backend');
  const existingPyPath = process.env.PYTHONPATH;
  const pythonPath = existingPyPath ? `${backendDir}${path.delimiter}${existingPyPath}` : backendDir;
  const godotProbe = probeGodotBinary();

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PYTHONPATH: pythonPath,
    HIPERGAMES_DATA_DIR: DATA_DIR,
  };
  if (godotProbe.available && godotProbe.path) {
    env.HIPERGAMES_GODOT_BIN = godotProbe.path;
  }
  return env;
}

function getApkCliScriptPath(): string {
  return path.resolve(process.cwd(), 'backend', 'hipergames', 'apk_cli.py');
}

function parseJsonLine<T>(stdout: string): T | null {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('{') && lines[i].endsWith('}')) {
      try {
        return JSON.parse(lines[i]) as T;
      } catch {
        // continue scanning
      }
    }
  }
  return null;
}

export function probeApkToolchain(): ApkDoctorReport | null {
  if (!fs.existsSync(getApkCliScriptPath())) {
    return null;
  }
  const backendDir = path.resolve(process.cwd(), 'backend');
  try {
    const res = spawnSync('python3', ['-m', 'hipergames.apk_cli', 'doctor'], {
      cwd: backendDir,
      env: buildBridgeEnv(),
      encoding: 'utf-8',
      timeout: 20_000,
    });
    if (res.error || res.status !== 0) {
      return null;
    }
    const parsed = parseJsonLine<ApkDoctorReport>(res.stdout || '');
    return parsed;
  } catch {
    return null;
  }
}

export function runApkExport(
  projectDir: string,
  jobId: string,
  mode: 'auto' | 'builtin' | 'gradle' = 'auto'
): ApkExportResult {
  if (!fs.existsSync(getApkCliScriptPath())) {
    return {
      status: 'needs_setup',
      mode: null,
      path: null,
      errors: ['Python APK exporter bridge (backend/hipergames/apk_cli.py) is missing.'],
      detail: 'Missing backend/hipergames/apk_cli.py in workspace.',
    };
  }

  const safeMode: 'auto' | 'builtin' | 'gradle' =
    mode === 'builtin' || mode === 'gradle' ? mode : 'auto';
  const backendDir = path.resolve(process.cwd(), 'backend');

  const res = spawnSync(
    'python3',
    [
      '-m',
      'hipergames.apk_cli',
      'export',
      '--project-dir',
      projectDir,
      '--job-id',
      jobId,
      '--mode',
      safeMode,
      '--no-download',
    ],
    {
      cwd: backendDir,
      env: buildBridgeEnv(),
      encoding: 'utf-8',
      timeout: 300_000,
    }
  );

  if (res.error) {
    return {
      status: 'failed',
      mode: safeMode === 'auto' ? null : safeMode,
      path: null,
      errors: [res.error.message],
      detail: `Failed to execute python3 apk_cli: ${res.error.message}`,
    };
  }

  const parsed = parseJsonLine<ApkExportResult>(res.stdout || '');
  if (!parsed) {
    const tail = `${res.stdout || ''}\n${res.stderr || ''}`.trim().slice(-600);
    return {
      status: 'failed',
      mode: safeMode === 'auto' ? null : safeMode,
      path: null,
      errors: [tail || `apk_cli exited with code ${res.status ?? -1} without JSON output.`],
      detail: `APK bridge returned invalid output (exit=${res.status ?? -1}).`,
    };
  }

  return parsed;
}
