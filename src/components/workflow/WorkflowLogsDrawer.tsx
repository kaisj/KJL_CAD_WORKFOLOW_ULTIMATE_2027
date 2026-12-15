import React, { useState } from 'react';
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
    <div className="h-56 shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10151E] flex flex-col">
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-4 py-1.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              tab === 'logs'
                ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Journal d'exécution ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              tab === 'data'
                ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Données & Export XYZ ({latestExport?.rows.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('revert')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              tab === 'revert'
                ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Annulation / Snapshots ({revertRecords.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'logs' && logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-500 hover:text-red-500 rounded"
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
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-emerald-600 text-white hover:bg-emerald-500"
              >
                <Download className="w-3 h-3" />
                Télécharger .xlsx
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadRowsAsSpreadsheet(latestExport.rows, latestExport.fileName, 'csv')
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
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
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-amber-600 text-white hover:bg-amber-500"
            >
              <RotateCcw className="w-3 h-3" />
              Annuler modifications
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto cad-scroll px-4 py-2 text-xs">
        {tab === 'logs' && (
          logs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400">
              Aucune exécution enregistrée. Cliquez sur « Exécuter » pour tracer chaque brique.
            </div>
          ) : (
            <table className="w-full text-left tabular-nums">
              <thead className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Heure</th>
                  <th className="py-1.5 pr-3 font-medium">Mode</th>
                  <th className="py-1.5 pr-3 font-medium">Brique</th>
                  <th className="py-1.5 pr-3 font-medium">Statut</th>
                  <th className="py-1.5 pr-3 font-medium text-right">Objets</th>
                  <th className="py-1.5 pr-3 font-medium text-right">Durée</th>
                  <th className="py-1.5 font-medium">Détail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-1.5 pr-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {entry.isDryRun ? 'Simulation' : 'AutoCAD Réel'}
                    </td>
                    <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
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
                            : 'text-slate-500'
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
                    <td className="py-1.5 pr-3 font-mono text-right whitespace-nowrap text-slate-500">
                      {entry.durationMs !== undefined ? `${entry.durationMs} ms` : '—'}
                    </td>
                    <td className="py-1.5 text-slate-600 dark:text-slate-300 max-w-md">
                      <div className="truncate">{entry.message}</div>
                      {entry.detail && (
                        <pre className="mt-1 p-1.5 rounded bg-slate-950 text-red-300 font-mono text-[10px] whitespace-pre-wrap break-all max-h-24 overflow-y-auto cad-scroll">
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
            <div className="h-full flex items-center justify-center text-slate-400">
              Exécutez un nœud « Export Excel / CSV » pour prévisualiser et télécharger les lignes ici.
            </div>
          ) : (
            <table className="w-full text-left tabular-nums font-mono text-[11px]">
              <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {Object.keys(latestExport.rows[0]).map((col) => (
                    <th key={col} className="py-1.5 pr-4 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {latestExport.rows.map((row, idx) => (
                  <tr key={idx}>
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
            <div className="h-full flex items-center justify-center text-slate-400">
              Aucun instantané de modification enregistré pour l’instant.
            </div>
          ) : (
            <div className="space-y-2 py-1">
              {revertRecords.map((rec, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151B24]"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {rec.nodeLabel} · {rec.timestamp}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {rec.snapshots.length} entité(s) sauvegardée(s) ·{' '}
                      {rec.createdHandles?.length ?? 0} entité(s) créée(s) tracée(s)
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
