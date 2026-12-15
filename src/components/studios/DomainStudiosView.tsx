import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Code2,
  Compass,
  FileSpreadsheet,
  Layers,
  MousePointerClick,
  Package,
  ShieldCheck,
} from 'lucide-react';
import {
  AUTOCAD_ENTITY_SELECT_OPTIONS,
  matchesAutoCadEntityType,
} from '../../workflow/autocadEntities';
import { SIMULATED_ENTITIES, SIMULATED_LAYERS } from '../../workflow/mockDrawingContext';
import { downloadRowsAsSpreadsheet } from '../../workflow/graphUtils';
import type { WorkflowNodeType } from '../../workflow/types';

type StudioId = 'selection' | 'geometry' | 'layers' | 'blocks' | 'scripting' | 'excel';

interface DomainStudiosViewProps {
  onInjectBrick: (type: WorkflowNodeType, label: string, config: Record<string, any>) => void;
}

const STUDIO_NAV: Array<{ id: StudioId; label: string; icon: React.ReactNode }> = [
  { id: 'selection', label: 'Sélection & Requête', icon: <MousePointerClick className="w-4 h-4" /> },
  { id: 'geometry', label: 'Géométrie & Calepinage', icon: <Compass className="w-4 h-4" /> },
  { id: 'layers', label: 'Calques & QA/QC', icon: <Layers className="w-4 h-4" /> },
  { id: 'blocks', label: 'Blocs & Attributs', icon: <Package className="w-4 h-4" /> },
  { id: 'scripting', label: 'Python & AutoLISP Lab', icon: <Code2 className="w-4 h-4" /> },
  { id: 'excel', label: 'Excel & Coordonnées XYZ', icon: <FileSpreadsheet className="w-4 h-4" /> },
];

