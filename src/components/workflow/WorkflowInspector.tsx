import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ChevronsLeft,
  ChevronsRight,
  Code2,
  Copy,
  FileCode2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { CadColorControl } from '../shared/CadColorControl';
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
  onDeselectNode: () => void;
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
  onDeselectNode,
}) => {
  const [collapsed, setCollapsed] = useState(false);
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

  // Auto open/close: node selected -> expand, node deselected -> collapse
  useEffect(() => {
    setCollapsed(!node?.id);
  }, [node?.id]);

  if (collapsed) {
    return (
      <aside className="w-14 shrink-0 border-l border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl flex flex-col items-center pt-3 gap-3">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Déplier l'inspecteur d'étape"
          className="w-9 h-9 rounded-full grid place-items-center border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] text-[color:var(--text-secondary)] hover:text-violet-500 hover:border-violet-500/50 transition-all lift"
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
        <span
          className="text-[9px] font-bold uppercase tracking-[0.2em] text-[color:var(--text-muted)]"
          style={{ writingMode: 'vertical-rl' }}
        >
          Inspecteur d'étape
        </span>
      </aside>
    );
  }

  if (!node) {
    return (
      <aside className="w-80 xl:w-96 shrink-0 border-l border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl flex flex-col min-h-0">
        <div className="px-4 py-2.5 border-b border-[color:var(--panel-border)] flex items-center justify-between shrink-0">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[color:var(--text-muted)]">
            Inspecteur d'étape
          </span>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Réduire l'inspecteur d'étape"
            className="w-7 h-7 rounded-full grid place-items-center border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] text-[color:var(--text-secondary)] hover:text-violet-500 hover:border-violet-500/50 transition-all"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-3 max-w-xs"
        >
          <div className="mx-auto w-14 h-14 rounded-2xl border border-dashed border-[color:var(--panel-border-strong)] grid place-items-center text-[color:var(--text-muted)]">
            <Code2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[color:var(--text-primary)]">
            Inspecteur de brique
          </h3>
          <p className="text-xs text-[color:var(--text-muted)] leading-relaxed">
            Sélectionnez un nœud sur le canevas pour éditer ses paramètres, écrire du code AutoLISP / Python / C#, importer des alias .pgp ou inspecter ses données de sortie.
          </p>
        </motion.div>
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
    <aside
      className="w-80 xl:w-96 shrink-0 border-l border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl flex flex-col min-h-0"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onDeselectNode();
        }
      }}
    >
      {/* Inspector title bar with round collapse toggle */}
      <div className="px-4 py-2.5 border-b border-[color:var(--panel-border)] flex items-center justify-between shrink-0">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[color:var(--text-muted)]">
          Inspecteur d'étape
        </span>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Réduire l'inspecteur d'étape"
          className="w-7 h-7 rounded-full grid place-items-center border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] text-[color:var(--text-secondary)] hover:text-violet-500 hover:border-violet-500/50 transition-all"
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
      {/* Node Identity Header */}
      <div className="p-4 border-b border-[color:var(--panel-border)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className={`chip !font-bold ${catMeta.badgeTextClass} !border-current/30`}>
            {catMeta.shortLabel} · {desc.studioTag}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDuplicateNode(node.id)}
              title="Dupliquer"
              className="icon-btn !w-7 !h-7"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              title="Supprimer"
              className="icon-btn danger !w-7 !h-7"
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
          className="field w-full px-3 py-2 text-xs font-bold"
        />

        {/* Segmented Inspector Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
          <button
            type="button"
            onClick={() => setActiveTab('params')}
            className={`tab-pill !justify-center !py-1.5 !text-[11px] ${activeTab === 'params' ? 'active' : ''}`}
          >
            Paramètres
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contract')}
            className={`tab-pill !justify-center !py-1.5 !text-[11px] ${activeTab === 'contract' ? 'active' : ''}`}
          >
            Contrat flux
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('output')}
            className={`tab-pill !justify-center !py-1.5 !text-[11px] ${activeTab === 'output' ? 'active' : ''}`}
          >
            Sortie ({nodeState?.processedCount ?? 0})
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto cad-scroll p-4 space-y-4 text-xs">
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
                <div className="text-[11px] text-[color:var(--text-muted)] font-mono">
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
                <CadColorControl
                  label="Couleur"
                  allowRgb={false}
                  value={
                    cfg.colorIndex === 256
                      ? 'ByLayer'
                      : cfg.colorIndex === 0
                      ? 'ByBlock'
                      : String(cfg.colorIndex ?? 256)
                  }
                  onChange={(c) => {
                    if (c === 'ByLayer') updateConfig({ colorIndex: 256 });
                    else if (c === 'ByBlock') updateConfig({ colorIndex: 0 });
                    else {
                      const idx = parseInt(c, 10);
                      if (!Number.isNaN(idx)) updateConfig({ colorIndex: idx });
                    }
                  }}
                />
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
                <CadColorControl
                  label="Couleur du calque"
                  allowRgb={false}
                  value={String(cfg.colorIndex ?? 4)}
                  onChange={(c) => {
                    const idx = parseInt(c, 10);
                    if (!Number.isNaN(idx)) updateConfig({ colorIndex: idx });
                  }}
                />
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
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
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
                    className="field w-full px-3 py-2 text-xs"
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
                      className="chip !font-mono hover:!border-violet-500/50 hover:!text-violet-600 dark:hover:!text-violet-300"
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
                <div className="panel !rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[color:var(--text-primary)]">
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
                      className="btn btn-ghost !px-2 !py-1 !text-[10px]"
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
                    className="field w-full px-2.5 py-1.5 text-[11px]"
                  />
                  <div className="max-h-28 overflow-y-auto cad-scroll space-y-1">
                    {filteredPgp.map((entry) => (
                      <button
                        key={`${entry.alias}-${entry.command}`}
                        type="button"
                        onClick={() => updateConfig({ command: entry.command })}
                        className="w-full flex items-center justify-between px-2 py-1 rounded text-[11px] hover:bg-violet-500/10 text-left"
                      >
                        <span className="font-mono font-semibold text-violet-600 dark:text-violet-300">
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
                      className="chip !font-mono hover:!border-violet-500/50 hover:!text-violet-600 dark:hover:!text-violet-300"
                    >
                      + {tok}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] flex items-center gap-1">
                      <Code2 className="w-3.5 h-3.5" />
                      Éditeur de code manuel
                    </label>
                    <span className="text-[10px] font-mono text-[color:var(--text-muted)]">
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
                    className="w-full p-3 text-[11px] leading-relaxed font-mono rounded-xl border border-[color:var(--panel-border)] bg-slate-950 text-emerald-300 focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                  />
                </div>

                {/* Optional Inline AI Code Helper */}
                <div className="panel !rounded-xl p-3 space-y-2.5">
                  <div className="text-[11px] font-semibold text-[color:var(--text-secondary)] flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-violet-500" />
                    Assistant code pour cette brique (optionnel)
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={aiScriptPrompt}
                      onChange={(e) => setAiScriptPrompt(e.target.value)}
                      placeholder="Ex. Calculer barycentre et trier par Y…"
                      className="field flex-1 px-2.5 py-1.5 text-[11px]"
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
                      className="btn btn-primary !px-2.5 !py-1 !text-[11px] shrink-0"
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
                <div className="text-[11px] text-[color:var(--text-muted)] font-mono">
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
            <div className="pt-3 border-t border-[color:var(--panel-border)] space-y-3">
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
            <div className="panel !rounded-xl p-3.5 space-y-3">
              <div>
                <div className="text-[11px] font-bold text-[color:var(--text-primary)]">
                  Entrées attendues
                </div>
                <p className="text-[color:var(--text-secondary)] mt-0.5">{desc.flowContract.inputs}</p>
              </div>
              <div>
                <div className="text-[11px] font-bold text-[color:var(--text-primary)]">
                  Opération
                </div>
                <p className="text-[color:var(--text-secondary)] mt-0.5">{desc.flowContract.operation}</p>
              </div>
              <div>
                <div className="text-[11px] font-bold text-[color:var(--text-primary)]">
                  Sorties produites
                </div>
                <p className="text-[color:var(--text-secondary)] mt-0.5">{desc.flowContract.outputs}</p>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                  Conseil terrain
                </div>
                <p className="text-[color:var(--text-secondary)] mt-0.5">{desc.flowContract.tip}</p>
              </div>
            </div>

            {desc.flowContract.recommendedNext.length > 0 && desc.outputs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[color:var(--text-primary)]">
                  Chaîner une brique recommandée
                </div>
                {desc.flowContract.recommendedNext.map((nextType) => {
                  const nextDesc = getNodeDescriptor(nextType);
                  return (
                    <button
                      key={nextType}
                      type="button"
                      onClick={() => onQuickChainNode(node.id, desc.outputs[0].id, nextType)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-[color:var(--panel-border)] hover:border-violet-500/60 hover:bg-violet-500/5 text-left transition-all lift"
                    >
                      <span className="font-semibold text-[color:var(--text-primary)]">
                        {nextDesc.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-violet-600 dark:text-violet-300">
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
              <div className="panel !rounded-xl p-6 text-center text-[color:var(--text-muted)]">
                Exécutez le workflow pour inspecter les données produites par cette brique.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="p-2.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Handles</div>
                    <div className="text-sm font-semibold">{nodeState.output.handles.length}</div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Lignes</div>
                    <div className="text-sm font-semibold">{nodeState.output.summaryRows.length}</div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Durée</div>
                    <div className="text-sm font-semibold">{nodeState.durationMs ?? 0} ms</div>
                  </div>
                </div>

                {nodeState.output.summaryRows.length > 0 && (
                  <div className="overflow-x-auto border border-[color:var(--panel-border)] rounded-xl">
                    <table className="w-full text-[11px] text-left tabular-nums">
                      <thead className="bg-[color:var(--field-bg)] text-[color:var(--text-secondary)]">
                        <tr>
                          {Object.keys(nodeState.output.summaryRows[0]).map((col) => (
                            <th key={col} className="px-2 py-1.5 font-semibold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[color:var(--panel-border)]">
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

                <pre className="p-3 rounded-xl border border-[color:var(--panel-border)] bg-slate-950 text-slate-300 font-mono text-[10px] max-h-60 overflow-auto cad-scroll">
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
      <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
        {label}
      </label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`field w-full px-3 py-2 text-xs ${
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
      <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
        {label}
      </label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="field w-full px-3 py-2 text-xs font-mono tabular-nums"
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
      <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
        {label}
      </label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`field w-full px-3 py-2 text-xs ${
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
      <label className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)] mb-1.5">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="field w-full px-3 py-2 text-xs"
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
    <label className="flex items-center gap-2 text-xs font-medium text-[color:var(--text-primary)] cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        
      />
      <span>{label}</span>
    </label>
  );
}
