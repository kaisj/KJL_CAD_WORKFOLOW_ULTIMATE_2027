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
    <div className="flex-1 flex min-h-0 bg-slate-50 dark:bg-[#0D1117]">
      {/* Left Studio Selector */}
      <aside className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-3 space-y-1">
        <div className="px-2 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Ateliers spécialisés (Briques)
        </div>
        {STUDIO_NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveStudio(item.id)}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
              activeStudio === item.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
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
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Atelier Sélection & Requête DWG
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Envoyer vers Workflows Studio
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Filtre Calque
                  </label>
                  <input
                    type="text"
                    value={layerFilter}
                    onChange={(e) => setLayerFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Type d'entité
                  </label>
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  >
                    {AUTOCAD_ENTITY_SELECT_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    Résultat aperçu : <strong>{filteredEntities.length}</strong> entité(s)
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 dark:bg-[#11161F] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Handle</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Calque</th>
                      <th className="px-3 py-2 font-semibold">Bloc</th>
                      <th className="px-3 py-2 font-semibold text-right">X</th>
                      <th className="px-3 py-2 font-semibold text-right">Y</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Atelier Géométrie & Calepinage Polyligne
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Ajouter brique Calepinage
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Nom du bloc</label>
                  <input
                    type="text"
                    value={calepinBlock}
                    onChange={(e) => setCalepinBlock(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Pas (mètres)</label>
                  <input
                    type="number"
                    value={calepinStep}
                    onChange={(e) => setCalepinStep(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Préfixe attribut</label>
                  <input
                    type="text"
                    value={calepinPrefix}
                    onChange={(e) => setCalepinPrefix(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
              </div>
            </div>
          )}

          {activeStudio === 'layers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Atelier Calques & Audit Charte QA/QC
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Ajouter brique QA/QC
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Préfixe calque obligatoire</label>
                  <input
                    type="text"
                    value={requiredPrefix}
                    onChange={(e) => setRequiredPrefix(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enforceByLayer}
                      onChange={(e) => setEnforceByLayer(e.target.checked)}
                    />
                    <span>Exiger la couleur DuCalque (ByLayer)</span>
                  </label>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 dark:bg-[#11161F] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Calque</th>
                      <th className="px-3 py-2 font-semibold">Couleur</th>
                      <th className="px-3 py-2 font-semibold">Épaisseur</th>
                      <th className="px-3 py-2 font-semibold text-right">Longueur (m)</th>
                      <th className="px-3 py-2 font-semibold text-right">Surface (m²)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Atelier Blocs & Substitution
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Ajouter brique Remplacer Blocs
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24]">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Bloc(s) source</label>
                  <input
                    type="text"
                    value={sourceBlock}
                    onChange={(e) => setSourceBlock(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Bloc cible</label>
                  <input
                    type="text"
                    value={targetBlock}
                    onChange={(e) => setTargetBlock(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
                  />
                </div>
              </div>
            </div>
          )}

          {activeStudio === 'scripting' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Laboratoire Python & AutoLISP Manuel
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                    scriptLang === 'python'
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                    scriptLang === 'autolisp'
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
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
                className="w-full p-4 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          )}

          {activeStudio === 'excel' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Atelier Export Excel & Coordonnées XYZ
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Exportez immédiatement les coordonnées X, Y, Z au format .xlsx ou ajoutez une brique Export Excel au graphe.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadRowsAsSpreadsheet(coordRows, excelName, 'xlsx')}
                    className="px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-500"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    Ajouter brique Export Excel
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151B24] space-y-3">
                <div className="max-w-xs">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Nom du fichier</label>
                  <input
                    type="text"
                    value={excelName}
                    onChange={(e) => setExcelName(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14]"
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
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
