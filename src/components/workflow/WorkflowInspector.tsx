import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Code2,
  Copy,
  FileCode2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AUTOCAD_ENTITY_SELECT_OPTIONS,
  getAutoCadEntityMeta,
} from '../../workflow/autocadEntities';
import { parsePgpFileContent } from '../../workflow/graphUtils';
import {
  CAD_COMMAND_PRESETS,
  CATEGORY_META,
  getNodeDescriptor,
} from '../../workflow/nodeRegistry';
import type {
  NodeExecutionState,
  PgpAliasEntry,
  WorkflowNode,
  WorkflowNodeType,
} from '../../workflow/types';

interface WorkflowInspectorProps {
  node: WorkflowNode | null;
  nodeState?: NodeExecutionState;
  pgpAliases: PgpAliasEntry[];
  onImportPgpAliases: (entries: PgpAliasEntry[]) => void;
  onUpdateNode: (nodeId: string, updater: (node: WorkflowNode) => WorkflowNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onQuickChainNode: (
    sourceId: string,
    sourcePort: 'out' | 'true' | 'false',
    targetType: WorkflowNodeType
  ) => void;
}

export const WorkflowInspector: React.FC<WorkflowInspectorProps> = ({
  node,
  nodeState,
  pgpAliases,
  onImportPgpAliases,
  onUpdateNode,
  onDeleteNode,
  onDuplicateNode,
  onQuickChainNode,
}) => {
  const [activeTab, setActiveTab] = useState<'params' | 'contract' | 'output'>('params');
  const [pgpSearch, setPgpSearch] = useState('');
  const [aiScriptPrompt, setAiScriptPrompt] = useState('');
  const [aiScriptLoading, setAiScriptLoading] = useState(false);
  const [aiScriptError, setAiScriptError] = useState<string | null>(null);
  const pgpInputRef = useRef<HTMLInputElement>(null);

  const filteredPgp = useMemo(() => {
    const q = pgpSearch.trim().toLowerCase();
    if (!q) return pgpAliases.slice(0, 12);
    return pgpAliases
      .filter(
        (a) =>
          a.alias.toLowerCase().includes(q) ||
          a.command.toLowerCase().includes(q) ||
          (a.description || '').toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [pgpAliases, pgpSearch]);

  if (!node) {
    return (
      <aside className="w-80 xl:w-96 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] p-5 flex flex-col justify-center text-center">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Inspecteur de brique
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Sélectionnez un nœud sur le canevas pour éditer ses paramètres, écrire du code AutoLISP / Python / C#, importer des alias .pgp ou inspecter ses données de sortie.
          </p>
        </div>
      </aside>
    );
  }

  const desc = getNodeDescriptor(node.type);
  const catMeta = CATEGORY_META[desc.category];
  const cfg = node.config || {};

  const updateConfig = (patch: Record<string, any>) => {
    onUpdateNode(node.id, (curr) => ({
      ...curr,
      config: { ...curr.config, ...patch },
    }));
  };

  const handlePgpUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parsePgpFileContent(text);
    if (parsed.length > 0) {
      onImportPgpAliases(parsed);
    }
    e.target.value = '';
  };

  const handleGenerateScriptWithAi = async (language: 'python' | 'autolisp' | 'csharp') => {
    if (!aiScriptPrompt.trim()) return;
    setAiScriptLoading(true);
    setAiScriptError(null);
    try {
      const resp = await fetch('/api/workflows/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, prompt: aiScriptPrompt.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiScriptError(data.error || 'Échec de génération de script.');
        return;
      }
      if (language === 'python') updateConfig({ pythonCode: data.code });
      else if (language === 'autolisp') updateConfig({ scriptText: data.code });
      else updateConfig({ jsonPayload: data.code });
    } catch {
      setAiScriptError('Service indisponible.');
    } finally {
      setAiScriptLoading(false);
    }
  };

  return (
    <aside className="w-80 xl:w-96 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] flex flex-col min-h-0">
      {/* Node Identity Header */}
      <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[11px] font-semibold ${catMeta.badgeTextClass}`}>
            {catMeta.shortLabel} · {desc.studioTag}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDuplicateNode(node.id)}
              title="Dupliquer"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              title="Supprimer"
              className="p-1 text-slate-400 hover:text-red-500 rounded"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <input
          type="text"
          value={node.label}
          onChange={(e) =>
            onUpdateNode(node.id, (curr) => ({ ...curr, label: e.target.value }))
          }
          className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />

        {/* Segmented Inspector Tabs */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-[#0B0F14] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('params')}
            className={`py-1 text-[11px] font-medium rounded transition-colors ${
              activeTab === 'params'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Paramètres
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contract')}
            className={`py-1 text-[11px] font-medium rounded transition-colors ${
              activeTab === 'contract'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Contrat flux
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('output')}
            className={`py-1 text-[11px] font-medium rounded transition-colors ${
              activeTab === 'output'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Sortie ({nodeState?.processedCount ?? 0})
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto cad-scroll p-3.5 space-y-4 text-xs">
        {activeTab === 'params' && (
          <>
            {/* Node-Type-Specific Parameter Controls */}
            {node.type === 'source_query_entities' && (
              <div className="space-y-3">
                <FieldInput
                  label="Filtre Calque (* ou séparés par 'ou')"
                  value={cfg.layer ?? ''}
                  onChange={(v) => updateConfig({ layer: v })}
                  placeholder="ELEC_* ou TOPO_POINTS"
                />
                <FieldSelect
                  label="Type d'entité AutoCAD"
                  value={cfg.entityType ?? 'ALL'}
                  options={AUTOCAD_ENTITY_SELECT_OPTIONS}
                  onChange={(v) => updateConfig({ entityType: v })}
                />
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  Natif : {getAutoCadEntityMeta(cfg.entityType).acdbClass} · DXF :{' '}
                  {getAutoCadEntityMeta(cfg.entityType).dxfNames.join(', ')}
                </div>
                <FieldInput
                  label="Nom de bloc (optionnel, accepte *)"
                  value={cfg.blockName ?? ''}
                  onChange={(v) => updateConfig({ blockName: v })}
                  placeholder="PT*"
                />
                <FieldNumber
                  label="Limite max résultats"
                  value={cfg.maxResults ?? 500}
                  onChange={(v) => updateConfig({ maxResults: v })}
                />
              </div>
            )}

            {node.type === 'source_select_cad' && (
              <div className="space-y-3">
                <FieldSelect
                  label="Source de sélection"
                  value={cfg.source ?? 'current_selection'}
                  options={[
                    { value: 'current_selection', label: 'Sélection courante AutoCAD' },
                    { value: 'current_view', label: 'Vue actuelle' },
                    { value: 'all', label: 'Tout le dessin' },
                    { value: 'zone', label: 'Zone / Fenêtre' },
                    { value: 'manual', label: 'Manuel' },
                  ]}
                  onChange={(v) => updateConfig({ source: v })}
                />
                <FieldSelect
                  label="Opération sur sélection"
                  value={cfg.operation ?? 'none'}
                  options={[
                    { value: 'none', label: 'Lire simplement (aucune)' },
                    { value: 'replace', label: 'Remplacer la sélection' },
                    { value: 'add', label: 'Ajouter à la sélection' },
                    { value: 'remove', label: 'Retirer' },
                    { value: 'invert', label: 'Inverser' },
                  ]}
                  onChange={(v) => updateConfig({ operation: v })}
                />
                <FieldSelect
                  label="Filtre type d'entité AutoCAD"
                  value={cfg.filters?.entityTypes?.[0] ?? 'ALL'}
                  options={AUTOCAD_ENTITY_SELECT_OPTIONS}
                  onChange={(v) =>
                    updateConfig({
                      filters: {
                        ...(cfg.filters || {}),
                        entityTypes: v === 'ALL' ? [] : [v],
                      },
                    })
                  }
                />
                <FieldCheckbox
                  label="Mettre en surbrillance dans AutoCAD"
                  checked={Boolean(cfg.highlight)}
                  onChange={(v) => updateConfig({ highlight: v })}
                />
              </div>
            )}

            {node.type === 'source_scan_blocks' && (
              <FieldCheckbox
                label="Inclure les Xrefs externes"
                checked={Boolean(cfg.includeXrefs)}
                onChange={(v) => updateConfig({ includeXrefs: v })}
              />
            )}

            {node.type === 'source_fetch_layers' && (
              <div className="space-y-3">
                <FieldCheckbox
                  label="Calculer métrés longueurs / surfaces"
                  checked={Boolean(cfg.includeTakeoff)}
                  onChange={(v) => updateConfig({ includeTakeoff: v })}
                />
                <FieldNumber
                  label="Facteur d'échelle unités (m)"
                  step={0.01}
                  value={cfg.unitScale ?? 1.0}
                  onChange={(v) => updateConfig({ unitScale: v })}
                />
              </div>
            )}

            {node.type === 'source_manual_handles' && (
              <FieldTextarea
                label="Handles hexadécimaux (virgules ou lignes)"
                value={cfg.handlesText ?? ''}
                rows={4}
                onChange={(v) => updateConfig({ handlesText: v })}
              />
            )}

            {node.type === 'geom_polyline_points' && (
              <div className="space-y-3">
                <FieldNumber
                  label="Précision décimales XYZ"
                  value={cfg.precision ?? 3}
                  onChange={(v) => updateConfig({ precision: v })}
                />
                <FieldCheckbox
                  label="Calculer distances cumulées"
                  checked={Boolean(cfg.computeCumulativeDistance)}
                  onChange={(v) => updateConfig({ computeCumulativeDistance: v })}
                />
                <FieldCheckbox
                  label="Inclure courbures (Bulges)"
                  checked={Boolean(cfg.includeBulges)}
                  onChange={(v) => updateConfig({ includeBulges: v })}
                />
              </div>
            )}

            {node.type === 'geom_offset_curve' && (
              <div className="space-y-3">
                <FieldNumber
                  label="Distance de décalage"
                  step={0.1}
                  value={cfg.distance ?? 0.5}
                  onChange={(v) => updateConfig({ distance: v })}
                />
                <FieldSelect
                  label="Côté du décalage"
                  value={cfg.side ?? 'both'}
                  options={[
                    { value: 'both', label: 'Les deux côtés' },
                    { value: 'left', label: 'Gauche' },
                    { value: 'right', label: 'Droite' },
                  ]}
                  onChange={(v) => updateConfig({ side: v })}
                />
                <FieldInput
                  label="Calque cible"
                  value={cfg.targetLayer ?? ''}
                  onChange={(v) => updateConfig({ targetLayer: v })}
                />
              </div>
            )}

            {node.type === 'action_distribute_polyline' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="Nom du bloc"
                    value={cfg.blockName ?? 'PT'}
                    onChange={(v) => updateConfig({ blockName: v })}
                  />
                  <FieldInput
                    label="Calque cible"
                    value={cfg.layer ?? 'KJL_CALEPINAGE'}
                    onChange={(v) => updateConfig({ layer: v })}
                  />
                </div>
                <FieldSelect
                  label="Mode de répartition"
                  value={cfg.mode ?? 'fixed_step'}
                  options={[
                    { value: 'fixed_step', label: 'Pas fixe (m)' },
                    { value: 'equal_division', label: 'Division égale (N)' },
                    { value: 'segment_midpoints', label: 'Milieux de segments' },
                  ]}
                  onChange={(v) => updateConfig({ mode: v })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <FieldNumber
                    label={cfg.mode === 'equal_division' ? 'Nombre' : 'Pas (m)'}
                    step={0.5}
                    value={cfg.mode === 'equal_division' ? cfg.count ?? 10 : cfg.step ?? 5}
                    onChange={(v) =>
                      updateConfig(cfg.mode === 'equal_division' ? { count: v } : { step: v })
                    }
                  />
                  <FieldNumber
                    label="Échelle bloc"
                    step={0.1}
                    value={cfg.scale ?? 1}
                    onChange={(v) => updateConfig({ scale: v })}
                  />
                </div>
                <FieldCheckbox
                  label="Aligner tangent à la polyligne"
                  checked={Boolean(cfg.alignTangent)}
                  onChange={(v) => updateConfig({ alignTangent: v })}
                />
                <FieldCheckbox
                  label="Numéroter automatiquement l'attribut"
                  checked={Boolean(cfg.autoNumber)}
                  onChange={(v) => updateConfig({ autoNumber: v })}
                />
                {cfg.autoNumber && (
                  <div className="grid grid-cols-3 gap-2">
                    <FieldInput
                      label="Tag"
                      value={cfg.attrTag ?? 'NUM'}
                      onChange={(v) => updateConfig({ attrTag: v })}
                    />
                    <FieldInput
                      label="Préfixe"
                      value={cfg.numberPrefix ?? ''}
                      onChange={(v) => updateConfig({ numberPrefix: v })}
                    />
                    <FieldNumber
                      label="Départ"
                      value={cfg.startNumber ?? 1}
                      onChange={(v) => updateConfig({ startNumber: v })}
                    />
                  </div>
                )}
              </div>
            )}

            {node.type === 'action_transform_handles' && (
              <div className="space-y-3">
                <FieldSelect
                  label="Opération géométrique"
                  value={cfg.transformMode ?? 'copy'}
                  options={[
                    { value: 'copy', label: 'Copier' },
                    { value: 'move', label: 'Déplacer' },
                    { value: 'mirror', label: 'Miroir (axe P1-P2)' },
                    { value: 'erase', label: 'Effacer' },
                  ]}
                  onChange={(v) => updateConfig({ transformMode: v })}
                />
                {(cfg.transformMode === 'copy' || cfg.transformMode === 'move') && (
                  <div className="grid grid-cols-3 gap-2">
                    <FieldNumber label="DX" value={cfg.dx ?? 0} onChange={(v) => updateConfig({ dx: v })} />
                    <FieldNumber label="DY" value={cfg.dy ?? 0} onChange={(v) => updateConfig({ dy: v })} />
                    <FieldNumber label="DZ" value={cfg.dz ?? 0} onChange={(v) => updateConfig({ dz: v })} />
                  </div>
                )}
                {cfg.transformMode === 'copy' && (
                  <FieldNumber
                    label="Nombre de copies"
                    value={cfg.copyCount ?? 1}
                    onChange={(v) => updateConfig({ copyCount: v })}
                  />
                )}
                {cfg.transformMode === 'mirror' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <FieldNumber label="Axe P1 X" value={cfg.axisP1X ?? 0} onChange={(v) => updateConfig({ axisP1X: v })} />
                      <FieldNumber label="Axe P1 Y" value={cfg.axisP1Y ?? 0} onChange={(v) => updateConfig({ axisP1Y: v })} />
                      <FieldNumber label="Axe P2 X" value={cfg.axisP2X ?? 0} onChange={(v) => updateConfig({ axisP2X: v })} />
                      <FieldNumber label="Axe P2 Y" value={cfg.axisP2Y ?? 1000} onChange={(v) => updateConfig({ axisP2Y: v })} />
                    </div>
                    <FieldCheckbox
                      label="Supprimer les entités source"
                      checked={Boolean(cfg.eraseSource)}
                      onChange={(v) => updateConfig({ eraseSource: v })}
                    />
                  </>
                )}
              </div>
            )}

            {node.type === 'action_batch_modify' && (
              <div className="space-y-3">
                <FieldInput
                  label="Calque cible"
                  value={cfg.targetLayer ?? ''}
                  onChange={(v) => updateConfig({ targetLayer: v })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <FieldNumber
                    label="Couleur ACI (256=ByLayer)"
                    value={cfg.colorIndex ?? 256}
                    onChange={(v) => updateConfig({ colorIndex: v })}
                  />
                  <FieldInput
                    label="Épaisseur (ex. 0.25)"
                    value={cfg.lineweight ?? 'ByLayer'}
                    onChange={(v) => updateConfig({ lineweight: v })}
                  />
                </div>
                <FieldInput
                  label="Type de ligne"
                  value={cfg.linetype ?? 'ByLayer'}
                  onChange={(v) => updateConfig({ linetype: v })}
                />
              </div>
            )}

            {node.type === 'action_create_layer' && (
              <div className="space-y-3">
                <FieldInput
                  label="Nom du calque (accepte {{loopItem}})"
                  value={cfg.layerName ?? ''}
                  onChange={(v) => updateConfig({ layerName: v })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <FieldNumber
                    label="Couleur ACI"
                    value={cfg.colorIndex ?? 4}
                    onChange={(v) => updateConfig({ colorIndex: v })}
                  />
                  <FieldInput
                    label="Épaisseur"
                    value={cfg.lineweight ?? '0.25'}
                    onChange={(v) => updateConfig({ lineweight: v })}
                  />
                </div>
                <FieldCheckbox
                  label="Calque traçable (Plot)"
                  checked={Boolean(cfg.isPlottable)}
                  onChange={(v) => updateConfig({ isPlottable: v })}
                />
              </div>
            )}

            {node.type === 'action_replace_blocks' && (
              <div className="space-y-3">
                <FieldInput
                  label="Blocs source (séparés par virgule)"
                  value={cfg.sourceBlockNamesText ?? ''}
                  onChange={(v) => updateConfig({ sourceBlockNamesText: v })}
                />
                <FieldInput
                  label="Bloc cible"
                  value={cfg.targetBlockName ?? ''}
                  onChange={(v) => updateConfig({ targetBlockName: v })}
                />
                <FieldCheckbox
                  label="Conserver calque, rotation & échelle"
                  checked={Boolean(cfg.preserveRotation)}
                  onChange={(v) =>
                    updateConfig({
                      preserveLayer: v,
                      preserveRotation: v,
                      preserveScale: v,
                    })
                  }
                />
                <FieldCheckbox
                  label="Purger anciens blocs après remplacement"
                  checked={Boolean(cfg.purgeOldBlocks)}
                  onChange={(v) => updateConfig({ purgeOldBlocks: v })}
                />
              </div>
            )}

            {node.type === 'action_edit_attributes' && (
              <div className="space-y-3">
                <FieldSelect
                  label="Mode d'édition"
                  value={cfg.mode ?? 'renumber'}
                  options={[
                    { value: 'renumber', label: 'Renuméroter séquentiellement' },
                    { value: 'set_value', label: 'Appliquer valeur fixe' },
                    { value: 'prefix_suffix', label: 'Ajouter préfixe / suffixe' },
                  ]}
                  onChange={(v) => updateConfig({ mode: v })}
                />
                <FieldInput
                  label="Tag d'attribut cible"
                  value={cfg.attributeTag ?? 'NUM'}
                  onChange={(v) => updateConfig({ attributeTag: v })}
                />
                {cfg.mode === 'set_value' ? (
                  <FieldInput
                    label="Nouvelle valeur"
                    value={cfg.value ?? ''}
                    onChange={(v) => updateConfig({ value: v })}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <FieldInput label="Préfixe" value={cfg.prefix ?? ''} onChange={(v) => updateConfig({ prefix: v })} />
                    <FieldInput label="Suffixe" value={cfg.suffix ?? ''} onChange={(v) => updateConfig({ suffix: v })} />
                  </div>
                )}
              </div>
            )}

            {/* AUTOCAD COMMAND + PGP ALIASES */}
            {node.type === 'action_cad_command' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Recette (Preset)
                  </label>
                  <select
                    value={cfg.presetId ?? ''}
                    onChange={(e) => {
                      const preset = CAD_COMMAND_PRESETS.find((p) => p.id === e.target.value);
                      if (preset) {
                        updateConfig({
                          presetId: preset.id,
                          command: preset.command,
                          argsText: preset.argsText,
                          selectionMode: preset.selectionMode,
                          outputCaptureMode: preset.outputCaptureMode,
                        });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Personnalisé --</option>
                    {CAD_COMMAND_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.command})
                      </option>
                    ))}
                  </select>
                </div>

                <FieldInput
                  label="Commande AutoCAD canonique"
                  value={cfg.command ?? ''}
                  onChange={(v) => updateConfig({ command: v })}
                  mono
                />

                {/* Tokens */}
                <div className="flex flex-wrap items-center gap-1">
                  {['<SELECTION>', '<ENTER>', '{{layer}}'].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() =>
                        updateConfig({
                          argsText: cfg.argsText ? `${cfg.argsText}\n${tok}` : tok,
                        })
                      }
                      className="px-2 py-0.5 text-[10px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] hover:border-blue-500 text-slate-700 dark:text-slate-300"
                    >
                      + {tok}
                    </button>
                  ))}
                </div>

                <FieldTextarea
                  label="Sous-commandes / Arguments (1 réponse par ligne)"
                  value={cfg.argsText ?? ''}
                  rows={4}
                  mono
                  onChange={(v) => updateConfig({ argsText: v })}
                />

                <div className="grid grid-cols-2 gap-2">
                  <FieldSelect
                    label="Sélection"
                    value={cfg.selectionMode ?? 'pickfirst'}
                    options={[
                      { value: 'pickfirst', label: 'PickFirst (flux)' },
                      { value: 'none', label: 'Aucune' },
                    ]}
                    onChange={(v) => updateConfig({ selectionMode: v })}
                  />
                  <FieldSelect
                    label="Capture sortie"
                    value={cfg.outputCaptureMode ?? 'created'}
                    options={[
                      { value: 'created', label: 'Créés' },
                      { value: 'modified', label: 'Modifiés' },
                      { value: 'merged', label: 'Fusion' },
                      { value: 'upstream', label: 'Entrée amont' },
                    ]}
                    onChange={(v) => updateConfig({ outputCaptureMode: v })}
                  />
                </div>

                {/* PGP Alias Importer & Lookup */}
                <div className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Alias .pgp ({pgpAliases.length})
                    </span>
                    <input
                      ref={pgpInputRef}
                      type="file"
                      accept=".pgp,.txt"
                      onChange={handlePgpUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => pgpInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800"
                    >
                      <Upload className="w-3 h-3" />
                      Importer .pgp
                    </button>
                  </div>
                  <input
                    type="text"
                    value={pgpSearch}
                    onChange={(e) => setPgpSearch(e.target.value)}
                    placeholder="Chercher alias (CP, MI, PU, TR…)"
                    className="w-full px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151B24]"
                  />
                  <div className="max-h-28 overflow-y-auto cad-scroll space-y-1">
                    {filteredPgp.map((entry) => (
                      <button
                        key={`${entry.alias}-${entry.command}`}
                        type="button"
                        onClick={() => updateConfig({ command: entry.command })}
                        className="w-full flex items-center justify-between px-2 py-1 rounded text-[11px] hover:bg-blue-500/10 text-left"
                      >
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {entry.alias}
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                          {entry.command}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MANUAL AUTOLISP / PYTHON / C# SCRIPT EDITOR */}
            {(node.type === 'action_cad_script' ||
              node.type === 'script_python_node' ||
              node.type === 'script_dotnet_dto') && (
              <div className="space-y-3">
                {node.type === 'action_cad_script' && (
                  <FieldSelect
                    label="Langage du script"
                    value={cfg.scriptMode ?? 'autolisp'}
                    options={[
                      { value: 'autolisp', label: 'AutoLISP (.lsp)' },
                      { value: 'scr_macro', label: 'Macro AutoCAD (.scr)' },
                    ]}
                    onChange={(v) => updateConfig({ scriptMode: v })}
                  />
                )}

                {node.type === 'script_python_node' && (
                  <FieldSelect
                    label="Runtime Python"
                    value={cfg.runtime ?? 'pyautocad_com'}
                    options={[
                      { value: 'pyautocad_com', label: 'pyautocad (COM ActiveX)' },
                      { value: 'ezdxf', label: 'ezdxf (DWG/DXF headless)' },
                      { value: 'ironpython', label: 'IronPython / Dynamo style' },
                    ]}
                    onChange={(v) => updateConfig({ runtime: v })}
                  />
                )}

                {node.type === 'script_dotnet_dto' && (
                  <>
                    <FieldInput
                      label="Endpoint KJLCadBridge"
                      value={cfg.endpoint ?? ''}
                      onChange={(v) => updateConfig({ endpoint: v })}
                      mono
                    />
                    <FieldInput
                      label="Handler C# .NET"
                      value={cfg.csharpHandler ?? ''}
                      onChange={(v) => updateConfig({ csharpHandler: v })}
                      mono
                    />
                  </>
                )}

                {/* Quick variable insertion tokens */}
                <div className="flex flex-wrap items-center gap-1">
                  {(node.type === 'script_python_node'
                    ? ['IN_ENTITIES', 'IN_HANDLES', 'IN_COUNT', 'OUT = ']
                    : ['{{layer}}', '{{loopItem}}', '{{count}}', '{{handles}}']
                  ).map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => {
                        const fieldKey =
                          node.type === 'script_python_node'
                            ? 'pythonCode'
                            : node.type === 'script_dotnet_dto'
                            ? 'jsonPayload'
                            : 'scriptText';
                        const curr = String(cfg[fieldKey] || '');
                        updateConfig({ [fieldKey]: `${curr}\n${tok}` });
                      }}
                      className="px-2 py-0.5 text-[10px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] hover:border-blue-500 text-slate-700 dark:text-slate-300"
                    >
                      + {tok}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <Code2 className="w-3.5 h-3.5" />
                      Éditeur de code manuel
                    </label>
                    <span className="text-[10px] font-mono text-slate-400">
                      {String(
                        node.type === 'script_python_node'
                          ? cfg.pythonCode ?? ''
                          : node.type === 'script_dotnet_dto'
                          ? cfg.jsonPayload ?? ''
                          : cfg.scriptText ?? ''
                      ).split('\n').length}{' '}
                      lignes
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    spellCheck={false}
                    value={
                      node.type === 'script_python_node'
                        ? cfg.pythonCode ?? ''
                        : node.type === 'script_dotnet_dto'
                        ? cfg.jsonPayload ?? ''
                        : cfg.scriptText ?? ''
                    }
                    onChange={(e) => {
                      const fieldKey =
                        node.type === 'script_python_node'
                          ? 'pythonCode'
                          : node.type === 'script_dotnet_dto'
                          ? 'jsonPayload'
                          : 'scriptText';
                      updateConfig({ [fieldKey]: e.target.value });
                    }}
                    className="w-full p-2.5 text-[11px] leading-relaxed font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>

                {/* Optional Inline AI Code Helper */}
                <div className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117] space-y-2">
                  <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-blue-500" />
                    Assistant code pour cette brique (optionnel)
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={aiScriptPrompt}
                      onChange={(e) => setAiScriptPrompt(e.target.value)}
                      placeholder="Ex. Calculer barycentre et trier par Y…"
                      className="flex-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151B24]"
                    />
                    <button
                      type="button"
                      disabled={aiScriptLoading || !aiScriptPrompt.trim()}
                      onClick={() =>
                        handleGenerateScriptWithAi(
                          node.type === 'script_python_node'
                            ? 'python'
                            : node.type === 'script_dotnet_dto'
                            ? 'csharp'
                            : 'autolisp'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-45 shrink-0"
                    >
                      <Sparkles className="w-3 h-3" />
                      {aiScriptLoading ? '…' : 'Écrire'}
                    </button>
                  </div>
                  {aiScriptError && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                      {aiScriptError}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* LOGIC & QA/QC */}
            {node.type === 'logic_filter' && (
              <div className="space-y-3">
                <FieldInput
                  label="Nom de bloc contient"
                  value={cfg.blockNameContains ?? ''}
                  onChange={(v) => updateConfig({ blockNameContains: v })}
                  placeholder="PT"
                />
                <FieldInput
                  label="Calque contient"
                  value={cfg.layerContains ?? ''}
                  onChange={(v) => updateConfig({ layerContains: v })}
                />
                <FieldSelect
                  label="Type d'entité AutoCAD"
                  value={cfg.entityType ?? 'ALL'}
                  options={AUTOCAD_ENTITY_SELECT_OPTIONS}
                  onChange={(v) => updateConfig({ entityType: v })}
                />
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  Natif : {getAutoCadEntityMeta(cfg.entityType).acdbClass} · DXF :{' '}
                  {getAutoCadEntityMeta(cfg.entityType).dxfNames.join(', ')}
                </div>
              </div>
            )}

            {node.type === 'logic_condition' && (
              <div className="space-y-3">
                <FieldSelect
                  label="Métrique évaluée"
                  value={cfg.metric ?? 'count'}
                  options={[
                    { value: 'count', label: 'Nombre d’entités du flux' },
                    { value: 'layers_count', label: 'Nombre de calques' },
                    { value: 'blocks_count', label: 'Nombre de définitions blocs' },
                  ]}
                  onChange={(v) => updateConfig({ metric: v })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <FieldSelect
                    label="Opérateur"
                    value={cfg.operator ?? '>'}
                    options={['>', '>=', '==', '!=', '<', '<=']}
                    onChange={(v) => updateConfig({ operator: v })}
                  />
                  <FieldNumber
                    label="Seuil"
                    value={cfg.threshold ?? 0}
                    onChange={(v) => updateConfig({ threshold: v })}
                  />
                </div>
              </div>
            )}

            {node.type === 'logic_foreach' && (
              <div className="space-y-3">
                <FieldSelect
                  label="Itérer sur"
                  value={cfg.iterateOver ?? 'layers'}
                  options={[
                    { value: 'layers', label: 'Calques (injecte {{loopItem}})' },
                    { value: 'blocks', label: 'Blocs' },
                    { value: 'entities', label: 'Entités individuelles' },
                  ]}
                  onChange={(v) => updateConfig({ iterateOver: v })}
                />
                <FieldNumber
                  label="Limite d'itérations"
                  value={cfg.maxIterations ?? 25}
                  onChange={(v) => updateConfig({ maxIterations: v })}
                />
              </div>
            )}

            {node.type === 'logic_pause' && (
              <div className="space-y-3">
                <FieldTextarea
                  label="Message affiché à l'opérateur"
                  value={cfg.promptMessage ?? ''}
                  rows={3}
                  onChange={(v) => updateConfig({ promptMessage: v })}
                />
                <FieldCheckbox
                  label="Exiger confirmation même en mode Simulation"
                  checked={Boolean(cfg.requireConfirmationInDryRun)}
                  onChange={(v) => updateConfig({ requireConfirmationInDryRun: v })}
                />
              </div>
            )}

            {node.type === 'qa_audit_standards' && (
              <div className="space-y-3">
                <FieldInput
                  label="Préfixe calque exigé"
                  value={cfg.requiredPrefix ?? 'KJL_'}
                  onChange={(v) => updateConfig({ requiredPrefix: v })}
                />
                <FieldInput
                  label="Calques interdits (virgules)"
                  value={cfg.forbiddenLayers ?? 'Defpoints, 0'}
                  onChange={(v) => updateConfig({ forbiddenLayers: v })}
                />
                <FieldCheckbox
                  label="Exiger couleur ByLayer (DuCalque)"
                  checked={Boolean(cfg.enforceByLayerColor)}
                  onChange={(v) => updateConfig({ enforceByLayerColor: v })}
                />
              </div>
            )}

            {/* OUTPUTS */}
            {node.type === 'output_export_excel' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <FieldSelect
                    label="Format fichier"
                    value={cfg.format ?? 'xlsx'}
                    options={[
                      { value: 'xlsx', label: 'Excel (.xlsx)' },
                      { value: 'csv', label: 'CSV (;)' },
                    ]}
                    onChange={(v) => updateConfig({ format: v })}
                  />
                  <FieldSelect
                    label="Mode colonnes"
                    value={cfg.exportMode ?? 'auto'}
                    options={[
                      { value: 'auto', label: 'Automatique' },
                      { value: 'coordinates', label: 'Coordonnées XYZ' },
                      { value: 'takeoff', label: 'Métrés' },
                      { value: 'blocks', label: 'Blocs' },
                    ]}
                    onChange={(v) => updateConfig({ exportMode: v })}
                  />
                </div>
                <FieldInput
                  label="Nom du fichier (sans extension)"
                  value={cfg.fileName ?? 'kjl_export_autocad'}
                  onChange={(v) => updateConfig({ fileName: v })}
                />
              </div>
            )}

            {node.type === 'output_cad_table' && (
              <div className="space-y-3">
                <FieldInput
                  label="Titre du tableau AutoCAD"
                  value={cfg.title ?? 'NOMENCLATURE KJL'}
                  onChange={(v) => updateConfig({ title: v })}
                />
                <div className="grid grid-cols-3 gap-2">
                  <FieldNumber label="X" value={cfg.insertX ?? 0} onChange={(v) => updateConfig({ insertX: v })} />
                  <FieldNumber label="Y" value={cfg.insertY ?? 0} onChange={(v) => updateConfig({ insertY: v })} />
                  <FieldNumber label="H. Texte" step={0.5} value={cfg.textHeight ?? 2.5} onChange={(v) => updateConfig({ textHeight: v })} />
                </div>
              </div>
            )}

            {node.type === 'action_drawing_cleanup' && (
              <div className="space-y-2">
                <FieldCheckbox label="Exécuter AUDIT (-AUDIT)" checked={Boolean(cfg.runAudit)} onChange={(v) => updateConfig({ runAudit: v })} />
                <FieldCheckbox label="Exécuter OVERKILL (doublons)" checked={Boolean(cfg.runOverkill)} onChange={(v) => updateConfig({ runOverkill: v })} />
                <FieldCheckbox label="Exécuter PURGE complète" checked={Boolean(cfg.runPurge)} onChange={(v) => updateConfig({ runPurge: v })} />
                <FieldCheckbox label="Supprimer segments de longueur nulle" checked={Boolean(cfg.removeZeroLength)} onChange={(v) => updateConfig({ removeZeroLength: v })} />
              </div>
            )}

            {/* Common Execution Settings for Every Node */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <FieldSelect
                label="Comportement si erreur"
                value={node.onError ?? 'stop'}
                options={[
                  { value: 'stop', label: 'Arrêter le pipeline' },
                  { value: 'continue', label: 'Continuer le flux' },
                ]}
                onChange={(v) =>
                  onUpdateNode(node.id, (curr) => ({ ...curr, onError: v as 'stop' | 'continue' }))
                }
              />
              <FieldTextarea
                label="Notes ingénieur"
                value={node.notes ?? ''}
                rows={2}
                onChange={(v) =>
                  onUpdateNode(node.id, (curr) => ({ ...curr, notes: v }))
                }
              />
            </div>
          </>
        )}

        {activeTab === 'contract' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117] space-y-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Entrées attendues
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{desc.flowContract.inputs}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Opération
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{desc.flowContract.operation}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Sorties produites
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{desc.flowContract.outputs}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  Conseil terrain
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{desc.flowContract.tip}</p>
              </div>
            </div>

            {desc.flowContract.recommendedNext.length > 0 && desc.outputs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Chaîner une brique recommandée
                </div>
                {desc.flowContract.recommendedNext.map((nextType) => {
                  const nextDesc = getNodeDescriptor(nextType);
                  return (
                    <button
                      key={nextType}
                      type="button"
                      onClick={() => onQuickChainNode(node.id, desc.outputs[0].id, nextType)}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:bg-blue-500/5 text-left transition-colors"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {nextDesc.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400">
                        <Plus className="w-3 h-3" />
                        Chaîner
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'output' && (
          <div className="space-y-3">
            {!nodeState?.output ? (
              <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 text-center text-slate-500 dark:text-slate-400">
                Exécutez le workflow pour inspecter les données produites par cette brique.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117]">
                    <div className="text-[10px] text-slate-500">Handles</div>
                    <div className="text-sm font-semibold">{nodeState.output.handles.length}</div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117]">
                    <div className="text-[10px] text-slate-500">Lignes</div>
                    <div className="text-sm font-semibold">{nodeState.output.summaryRows.length}</div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117]">
                    <div className="text-[10px] text-slate-500">Durée</div>
                    <div className="text-sm font-semibold">{nodeState.durationMs ?? 0} ms</div>
                  </div>
                </div>

                {nodeState.output.summaryRows.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                    <table className="w-full text-[11px] text-left tabular-nums">
                      <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                        <tr>
                          {Object.keys(nodeState.output.summaryRows[0]).map((col) => (
                            <th key={col} className="px-2 py-1.5 font-semibold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {nodeState.output.summaryRows.slice(0, 12).map((row, idx) => (
                          <tr key={idx}>
                            {Object.values(row).map((val, cIdx) => (
                              <td key={cIdx} className="px-2 py-1 whitespace-nowrap font-mono">
                                {String(val ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <pre className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-300 font-mono text-[10px] max-h-60 overflow-auto cad-scroll">
                  {JSON.stringify(
                    {
                      handles: nodeState.output.handles.slice(0, 15),
                      count: nodeState.output.count,
                      meta: nodeState.output.meta,
                      cleanupReport: nodeState.output.cleanupReport,
                    },
                    null,
                    2
                  )}
                </pre>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

// Reusable compact field controls
function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  mono,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
        {label}
      </label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  );
}

function FieldNumber({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  step?: number;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
        {label}
      </label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
  rows = 3,
  mono,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
  mono?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
        {label}
      </label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  );
}

function FieldSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<string | { value: string; label: string }>;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      >
        {options.map((opt) =>
          typeof opt === 'string' ? (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ) : (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          )
        )}
      </select>
    </div>
  );
}

function FieldCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-slate-300 dark:border-slate-600"
      />
      <span>{label}</span>
    </label>
  );
}
