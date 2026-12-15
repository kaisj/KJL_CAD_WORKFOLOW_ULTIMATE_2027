import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Download, RotateCcw, Trash2, X } from 'lucide-react';
import { downloadRowsAsSpreadsheet } from '../../workflow/graphUtils';
import type { WorkflowLogEntry, WorkflowRevertRecord } from '../../workflow/types';

interface WorkflowLogsDrawerProps {
  logs: WorkflowLogEntry[];
  revertRecords: WorkflowRevertRecord[];
  latestExport: {
    fileName: string;
    format: 'xlsx' | 'csv';
    rows: Array<Record<string, any>>;
  } | null;
  onClearLogs: () => void;
  onRevertAll: () => void;
  onClose: () => void;
}

export const WorkflowLogsDrawer: React.FC<WorkflowLogsDrawerProps> = ({
  logs,
  revertRecords,
  latestExport,
  onClearLogs,
  onRevertAll,
  onClose,
}) => {
  const [tab, setTab] = useState<'logs' | 'data' | 'revert'>('logs');

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="h-56 shrink-0 border-t border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl flex flex-col"
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[color:var(--panel-border)]">
        <div className="flex items-center gap-1 p-0.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`tab-pill !px-3 !py-1 !text-[11px] ${tab === 'logs' ? 'active' : ''}`}
          >
            Journal d'exécution ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`tab-pill !px-3 !py-1 !text-[11px] ${tab === 'data' ? 'active' : ''}`}
          >
            Données & Export XYZ ({latestExport?.rows.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('revert')}
            className={`tab-pill !px-3 !py-1 !text-[11px] ${tab === 'revert' ? 'active' : ''}`}
          >
            Annulation / Snapshots ({revertRecords.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {tab === 'logs' && logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="btn btn-ghost !px-2 !py-1 !text-[11px] !text-red-500"
            >
              <Trash2 className="w-3 h-3" />
              Vider
            </button>
          )}
          {tab === 'data' && latestExport && latestExport.rows.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadRowsAsSpreadsheet(latestExport.rows, latestExport.fileName, 'xlsx')
                }
                className="btn btn-success !px-2.5 !py-1 !text-[11px]"
              >
                <Download className="w-3 h-3" />
                Télécharger .xlsx
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadRowsAsSpreadsheet(latestExport.rows, latestExport.fileName, 'csv')
                }
                className="btn btn-ghost !px-2.5 !py-1 !text-[11px]"
              >
                <Download className="w-3 h-3" />
                .csv
              </button>
            </>
          )}
          {tab === 'revert' && revertRecords.length > 0 && (
            <button
              type="button"
              onClick={onRevertAll}
              className="btn !px-2.5 !py-1 !text-[11px] bg-gradient-to-r from-amber-500 to-orange-500 text-white"
            >
              <RotateCcw className="w-3 h-3" />
              Annuler modifications
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="icon-btn !w-6 !h-6"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto cad-scroll px-4 py-2 text-xs">
        {tab === 'logs' && (
          logs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[color:var(--text-muted)]">
              <div className="w-10 h-10 rounded-2xl border border-dashed border-[color:var(--panel-border-strong)] grid place-items-center">
                <span className="text-lg">⌁</span>
              </div>
              Aucune exécution enregistrée. Cliquez sur « Exécuter » pour tracer chaque brique.
            </div>
          ) : (
            <table className="w-full text-left tabular-nums">
              <thead className="text-[11px] text-[color:var(--text-muted)] border-b border-[color:var(--panel-border)] sticky top-0 bg-[color:var(--panel-bg)] backdrop-blur-md">
                <tr>
                  <th className="py-1.5 pr-3 font-semibold">Heure</th>
                  <th className="py-1.5 pr-3 font-semibold">Mode</th>
                  <th className="py-1.5 pr-3 font-semibold">Brique</th>
                  <th className="py-1.5 pr-3 font-semibold">Statut</th>
                  <th className="py-1.5 pr-3 font-semibold text-right">Objets</th>
                  <th className="py-1.5 pr-3 font-semibold text-right">Durée</th>
                  <th className="py-1.5 font-semibold">Détail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--panel-border)]">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[color:var(--field-bg)] transition-colors">
                    <td className="py-1.5 pr-3 font-mono text-[11px] text-[color:var(--text-muted)] whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-1.5 pr-3 text-[11px] text-[color:var(--text-muted)] whitespace-nowrap">
                      {entry.isDryRun ? 'Simulation' : 'AutoCAD Réel'}
                    </td>
                    <td className="py-1.5 pr-3 font-semibold text-[color:var(--text-primary)] whitespace-nowrap">
                      {entry.nodeLabel}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <span
                        className={
                          entry.status === 'success'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : entry.status === 'error'
                            ? 'text-red-500 font-medium'
                            : entry.status === 'waiting_confirm'
                            ? 'text-amber-500 font-medium'
                            : 'text-[color:var(--text-muted)]'
                        }
                      >
                        {entry.status === 'success'
                          ? 'Succès'
                          : entry.status === 'error'
                          ? 'Erreur'
                          : entry.status === 'waiting_confirm'
                          ? 'Validation'
                          : 'Ignoré'}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 font-mono text-right whitespace-nowrap">
                      {entry.count ?? '—'}
                    </td>
                    <td className="py-1.5 pr-3 font-mono text-right whitespace-nowrap text-[color:var(--text-muted)]">
                      {entry.durationMs !== undefined ? `${entry.durationMs} ms` : '—'}
                    </td>
                    <td className="py-1.5 text-[color:var(--text-secondary)] max-w-md">
                      <div className="truncate">{entry.message}</div>
                      {entry.detail && (
                        <pre className="mt-1 p-1.5 rounded-lg bg-slate-950 text-red-300 font-mono text-[10px] whitespace-pre-wrap break-all max-h-24 overflow-y-auto cad-scroll border border-red-500/20">
                          {entry.detail}
                        </pre>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {tab === 'data' && (
          !latestExport || latestExport.rows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-[color:var(--text-muted)]">
              Exécutez un nœud « Export Excel / CSV » pour prévisualiser et télécharger les lignes ici.
            </div>
          ) : (
            <table className="w-full text-left tabular-nums font-mono text-[11px]">
              <thead className="text-[color:var(--text-muted)] border-b border-[color:var(--panel-border)]">
                <tr>
                  {Object.keys(latestExport.rows[0]).map((col) => (
                    <th key={col} className="py-1.5 pr-4 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--panel-border)]">
                {latestExport.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[color:var(--field-bg)] transition-colors">
                    {Object.values(row).map((val, cIdx) => (
                      <td key={cIdx} className="py-1 pr-4 whitespace-nowrap">
                        {String(val ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {tab === 'revert' && (
          revertRecords.length === 0 ? (
            <div className="h-full flex items-center justify-center text-[color:var(--text-muted)]">
              Aucun instantané de modification enregistré pour l’instant.
            </div>
          ) : (
            <div className="space-y-2 py-1">
              {revertRecords.map((rec, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]"
                >
                  <div>
                    <div className="font-semibold text-[color:var(--text-primary)]">
                      {rec.nodeLabel} · {rec.timestamp}
                    </div>
                    <div className="text-[11px] text-[color:var(--text-muted)] tabular-nums">
                      {rec.snapshots.length} entité(s) sauvegardée(s) ·{' '}
                      {rec.createdHandles?.length ?? 0} entité(s) créée(s) tracée(s)
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )
        )}
      </div>
    </motion.div>
  );
};
