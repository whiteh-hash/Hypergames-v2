export type JobStatus = 'queued' | 'running' | 'done' | 'error';

export type JobStep =
  | 'queued'
  | 'planning'
  | 'authoring'
  | 'auditing'
  | 'repairing'
  | 'verifying_godot'
  | 'packaging'
  | 'done'
  | 'interrupted'
  | 'error';

export interface AuditFinding {
  severity: 'error' | 'warning';
  file: string;
  rule: string;
  message: string;
}

export interface ParsedSceneNode {
  name: string;
  type: string;
  parent: string;
  script?: string;
}

export interface ParsedSceneSummary {
  path: string;
  nodeCount: number;
  externalResources: string[];
  nodes: ParsedSceneNode[];
}

export interface AuditQualityMetrics {
  dimension?: '2D' | '3D';
  hasArticulatedCharacter: boolean;
  hasParallaxWorld: boolean;
  hasAtmosphereOrShader: boolean;
  avgSvgPrimitives: number;
  hasProceduralPBR?: boolean;
  hasShaderLibrary?: boolean;
  hasOrganicBiome?: boolean;
  animationClipCount?: number;
  hasAudioSystem?: boolean;
  hasNpcBehavior?: boolean;
  hasSaveSystem?: boolean;
  inputActionCount?: number;
  declaredActionCount?: number;
}

export interface FrameCaptureAnalysis {
  angle: string;
  width: number;
  height: number;
  meanBrightness: number;
  contrastStdDev: number;
  magentaRatio: number;
  skyTopBrightness?: number;
  groundBottomBrightness?: number;
  uniqueQuantizedColors: number;
  status: 'passed' | 'warnings' | 'failed';
  notes: string[];
  thumbnailDataUrl?: string;
}

export interface VisualTelemetryMetrics {
  dimension: '2D' | '3D';
  meshNodeCount: number;
  multiMeshCount: number;
  multiMeshInstancesTotal: number;
  meshesWithMaterialCount: number;
  meshesMissingMaterial: string[];
  shaderMaterialCount: number;
  pbrTextureCount: number;
  cameraCount: number;
  lightCount: number;
  hasDirectionalShadow: boolean;
  hasWorldEnvironment: boolean;
  fogDensity: number;
  magentaWashDetected: boolean;
  animationPlayersCount: number;
  animationClipNames: string[];
  skeletonCount: number;
  rigJointCount: number;
  worldBoundsSize: [number, number, number];
  playerGroundGap: number | null;
  floatingEntityCount: number;
  floatingEntities: string[];
}

export interface VisualEvaluationReport {
  status: 'passed' | 'warnings' | 'failed' | 'skipped';
  captureMode:
    | 'godot_headless_telemetry_only'
    | 'webgl_and_godot_telemetry'
    | 'webgl_only'
    | 'static_only';
  score: number;
  checkedAt: number;
  summary: string;
  defects: string[];
  warnings: string[];
  telemetry?: VisualTelemetryMetrics;
  frameCaptures?: FrameCaptureAnalysis[];
}

export interface StaticAuditReport {
  status: 'passed' | 'passed_with_warnings' | 'failed';
  checkedAt: number;
  fileCount: number;
  sceneCount: number;
  scriptCount: number;
  shaderCount: number;
  svgCount: number;
  findings: AuditFinding[];
  scenes: ParsedSceneSummary[];
  qualityMetrics?: AuditQualityMetrics;
}

export interface GodotVerificationReport {
  status: 'ok' | 'ok_with_warnings' | 'failed' | 'skipped';
  stage: 'probe' | 'import' | 'smoke' | 'playtest' | 'complete';
  godotPath: string | null;
  godotVersion: string | null;
  detail: string;
  errors: string[];
  warnings: string[];
  playtestStatus: 'passed' | 'failed' | 'skipped';
  graphicalRenderSupported?: boolean;
  durationMs?: number;
  stages?: {
    importOk: boolean;
    smokeOk: boolean;
    playtestOk: boolean;
    framesExecuted: number;
    playtestChecks: string[];
  };
  executionLogs?: string[];
}

export interface ArtifactInfo {
  filename: string;
  sizeBytes: number;
  sha256: string;
  createdAt: number;
}

export interface GitHubPublishInfo {
  status: 'published' | 'error';
  owner: string;
  repo: string;
  url: string;
  commitSha: string;
  branch: string;
  publishedAt: number;
  workflowTriggered?: boolean;
  uploadedFiles?: number;
  includedProjects?: string[];
  skippedFiles?: string[];
  error?: string;
}

