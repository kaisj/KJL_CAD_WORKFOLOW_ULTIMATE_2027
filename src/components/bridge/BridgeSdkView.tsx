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
    <div className="flex-1 overflow-y-auto cad-scroll bg-slate-50 dark:bg-[#0D1117] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Bridge AutoCAD & Civil 3D (2015 .NET 4.5 → 2027 .NET 10)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Liaison multi-cible, audit de compatibilité R20.0–R26.0, console terminal de fautes et sources durcies du plugin .NET.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={probing}
              onClick={() => onProbeBridge(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
              Scanner ports 5055–5062
            </button>
            <button
              type="button"
              disabled={probing}
              onClick={() => onProbeBridge(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
              {probing ? 'Test…' : 'Tester le Bridge'}
            </button>
          </div>
        </div>

        {/* Connection Config + Probe State */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Paramètres de connexion locale
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  URL Bridge (défaut 5055)
                </label>
                <input
                  type="text"
                  value={bridgeConfig.hostUrl}
                  onChange={(e) =>
                    onUpdateConfig({ ...bridgeConfig, hostUrl: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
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
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Jeton Bearer (optionnel)
              </label>
              <input
                type="password"
                value={bridgeConfig.authToken ?? ''}
                onChange={(e) =>
                  onUpdateConfig({ ...bridgeConfig, authToken: e.target.value })
                }
                placeholder="••••••••"
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
              />
            </div>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Diagnostic de liaison active
            </h3>

            {!probeResult ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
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
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  Produit : {probeResult.isCivil3D ? 'Civil 3D' : 'AutoCAD'} {probeResult.acadVersion || ''} · Runtime : {probeResult.targetFramework || 'détecté'}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  DWG actif : {probeResult.activeDocument || 'Non spécifié'}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold">
                  <WifiOff className="w-4 h-4" />
                  <span>Bridge local non détecté ({probeResult.latencyMs ?? 0} ms)</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  {probeResult.error}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setSubTab('terminal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'terminal'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Console Terminal & Débogueur ({terminalLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'audit'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Audit & Matrice 2015–2027 ({BRIDGE_AUDIT_FINDINGS.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('source')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'source'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Sources Plugin .NET ({PLUGIN_SOURCE_FILES.length} fichiers)
          </button>
        </div>

        {/* TAB 1: TERMINAL / FAULT DEBUGGER */}
        {subTab === 'terminal' && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-[#0D1117]">
              <span className="text-xs font-mono text-slate-300">
                kjl-bridge-console — stderr / stdout / Acad.ErrorStatus
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchTerminalLogs}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border border-slate-700 hover:bg-slate-800 text-slate-200"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingLogs ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={handleClearTerminal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded border border-slate-700 hover:bg-slate-800 text-slate-300"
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
                    className="p-2.5 rounded border border-slate-800/90 bg-slate-900/70 space-y-1"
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
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Points critiques audités et corrigés (2015 → 2027)
              </h3>
              <div className="grid grid-cols-1 gap-3">
                {BRIDGE_AUDIT_FINDINGS.map((finding) => (
                  <div
                    key={finding.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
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
                    <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <p>
                        <strong className="text-slate-800 dark:text-slate-200">Cause :</strong>{' '}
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

            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Matrice de compilation et exécution AutoCAD / Civil 3D (2015–2027)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Versions</th>
                      <th className="py-2 pr-4 font-semibold">Release</th>
                      <th className="py-2 pr-4 font-semibold">TFM (.csproj)</th>
                      <th className="py-2 pr-4 font-semibold">Contexte Commande</th>
                      <th className="py-2 pr-4 font-semibold">Moteur JSON</th>
                      <th className="py-2 font-semibold">Bundle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    selectedFileIndex === idx
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] hover:border-slate-400 dark:hover:border-slate-600'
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

            <div className="lg:col-span-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] overflow-hidden flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedFile === activeSourceFile.fileName ? 'Copié' : 'Copier'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadFile(activeSourceFile.fileName, activeSourceFile.content)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-500"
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