export const DomainStudiosView: React.FC<DomainStudiosViewProps> = ({ onInjectBrick }) => {
  const [activeStudio, setActiveStudio] = useState<StudioId>('selection');

  // Selection studio state
  const [layerFilter, setLayerFilter] = useState('*');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Geometry studio state
  const [calepinBlock, setCalepinBlock] = useState('PT');
  const [calepinStep, setCalepinStep] = useState(5);
  const [calepinPrefix, setCalepinPrefix] = useState('PT-');

  // Layers & QA/QC studio state
  const [requiredPrefix, setRequiredPrefix] = useState('KJL_');
  const [enforceByLayer, setEnforceByLayer] = useState(true);

  // Blocks studio state
  const [sourceBlock, setSourceBlock] = useState('LAMPE_OLD');
  const [targetBlock, setTargetBlock] = useState('LAMPE_LED');

  // Scripting studio state
  const [scriptLang, setScriptLang] = useState<'python' | 'autolisp'>('python');
  const [scriptCode, setScriptCode] = useState(
    `# Script Python Dynamo-style (IN_ENTITIES -> OUT)
OUT = [
    {"handle": e["handle"], "layer": e["layer"], "x": e["x"], "y": e["y"]}
    for e in IN_ENTITIES
]`
  );

  // Excel studio state
  const [excelName, setExcelName] = useState('export_coordonnees_kjl');

  const filteredEntities = useMemo(() => {
    return SIMULATED_ENTITIES.filter(
      (e) =>
        (layerFilter === '*' || !layerFilter.trim() || (e.layer || '').toLowerCase().includes(layerFilter.replace('*', '').toLowerCase())) &&
        matchesAutoCadEntityType(e.entityType, typeFilter)
    );
  }, [layerFilter, typeFilter]);

  const coordRows = useMemo(
    () =>
      SIMULATED_ENTITIES.map((e, i) => ({
        Index: i + 1,
        Handle: e.handle,
        Type: e.entityType || '',
        Bloc: e.blockName || '',
        Calque: e.layer || '0',
        X: Number((e.x ?? 0).toFixed(3)),
        Y: Number((e.y ?? 0).toFixed(3)),
        Z: Number((e.z ?? 0).toFixed(3)),
      })),
    []
  );

  return (
    <div className="flex-1 flex min-h-0 bg-[color:var(--bg-app)]">
      {/* Left Studio Selector */}
      <aside className="w-64 shrink-0 border-r border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl p-3.5 space-y-1.5">
        <div className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-muted)]">
          Ateliers spécialisés (Briques)
        </div>
        {STUDIO_NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveStudio(item.id)}
            className={`lift w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              activeStudio === item.id
                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/40'
                : 'text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] hover:bg-[color:var(--field-bg)] border border-transparent hover:border-[color:var(--panel-border)]'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </aside>

      {/* Main Studio Workbench */}
      <main className="flex-1 overflow-y-auto cad-scroll p-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {activeStudio === 'selection' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Atelier Sélection & Requête DWG
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Testez vos critères de filtrage sur le dessin puis injectez la brique configurée dans le graphe.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onInjectBrick('source_query_entities', `Requête ${typeFilter} (${layerFilter})`, {
                      layer: layerFilter,
                      entityType: typeFilter,
                      blockName: '',
                      maxResults: 500,
                    })
                  }
                  className="btn btn-primary !px-4 !py-2 !text-xs"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Envoyer vers Workflows Studio
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 panel !rounded-2xl p-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
                    Filtre Calque
                  </label>
                  <input
                    type="text"
                    value={layerFilter}
                    onChange={(e) => setLayerFilter(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
                    Type d'entité
                  </label>
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  >
                    {AUTOCAD_ENTITY_SELECT_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <div className="text-xs text-[color:var(--text-secondary)] tabular-nums">
                    Résultat aperçu : <strong>{filteredEntities.length}</strong> entité(s)
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto panel !rounded-2xl">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[color:var(--field-bg)] text-[color:var(--text-muted)] border-b border-[color:var(--panel-border)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Handle</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Calque</th>
                      <th className="px-3 py-2 font-semibold">Bloc</th>
                      <th className="px-3 py-2 font-semibold text-right">X</th>
                      <th className="px-3 py-2 font-semibold text-right">Y</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--panel-border)]">
                    {filteredEntities.map((e) => (
                      <tr key={e.handle}>
                        <td className="px-3 py-2 font-mono">{e.handle}</td>
                        <td className="px-3 py-2">{e.entityType}</td>
                        <td className="px-3 py-2">{e.layer}</td>
                        <td className="px-3 py-2">{e.blockName || '—'}</td>
                        <td className="px-3 py-2 font-mono text-right">{(e.x ?? 0).toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono text-right">{(e.y ?? 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeStudio === 'geometry' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Atelier Géométrie & Calepinage Polyligne
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Paramétrez la distribution de blocs le long d’une polyligne avec alignement tangent et numérotation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onInjectBrick('action_distribute_polyline', `Calepiner ${calepinBlock} (${calepinStep}m)`, {
                      blockName: calepinBlock,
                      layer: 'KJL_CALEPINAGE',
                      mode: 'fixed_step',
                      step: calepinStep,
                      alignTangent: true,
                      autoNumber: true,
                      attrTag: 'NUM',
                      numberPrefix: calepinPrefix,
                      startNumber: 1,
                      padding: 2,
                    })
                  }
                  className="btn btn-primary !px-4 !py-2 !text-xs"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Ajouter brique Calepinage
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 panel !rounded-2xl p-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Nom du bloc</label>
                  <input
                    type="text"
                    value={calepinBlock}
                    onChange={(e) => setCalepinBlock(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Pas (mètres)</label>
                  <input
                    type="number"
                    value={calepinStep}
                    onChange={(e) => setCalepinStep(Number(e.target.value))}
                    className="w-full field w-full px-3 py-2 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Préfixe attribut</label>
                  <input
                    type="text"
                    value={calepinPrefix}
                    onChange={(e) => setCalepinPrefix(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {activeStudio === 'layers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Atelier Calques & Audit Charte QA/QC
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Contrôlez vos calques actifs et créez une brique de validation de charte graphique.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onInjectBrick('qa_audit_standards', `Audit QA (${requiredPrefix}*)`, {
                      requiredPrefix,
                      enforceByLayerColor: enforceByLayer,
                      forbiddenLayers: 'Defpoints, 0',
                      maxUnplacedIssues: 0,
                    })
                  }
                  className="btn btn-primary !px-4 !py-2 !text-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Ajouter brique QA/QC
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 panel !rounded-2xl p-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Préfixe calque obligatoire</label>
                  <input
                    type="text"
                    value={requiredPrefix}
                    onChange={(e) => setRequiredPrefix(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs font-medium text-[color:var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enforceByLayer}
                      onChange={(e) => setEnforceByLayer(e.target.checked)}
                    />
                    <span>Exiger la couleur DuCalque (ByLayer)</span>
                  </label>
                </div>
              </div>

              <div className="overflow-x-auto panel !rounded-2xl">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[color:var(--field-bg)] text-[color:var(--text-muted)] border-b border-[color:var(--panel-border)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Calque</th>
                      <th className="px-3 py-2 font-semibold">Couleur</th>
                      <th className="px-3 py-2 font-semibold">Épaisseur</th>
                      <th className="px-3 py-2 font-semibold text-right">Longueur (m)</th>
                      <th className="px-3 py-2 font-semibold text-right">Surface (m²)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--panel-border)]">
                    {SIMULATED_LAYERS.map((l) => (
                      <tr key={l.name}>
                        <td className="px-3 py-2 font-mono">{l.name}</td>
                        <td className="px-3 py-2">{l.color}</td>
                        <td className="px-3 py-2">{l.lineweight}</td>
                        <td className="px-3 py-2 font-mono text-right">{l.totalLength.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono text-right">{l.totalArea.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeStudio === 'blocks' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Atelier Blocs & Substitution
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Préparez un remplacement de blocs avec conservation des attributs et rotations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onInjectBrick('action_replace_blocks', `Remplacer ${sourceBlock} -> ${targetBlock}`, {
                      sourceBlockNamesText: sourceBlock,
                      targetBlockName: targetBlock,
                      scope: 'all_layouts',
                      preserveLayer: true,
                      preserveRotation: true,
                      preserveScale: true,
                      preserveAttributes: true,
                      purgeOldBlocks: true,
                    })
                  }
                  className="btn btn-primary !px-4 !py-2 !text-xs"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Ajouter brique Remplacer Blocs
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 panel !rounded-2xl p-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Bloc(s) source</label>
                  <input
                    type="text"
                    value={sourceBlock}
                    onChange={(e) => setSourceBlock(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Bloc cible</label>
                  <input
                    type="text"
                    value={targetBlock}
                    onChange={(e) => setTargetBlock(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {activeStudio === 'scripting' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Laboratoire Python & AutoLISP Manuel
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Écrivez vos scripts brique par brique et injectez-les directement comme nœud exécutable dans votre graphe.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (scriptLang === 'python') {
                      onInjectBrick('script_python_node', 'Python Script Manuel', {
                        runtime: 'pyautocad_com',
                        pythonCode: scriptCode,
                      });
                    } else {
                      onInjectBrick('action_cad_script', 'Script AutoLISP Manuel', {
                        scriptMode: 'autolisp',
                        scriptText: scriptCode,
                        selectionMode: 'pickfirst',
                        outputCaptureMode: 'merged',
                      });
                    }
                  }}
                  className="btn btn-primary !px-4 !py-2 !text-xs"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Créer brique Code dans Workflows
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScriptLang('python');
                    setScriptCode(`# Script Python Dynamo-style (IN_ENTITIES -> OUT)\nOUT = [\n    {"handle": e["handle"], "layer": e["layer"], "x": e["x"], "y": e["y"]}\n    for e in IN_ENTITIES\n]`);
                  }}
                  className={`tab-pill !px-3.5 !py-1.5 !text-xs ${
                    scriptLang === 'python' ? 'active' : ''
                  }`}
                >
                  Python (pyautocad / ezdxf)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScriptLang('autolisp');
                    setScriptCode(`(defun c:kjl_custom ( / ss)\n  (princ (strcat "\\nCalque actif: " "{{layer}}"))\n  (command "_.REGENALL")\n  (princ)\n)`);
                  }}
                  className={`tab-pill !px-3.5 !py-1.5 !text-xs ${
                    scriptLang === 'autolisp' ? 'active' : ''
                  }`}
                >
                  AutoLISP (.lsp)
                </button>
              </div>

              <textarea
                rows={14}
                spellCheck={false}
                value={scriptCode}
                onChange={(e) => setScriptCode(e.target.value)}
                className="w-full p-4 font-mono text-xs rounded-2xl border border-[color:var(--panel-border)] bg-slate-950 text-emerald-300 focus:outline-none focus:ring-2 focus:ring-violet-500/50 shadow-inner"
              />
            </div>
          )}

          {activeStudio === 'excel' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[color:var(--text-primary)]">
                    Atelier Export Excel & Coordonnées XYZ
                  </h2>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Exportez immédiatement les coordonnées X, Y, Z au format .xlsx ou ajoutez une brique Export Excel au graphe.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadRowsAsSpreadsheet(coordRows, excelName, 'xlsx')}
                    className="btn btn-ghost !px-3 !py-2 !text-xs"
                  >
                    Télécharger .xlsx test
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onInjectBrick('output_export_excel', 'Export Excel XYZ', {
                        format: 'xlsx',
                        fileName: excelName,
                        exportMode: 'coordinates',
                        includeHeaders: true,
                      })
                    }
                    className="btn btn-primary !px-4 !py-2 !text-xs"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    Ajouter brique Export Excel
                  </button>
                </div>
              </div>

              <div className="panel !rounded-2xl p-4 space-y-3">
                <div className="max-w-xs">
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">Nom du fichier</label>
                  <input
                    type="text"
                    value={excelName}
                    onChange={(e) => setExcelName(e.target.value)}
                    className="w-full field w-full px-3 py-2 text-xs"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left font-mono tabular-nums">
                    <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        {Object.keys(coordRows[0]).map((c) => (
                          <th key={c} className="py-1.5 pr-4">{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[color:var(--panel-border)]">
                      {coordRows.slice(0, 8).map((r) => (
                        <tr key={r.Index}>
                          {Object.values(r).map((v, i) => (
                            <td key={i} className="py-1.5 pr-4">{String(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
