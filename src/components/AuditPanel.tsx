import { AlertTriangle, Camera, CheckCircle2, Download, Eye, Info, Smartphone, XCircle } from 'lucide-react';
import type {
  AcceptanceCriterion,
  ApkExportResult,
  AssetTraceRecord,
  GodotVerificationReport,
  RepairPassRecord,
  StaticAuditReport,
  VisualEvaluationReport,
} from '../types';

interface AuditPanelProps {
  jobId?: string;
  staticAudit: StaticAuditReport | null;
  godotVerification: GodotVerificationReport | null;
  visualEvaluation?: VisualEvaluationReport | null;
  repairAttempts: number;
  acceptanceCriteria?: AcceptanceCriterion[];
  assetRegistry?: AssetTraceRecord[];
  repairHistory?: RepairPassRecord[];
  apkResult?: ApkExportResult | null;
  onVerifyGodot?: () => void;
  verifyingGodot?: boolean;
  onEvaluateVisuals?: () => void;
  evaluatingVisuals?: boolean;
  onExportApk?: () => void;
  exportingApk?: boolean;
}

export function AuditPanel({
  jobId,
  staticAudit,
  godotVerification,
  visualEvaluation,
  repairAttempts,
  acceptanceCriteria,
  assetRegistry,
  repairHistory,
  apkResult,
  onVerifyGodot,
  verifyingGodot = false,
  onEvaluateVisuals,
  evaluatingVisuals = false,
  onExportApk,
  exportingApk = false,
}: AuditPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Auditoría estática Godot 4
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Validación de referencias res://, sintaxis GDScript 2.0, shaders y playtest.gd
            </p>
          </div>
          {staticAudit ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                staticAudit.status === 'passed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : staticAudit.status === 'passed_with_warnings'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {staticAudit.status === 'failed' ? (
                <XCircle className="w-4 h-4" />
              ) : staticAudit.status === 'passed_with_warnings' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {staticAudit.status === 'passed'
                ? 'Aprobada'
                : staticAudit.status === 'passed_with_warnings'
                  ? 'Con avisos'
                  : 'Con errores'}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Pendiente</span>
          )}
        </div>

        {staticAudit && (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Archivos</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.fileCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Escenas</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.sceneCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Scripts</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.scriptCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Shaders</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {staticAudit.shaderCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Auto-reparos</div>
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {repairAttempts}
                </div>
              </div>
            </div>

            {staticAudit.qualityMetrics && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {staticAudit.qualityMetrics.dimension === '3D' ? 'Personaje 3D' : 'Personaje'}
                    </div>
                    <div
                      className={`font-medium mt-0.5 ${
                        staticAudit.qualityMetrics.hasArticulatedCharacter
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {staticAudit.qualityMetrics.hasArticulatedCharacter
                        ? staticAudit.qualityMetrics.dimension === '3D'
                          ? 'Rig 3D articulado'
                          : 'Rig articulado'
                        : 'Básico'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Escenario</div>
                    <div
                      className={`font-medium mt-0.5 ${
                        staticAudit.qualityMetrics.hasParallaxWorld
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {staticAudit.qualityMetrics.hasParallaxWorld
                        ? staticAudit.qualityMetrics.dimension === '3D'
                          ? 'Mundo 3D + Sky'
                          : 'Parallax multicapa'
                        : 'Plano'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Atmósfera</div>
                    <div
                      className={`font-medium mt-0.5 ${
                        staticAudit.qualityMetrics.hasAtmosphereOrShader
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {staticAudit.qualityMetrics.hasAtmosphereOrShader
                        ? staticAudit.qualityMetrics.dimension === '3D'
                          ? 'Luces / Shader 3D'
                          : 'Shader / Partículas'
                        : 'Sin FX'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {staticAudit.qualityMetrics.dimension === '3D' ? 'Motor' : 'Detalle SVG'}
                    </div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                      {staticAudit.qualityMetrics.dimension === '3D'
                        ? 'Godot 3D / PBR'
                        : `${staticAudit.qualityMetrics.avgSvgPrimitives} trazos/arch.`}
                    </div>
                  </div>
                </div>
                {staticAudit.qualityMetrics.dimension === '3D' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">PBR / Texturas</div>
                      <div
                        className={`font-medium mt-0.5 ${
                          staticAudit.qualityMetrics.hasProceduralPBR
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {staticAudit.qualityMetrics.hasProceduralPBR
                          ? 'Procedural PBR (Normal/Rough)'
                          : 'Materiales base'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Bioma orgánico</div>
                      <div
                        className={`font-medium mt-0.5 ${
                          staticAudit.qualityMetrics.hasOrganicBiome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {staticAudit.qualityMetrics.hasOrganicBiome
                          ? 'Terreno + MultiMesh/Árboles'
                          : 'Escenario estándar'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Shaders / Clips Anim.</div>
                      <div className="font-mono font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                        {staticAudit.qualityMetrics.hasShaderLibrary ? 'Catálogo ' : ''}
                        {staticAudit.qualityMetrics.animationClipCount ?? 0} clip(s)
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {staticAudit.findings.length > 0 ? (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 max-h-52 overflow-y-auto">
                {staticAudit.findings.map((f, i) => (
                  <div
                    key={`${f.file}-${f.rule}-${i}`}
                    className="text-xs flex items-start gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0"
                  >
                    {f.severity === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono text-slate-800 dark:text-slate-200">{f.file}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{f.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                Sin defectos estructurales en escenas, scripts ni recursos.
              </div>
            )}
          </>
        )}
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Verificación en motor Godot headless
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Importación real (--import), smoke test y playtest.gd determinista
            </p>
          </div>
          {godotVerification ? (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                godotVerification.status === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : godotVerification.status === 'ok_with_warnings'
                    ? 'text-amber-600 dark:text-amber-400'
                    : godotVerification.status === 'failed'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {godotVerification.status === 'skipped' ? (
                <Info className="w-4 h-4" />
              ) : godotVerification.status === 'failed' ? (
                <XCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {godotVerification.status === 'ok'
                ? 'Verificado'
                : godotVerification.status === 'ok_with_warnings'
                  ? 'Verificado (avisos)'
                  : godotVerification.status === 'failed'
                    ? 'Falló'
                    : 'Omitida (sin binario)'}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Pendiente</span>
          )}
        </div>

        {godotVerification && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {godotVerification.detail}
            </p>
            {godotVerification.stages && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Import (--import)</div>
                  <div className={`font-semibold ${godotVerification.stages.importOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    {godotVerification.stages.importOk ? 'OK' : 'Falló'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Smoke ({godotVerification.stages.framesExecuted}f)</div>
                  <div className={`font-semibold ${godotVerification.stages.smokeOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    {godotVerification.stages.smokeOk ? 'Estable' : 'Falló'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Playtest.gd</div>
                  <div className={`font-semibold ${godotVerification.stages.playtestOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}>
                    {godotVerification.stages.playtestOk ? 'Aprobado' : 'Falló/Omitido'}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                  <div className="text-slate-500">Duración</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {godotVerification.durationMs ? `${(godotVerification.durationMs / 1000).toFixed(1)}s` : '—'}
                  </div>
                </div>
              </div>
            )}
            {godotVerification.stages && godotVerification.stages.playtestChecks.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-2.5 max-h-36 overflow-y-auto font-mono text-[11px] text-emerald-700 dark:text-emerald-300 space-y-0.5">
                {godotVerification.stages.playtestChecks.map((chk, idx) => (
                  <div key={idx}>{chk}</div>
                ))}
              </div>
            )}
            {godotVerification.executionLogs && godotVerification.executionLogs.length > 0 && (
              <details className="text-[11px]">
                <summary className="cursor-pointer text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-medium">
                  Ver registro real del motor Godot ({godotVerification.executionLogs.length} líneas)
                </summary>
                <div className="mt-2 bg-slate-950 text-slate-200 border border-slate-800 rounded p-2.5 max-h-48 overflow-y-auto font-mono text-[10px] space-y-0.5">
                  {godotVerification.executionLogs.map((ln, idx) => (
                    <div key={idx} className="break-all">{ln}</div>
                  ))}
                </div>
              </details>
            )}
            {godotVerification.status === 'skipped' && (
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 overflow-x-auto">
                godot --headless --path . --import &amp;&amp; godot --headless --path . --script res://tests/playtest.gd
              </div>
            )}
            {godotVerification.errors.length > 0 && (
              <div className="space-y-1 text-red-600 dark:text-red-400 font-mono text-[11px]">
                {godotVerification.errors.map((err, idx) => (
                  <div key={idx}>• {err}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {(onVerifyGodot || onExportApk) && (
          <div className="pt-2 flex flex-wrap items-center gap-2">
            {onVerifyGodot && (
              <button
                type="button"
                onClick={onVerifyGodot}
                disabled={verifyingGodot}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50"
              >
                {verifyingGodot ? 'Ejecutando Godot headless...' : 'Verificar ahora con Godot 4'}
              </button>
            )}
            {onExportApk && (
              <button
                type="button"
                onClick={onExportApk}
                disabled={exportingApk}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {exportingApk ? 'Verificando cadena APK...' : 'Exportar Android APK'}
              </button>
            )}
          </div>
        )}

        {apkResult && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Estado APK ({apkResult.status})
              </span>
              {apkResult.status === 'ok' && jobId && (
                <a
                  href={`/api/jobs/${encodeURIComponent(jobId)}/apk`}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar APK ({apkResult.size_mb ?? '?'} MB)
                </a>
              )}
            </div>
            <p className="text-slate-500 dark:text-slate-400">{apkResult.detail}</p>
          </div>
        )}
      </div>

      {(visualEvaluation || onEvaluateVisuals) && (
        <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Eye className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Evaluación visual y telemetría de escena (Fase 2)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Inspección viva en Godot 4 headless (mallas, MultiMesh, PBR, animaciones, colisión al suelo) y análisis real de píxeles PNG WebGL.
              </p>
            </div>
            <div className="flex items-center gap-3">
              {visualEvaluation && (
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    visualEvaluation.status === 'passed'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : visualEvaluation.status === 'warnings'
                        ? 'text-amber-600 dark:text-amber-400'
                        : visualEvaluation.status === 'failed'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {visualEvaluation.status === 'failed' ? (
                    <XCircle className="w-4 h-4" />
                  ) : visualEvaluation.status === 'warnings' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : visualEvaluation.status === 'skipped' ? (
                    <Info className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span className="font-mono font-semibold">{visualEvaluation.score}/100</span>
                  <span>
                    {visualEvaluation.status === 'passed'
                      ? 'Coherente'
                      : visualEvaluation.status === 'warnings'
                        ? 'Con avisos'
                        : visualEvaluation.status === 'failed'
                          ? 'Defectos visuales'
                          : 'Omitida'}
                  </span>
                </span>
              )}
              {onEvaluateVisuals && (
                <button
                  type="button"
                  onClick={onEvaluateVisuals}
                  disabled={evaluatingVisuals}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {evaluatingVisuals ? 'Evaluando escena...' : 'Evaluar escena en Godot'}
                </button>
              )}
            </div>
          </div>

          {visualEvaluation && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                <span>{visualEvaluation.summary}</span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {visualEvaluation.captureMode === 'webgl_and_godot_telemetry'
                    ? 'WebGL PNG + Telemetría Godot'
                    : visualEvaluation.captureMode === 'godot_headless_telemetry_only'
                      ? 'Telemetría Godot headless (sin GPU PNG)'
                      : visualEvaluation.captureMode === 'webgl_only'
                        ? 'Solo captura WebGL PNG'
                        : 'Solo análisis estático'}
                </span>
              </div>

              {visualEvaluation.telemetry && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-[11px]">
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">Mallas / Mat.</div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {visualEvaluation.telemetry.meshesWithMaterialCount}/{visualEvaluation.telemetry.meshNodeCount}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">MultiMesh</div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {visualEvaluation.telemetry.multiMeshInstancesTotal} inst.
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">Texturas PBR / Shaders</div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {visualEvaluation.telemetry.pbrTextureCount} PBR · {visualEvaluation.telemetry.shaderMaterialCount} shd
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">Clips Animación</div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate" title={visualEvaluation.telemetry.animationClipNames.join(', ')}>
                      {visualEvaluation.telemetry.animationClipNames.length} clip(s)
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">Brecha al suelo</div>
                    <div
                      className={`font-mono font-semibold ${
                        visualEvaluation.telemetry.floatingEntityCount > 0
                          ? 'text-red-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {visualEvaluation.telemetry.playerGroundGap !== null
                        ? `${visualEvaluation.telemetry.playerGroundGap.toFixed(2)}m`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-slate-500">Flotantes / Magenta</div>
                    <div
                      className={`font-mono font-semibold ${
                        visualEvaluation.telemetry.floatingEntityCount > 0 ||
                        visualEvaluation.telemetry.magentaWashDetected
                          ? 'text-red-500'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {visualEvaluation.telemetry.floatingEntityCount} flt · {visualEvaluation.telemetry.magentaWashDetected ? 'MAGENTA' : 'OK'}
                    </div>
                  </div>
                </div>
              )}

              {visualEvaluation.frameCaptures && visualEvaluation.frameCaptures.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {visualEvaluation.frameCaptures.map((fc, idx) => (
                    <div
                      key={`${fc.angle}-${idx}`}
                      className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden bg-slate-50 dark:bg-slate-950"
                    >
                      {fc.thumbnailDataUrl && (
                        <img
                          src={fc.thumbnailDataUrl}
                          alt={`Captura ${fc.angle}`}
                          className="w-full h-28 object-cover bg-slate-900"
                        />
                      )}
                      <div className="p-2.5 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2 font-medium">
                          <span className="font-mono text-slate-800 dark:text-slate-200">{fc.angle}</span>
                          <span
                            className={
                              fc.status === 'passed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : fc.status === 'warnings'
                                  ? 'text-amber-500'
                                  : 'text-red-500'
                            }
                          >
                            {fc.status}
                          </span>
                        </div>
                        <div className="font-mono text-slate-500">
                          lum {(fc.meanBrightness * 100).toFixed(0)}% · std {(fc.contrastStdDev * 100).toFixed(1)}% · {fc.uniqueQuantizedColors} col · mag {(fc.magentaRatio * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {visualEvaluation.defects.length > 0 && (
                <div className="space-y-1 text-red-600 dark:text-red-400 font-mono text-[11px]">
                  {visualEvaluation.defects.map((d, idx) => (
                    <div key={idx}>• {d}</div>
                  ))}
                </div>
              )}

              {visualEvaluation.warnings.length > 0 && (
                <div className="space-y-1 text-amber-600 dark:text-amber-400 font-mono text-[11px]">
                  {visualEvaluation.warnings.map((w, idx) => (
                    <div key={idx}>• {w}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {((acceptanceCriteria && acceptanceCriteria.length > 0) ||
        (assetRegistry && assetRegistry.length > 0) ||
        (repairHistory && repairHistory.length > 0)) && (
        <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Contrato de especificación, trazabilidad y reparaciones (Fase 1)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Criterios de aceptación por mecánica, registro de recursos generados e historial de auto-reparación.
              </p>
            </div>
            {assetRegistry && assetRegistry.length > 0 && (
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {assetRegistry.length} recursos trazados
              </div>
            )}
          </div>

          {acceptanceCriteria && acceptanceCriteria.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Criterios de aceptación ({acceptanceCriteria.length})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                {acceptanceCriteria.map((c) => (
                  <div key={c.id} className="py-2 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-slate-500 mr-2">{c.id}</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{c.mechanic}</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {c.verificationRule} · <span className="font-mono">{c.targetFile}</span>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        c.verifiedInPlaytest
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {c.verifiedInPlaytest ? 'Verificado en playtest' : 'Pendiente / Sin playtest'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {repairHistory && repairHistory.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="font-medium text-slate-700 dark:text-slate-300">
                Historial reproducible de reparaciones ({repairHistory.length})
              </div>
              <div className="space-y-1.5">
                {repairHistory.map((rp) => (
                  <div
                    key={`${rp.stage}-${rp.pass}-${rp.timestamp}`}
                    className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      Pasada #{rp.pass} ({rp.stage}) · {rp.defectCount} defecto(s)
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        rp.resolved
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {rp.resolved ? 'Resuelto' : 'Parcial'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