export interface ApkDoctorReport {
  ready: boolean;
  mode: string | null;
  conclusion: string;
  builtin_missing: string[];
  gradle_missing: string[];
  godot: { ok: boolean; detail: string; version?: string | null };
  templates: { ok: boolean; status?: string; detail: string };
  java: { ok: boolean; detail: string };
  apksigner: { ok: boolean; detail: string };
  aapt2: { ok: boolean; detail: string };
}

export interface ApkExportResult {
  status: 'ok' | 'failed' | 'skipped' | 'needs_setup';
  mode: string | null;
  path: string | null;
  size_mb?: number;
  arm64?: boolean;
  verified_by?: string;
  missing?: string[];
  errors: string[];
  detail: string;
  logs?: string[];
}

export interface AcceptanceCriterion {
  id: string;
  mechanic: string;
  verificationRule: string;
  targetFile: string;
  verifiedInPlaytest?: boolean;
}

export interface AssetTraceRecord {
  id: string;
  path: string;
  kind: 'scene' | 'script' | 'shader' | 'svg_art' | 'config' | 'test' | 'doc' | 'other';
  creationMethod:
    | 'llm_authored'
    | 'procedural_script'
    | 'procedural_toolkit'
    | 'svg_procedural'
    | 'shader_authored'
    | 'shader_library'
    | 'config';
  sizeBytes: number;
  estimatedComplexity: number;
  dependencies: string[];
  targetRenderer: string;
  validationStatus: 'valid' | 'warning' | 'error';
}

export interface RepairPassRecord {
  pass: number;
  stage: 'static' | 'godot';
  defectCount: number;
  defects: string[];
  resolved: boolean;
  timestamp: string;
}

export interface GameDesignBible {
  visualStyle: string;
  palette: string[];
  atmosphere: string;
  lightingAndShader: string;
  protagonist: {
    archetype: string;
    isHumanoid: boolean;
    silhouetteDescription: string;
    rigParts: string[];
    animationStates: string[];
  };
  world: {
    setting: string;
    parallaxLayers: string[];
    playableTerrain: string[];
    environmentalProps: string[];
    cameraBehavior: string;
  };
  cohesion: {
    obstaclesAndEnemies: string[];
    collectiblesAndObjectives: string[];
    thematicRationale: string;
  };
  gameplay: {
    coreLoop: string;
    winCondition: string;
    lossCondition: string;
    feelAndJuice: string;
  };
  acceptanceCriteria?: AcceptanceCriterion[];
}

export interface ProjectBrief {
  generator: string;
  providerId: string;
  model: string;
  title: string;
  summary: string;
  genre: string;
  features: string[];
  controls: Record<string, string>;
  files: string[];
  fileCount: number;
  repairAttempts: number;
  prompt: string;
  designBible?: GameDesignBible | null;
  acceptanceCriteria?: AcceptanceCriterion[];
  assetRegistry?: AssetTraceRecord[];
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  stage: JobStep;
  message: string;
}

export interface JobRecord {
  jobId: string;
  prompt: string;
  parentId: string | null;
  status: JobStatus;
  step: JobStep;
  progress: number;
  providerId: string;
  model: string;
  brief: ProjectBrief | null;
  staticAudit: StaticAuditReport | null;
  godotVerification: GodotVerificationReport | null;
  visualEvaluation?: VisualEvaluationReport | null;
  artifact: ArtifactInfo | null;
  apk?: ApkExportResult | null;
  github: GitHubPublishInfo | null;
  repairHistory?: RepairPassRecord[];
  logs: LogEntry[];
  error: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ExternalProviderConfig {
  mode: 'gemini_builtin' | 'openai_compatible';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  label?: string;
  verified?: boolean;
  lastCheckedAt?: number;
  lastError?: string;
}

export interface PublicProviderStatus {
  mode: 'gemini_builtin' | 'openai_compatible';
  geminiAvailable: boolean;
  geminiModel: string;
  activeProviderId: string;
  activeLabel: string;
  activeModel: string;
  externalConfigured: boolean;
  externalBaseUrl: string | null;
  externalModel: string | null;
  externalApiKeyMasked: string | null;
  externalVerified: boolean;
}

export interface GitHubAccountStatus {
  configured: boolean;
  username: string | null;
  avatarUrl: string | null;
  tokenMasked: string | null;
  verifiedAt: number | null;
}

export interface HostDiagnostics {
  checkedAt: number;
  nodeVersion: string;
  geminiEngineReady: boolean;
  geminiModel: string;
  activeEngineLabel: string;
  godotBinary: {
    available: boolean;
    path: string | null;
    version: string | null;
    detail: string;
  };
  toolchains: {
    git: string | null;
    python3: string | null;
    java: string | null;
    gradle: string | null;
  };
  pythonBackendPresent: boolean;
  apkDoctor?: ApkDoctorReport | null;
  storageDir: string;
  jobCount: number;
}
