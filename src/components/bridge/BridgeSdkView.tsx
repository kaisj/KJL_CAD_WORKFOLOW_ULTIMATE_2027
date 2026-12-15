import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  AUTOCAD_VERSION_MATRIX,
  BRIDGE_AUDIT_FINDINGS,
  PLUGIN_SOURCE_FILES,
} from '../../workflow/bridgePluginBlueprint';
import type {
  AutoCadTargetRange,
  BridgeConfig,
  BridgeProbeResult,
  BridgeTerminalEntry,
} from '../../workflow/types';

interface BridgeSdkViewProps {
  bridgeConfig: BridgeConfig;
  probeResult: BridgeProbeResult | null;
  probing: boolean;
  onUpdateConfig: (cfg: BridgeConfig) => void;
  onProbeBridge: (autoScanPorts?: boolean) => void;
}

export const BridgeSdkView: React.FC<BridgeSdkViewProps> = ({
  bridgeConfig,
  probeResult,
  probing,
  onUpdateConfig,
  onProbeBridge,
}) => {
  const [subTab, setSubTab] = useState<'terminal' | 'audit' | 'source'>('terminal');
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [terminalLogs, setTerminalLogs] = useState<BridgeTerminalEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const fetchTerminalLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const url = `/api/bridge/logs?hostUrl=${encodeURIComponent(bridgeConfig.hostUrl)}`;
      const resp = await fetch(url);
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.logs)) setTerminalLogs(data.logs);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingLogs(false);
    }
  }, [bridgeConfig.hostUrl]);

  useEffect(() => {
    fetchTerminalLogs();
  }, [fetchTerminalLogs, probeResult]);

  const handleClearTerminal = async () => {
    await fetch('/api/bridge/logs', { method: 'DELETE' }).catch(() => {});
    setTerminalLogs([]);
  };

  const handleCopy = (name: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFile(name);
    setTimeout(() => setCopiedFile(null), 1800);
  };

  const handleDownloadFile = (fileName: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeSourceFile = PLUGIN_SOURCE_FILES[selectedFileIndex] ?? PLUGIN_SOURCE_FILES[0];

  return (
    <div className="flex-1 overflow-y-auto cad-scroll bg-[color:var(--bg-app)] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
              Bridge AutoCAD & Civil 3D (2015 .NET 4.5 → 2027 .NET 10)
            </h2>
            <p className="text-xs text-[color:var(--text-muted)]">
              Liaison multi-cible, audit de compatibilité R20.0–R26.0, console terminal de fautes et sources durcies du plugin .NET.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={probing}
              onClick={() => onProbeBridge(true)}
              className="btn btn-ghost !px-3.5 !py-2 !text-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
              Scanner ports 5055–5062
            </button>
            <button
              type="button"
              disabled={probing}
              onClick={() => onProbeBridge(false)}
              className="btn btn-primary !px-4 !py-2 !text-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
              {probing ? 'Test…' : 'Tester le Bridge'}
            </button>
          </div>
        </div>

        {/* Connection Config + Probe State */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="panel !rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[color:var(--text-primary)]">
              Paramètres de connexion locale
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
                  URL Bridge (défaut 5055)
                </label>
                <input
                  type="text"
                  value={bridgeConfig.hostUrl}
                  onChange={(e) =>
                    onUpdateConfig({ ...bridgeConfig, hostUrl: e.target.value })
                  }
                  className="field w-full px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
                  Cible AutoCAD / Civil 3D
                </label>
                <select
                  value={bridgeConfig.targetAutoCadVersion}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...bridgeConfig,
                      targetAutoCadVersion: e.target.value as AutoCadTargetRange,
                    })
                  }
                  className="field w-full px-3 py-2 text-xs"
                >
                  <option value="2015">2015 (R20.0 · .NET 4.5 + Queue)</option>
                  <option value="2016-2020">2016–2020 (R20.1–R23.1 · .NET 4.5)</option>
                  <option value="2021-2024">2021–2024 (R24.x · .NET 4.8)</option>
                  <option value="2025-2026">2025–2026 (R25.x · .NET 8)</option>
                  <option value="2027">2027 (R26.0 · .NET 10)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
                Jeton Bearer (optionnel)
              </label>
              <input
                type="password"
                value={bridgeConfig.authToken ?? ''}
                onChange={(e) =>
                  onUpdateConfig({ ...bridgeConfig, authToken: e.target.value })
                }
                placeholder="••••••••"
                className="field w-full px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="panel !rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-bold text-[color:var(--text-primary)]">
              Diagnostic de liaison active
            </h3>

            {!probeResult ? (
              <p className="text-xs text-[color:var(--text-muted)] leading-relaxed">
                Lancez <strong>Tester le Bridge</strong> ou <strong>Scanner ports 5055–5062</strong> pour détecter AutoCAD / Civil 3D (2015–2027). Les fautes et stack traces remontent directement dans la console ci-dessous.
              </p>
            ) : probeResult.connected ? (
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Connecté sur {probeResult.hostUrl} ({probeResult.latencyMs} ms)
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[color:var(--text-secondary)]">
                  Produit : {probeResult.isCivil3D ? 'Civil 3D' : 'AutoCAD'} {probeResult.acadVersion || ''} · Runtime : {probeResult.targetFramework || 'détecté'}
                </div>
                <div className="font-mono text-[11px] text-[color:var(--text-muted)] truncate">
                  DWG actif : {probeResult.activeDocument || 'Non spécifié'}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold">
                  <WifiOff className="w-4 h-4" />
                  <span>Bridge local non détecté ({probeResult.latencyMs ?? 0} ms)</span>
                </div>
                <p className="text-[color:var(--text-muted)] leading-relaxed">
                  {probeResult.error}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[color:var(--panel-border)] pb-2">
          <button
            type="button"
            onClick={() => setSubTab('terminal')}
            className={`inline-flex items-center gap-1.5 tab-pill !px-3.5 !py-1.5 !text-xs ${subTab === 'terminal' ? 'active' : ''}`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Console Terminal & Débogueur ({terminalLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex items-center gap-1.5 tab-pill !px-3.5 !py-1.5 !text-xs ${subTab === 'audit' ? 'active' : ''}`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Audit & Matrice 2015–2027 ({BRIDGE_AUDIT_FINDINGS.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('source')}
            className={`inline-flex items-center gap-1.5 tab-pill !px-3.5 !py-1.5 !text-xs ${subTab === 'source' ? 'active' : ''}`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Sources Plugin .NET ({PLUGIN_SOURCE_FILES.length} fichiers)
          </button>
        </div>

        {/* TAB 1: TERMINAL / FAULT DEBUGGER */}
        {subTab === 'terminal' && (
          <div className="panel !rounded-2xl !border-slate-800 bg-slate-950 text-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/80 bg-[#0a0e16]">
              <span className="text-xs font-mono text-slate-300">
                kjl-bridge-console — stderr / stdout / Acad.ErrorStatus
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchTerminalLogs}
                  className="btn !px-2.5 !py-1 !text-[11px] !bg-slate-800/80 !border-slate-700 !text-slate-200 hover:!bg-slate-700"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingLogs ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={handleClearTerminal}
                  className="btn !px-2.5 !py-1 !text-[11px] !bg-slate-800/80 !border-slate-700 !text-slate-300 hover:!bg-slate-700"
                >
                  <Trash2 className="w-3 h-3" />
                  Vider
                </button>
              </div>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto cad-scroll font-mono text-xs space-y-2.5">
              {terminalLogs.length === 0 ? (
                <div className="text-slate-500 py-8 text-center">
                  Aucun événement dans la console. Testez le Bridge ou exécutez un workflow en mode « AutoCAD Réel » pour tracer les appels et fautes ici.
                </div>
              ) : (
                terminalLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-slate-800/80 bg-slate-900/60 space-y-1.5 transition-colors hover:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-slate-500 tabular-nums">[{log.timestamp}]</span>
                      <span
                        className={
                          log.level === 'ERROR'
                            ? 'text-red-400 font-bold'
                            : log.level === 'WARN'
                            ? 'text-amber-400 font-semibold'
                            : 'text-emerald-400 font-semibold'
                        }
                      >
                        [{log.level}]
                      </span>
                      {log.framework && <span className="text-sky-400">[{log.framework}]</span>}
                      <span className="text-slate-300">[{log.source}]</span>
                      {log.errorCode && (
                        <span className="text-red-300 font-semibold">· {log.errorCode}</span>
                      )}
                    </div>
                    <div className="text-slate-100">{log.message}</div>
                    {log.detail && (
                      <pre className="text-[11px] text-red-300/90 whitespace-pre-wrap break-all pt-1 border-t border-slate-800">
                        {log.detail}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: AUDIT FINDINGS & VERSION MATRIX */}
        {subTab === 'audit' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[color:var(--text-primary)]">
                Points critiques audités et corrigés (2015 → 2027)
              </h3>
              <div className="grid grid-cols-1 gap-3">
                {BRIDGE_AUDIT_FINDINGS.map((finding) => (
                  <div
                    key={finding.id}
                    className="panel !rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--text-primary)]">
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 ${
                            finding.severity === 'critical'
                              ? 'text-red-500'
                              : finding.severity === 'warning'
                              ? 'text-amber-500'
                              : 'text-emerald-500'
                          }`}
                        />
                        <span>{finding.title}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {finding.scope}
                      </span>
                    </div>
                    <div className="text-xs text-[color:var(--text-secondary)] space-y-1">
                      <p>
                        <strong className="text-[color:var(--text-primary)]">Cause :</strong>{' '}
                        {finding.rootCause}
                      </p>
                      <p>
                        <strong className="text-emerald-600 dark:text-emerald-400">Correctif implanté :</strong>{' '}
                        {finding.resolution}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel !rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-[color:var(--text-primary)]">
                Matrice de compilation et exécution AutoCAD / Civil 3D (2015–2027)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="text-[color:var(--text-muted)] border-b border-[color:var(--panel-border)]">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Versions</th>
                      <th className="py-2 pr-4 font-semibold">Release</th>
                      <th className="py-2 pr-4 font-semibold">TFM (.csproj)</th>
                      <th className="py-2 pr-4 font-semibold">Contexte Commande</th>
                      <th className="py-2 pr-4 font-semibold">Moteur JSON</th>
                      <th className="py-2 font-semibold">Bundle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--panel-border)]">
                    {AUTOCAD_VERSION_MATRIX.map((row) => (
                      <tr key={row.years}>
                        <td className="py-2 pr-4 font-semibold whitespace-nowrap">{row.years}</td>
                        <td className="py-2 pr-4 font-mono whitespace-nowrap">{row.internalRelease}</td>
                        <td className="py-2 pr-4 font-mono text-blue-600 dark:text-blue-400 whitespace-nowrap">
                          {row.tfm}
                        </td>
                        <td className="py-2 pr-4">{row.commandContextApi}</td>
                        <td className="py-2 pr-4">{row.jsonEngine}</td>
                        <td className="py-2 font-mono text-[11px]">{row.bundleFolder}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: HARDENED MULTI-TARGET SOURCE FILES */}
        {subTab === 'source' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 space-y-2">
              {PLUGIN_SOURCE_FILES.map((file, idx) => (
                <button
                  key={file.fileName}
                  type="button"
                  onClick={() => setSelectedFileIndex(idx)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all lift ${
                    selectedFileIndex === idx
                      ? 'border-violet-500 bg-violet-500/10'
                      : 'panel !rounded-2xl hover:border-violet-500/50 transition-colors'
                  }`}
                >
                  <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white">
                    {file.fileName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {file.summary}
                  </div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 panel !rounded-2xl overflow-hidden flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[color:var(--panel-border)]">
                <div className="min-w-0">
                  <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white truncate">
                    {activeSourceFile.path}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeSourceFile.summary}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSourceFile.fileName, activeSourceFile.content)}
                    className="btn btn-ghost !px-2.5 !py-1 !text-[11px]"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedFile === activeSourceFile.fileName ? 'Copié' : 'Copier'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadFile(activeSourceFile.fileName, activeSourceFile.content)
                    }
                    className="btn btn-primary !px-2.5 !py-1 !text-[11px]"
                  >
                    <Download className="w-3 h-3" />
                    Télécharger
                  </button>
                </div>
              </div>
              <pre className="p-4 bg-slate-950 text-sky-200 font-mono text-[11px] leading-relaxed overflow-auto max-h-[520px] cad-scroll">
                {activeSourceFile.content}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
