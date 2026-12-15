import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  CopyPlus,
  Download,
  FilePlus2,
  FolderOpen,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Sparkles,
  Square,
  Star,
  Sun,
  TerminalSquare,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { WORKFLOW_TEMPLATES } from '../../workflow/templates';
import type { WorkflowDefinition } from '../../workflow/types';

interface WorkflowToolbarProps {
  workflow: WorkflowDefinition;
  savedWorkflows: WorkflowDefinition[];
  activeDrawingName: string;
  showPalette: boolean;
  showPromptBar: boolean;
  showLogsDrawer: boolean;
  dryRun: boolean;
  isRunning: boolean;
  isDark: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePalette: () => void;
  onTogglePromptBar: () => void;
  onToggleLogsDrawer: () => void;
  onToggleTheme: () => void;
  onRenameWorkflow: (name: string) => void;
  onLoadWorkflow: (def: WorkflowDefinition) => void;
  onNewBlankWorkflow: () => void;
  onInsertIntoCanvas: (def: WorkflowDefinition) => void;
  onTogglePinSaved: (id: string) => void;
  onDeleteSaved: (id: string) => void;
  onSaveCurrent: () => void;
  onSaveAsCopy: () => void;
  onImportJson: (ev: React.ChangeEvent<HTMLInputElement>) => void;
  onExportJson: () => void;
  onSetDryRun: (dryRun: boolean) => void;
  onRunPipeline: () => void;
  onStopPipeline: () => void;
}

export const WorkflowToolbar: React.FC<WorkflowToolbarProps> = ({
  workflow,
  savedWorkflows,
  activeDrawingName,
  showPalette,
  showPromptBar,
  showLogsDrawer,
  dryRun,
  isRunning,
  isDark,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  onTogglePalette,
  onTogglePromptBar,
  onToggleLogsDrawer,
  onToggleTheme,
  onRenameWorkflow,
  onLoadWorkflow,
  onNewBlankWorkflow,
  onInsertIntoCanvas,
  onTogglePinSaved,
  onDeleteSaved,
  onSaveCurrent,
  onSaveAsCopy,
  onImportJson,
  onExportJson,
  onSetDryRun,
  onRunPipeline,
  onStopPipeline,
}) => {
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const templateMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (templateMenuRef.current && !templateMenuRef.current.contains(e.target as Node)) {
        setShowTemplateMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const query = menuSearch.trim().toLowerCase();
  const filteredSaved = savedWorkflows
    .filter(
      (w) =>
        !query ||
        w.name.toLowerCase().includes(query) ||
        w.description.toLowerCase().includes(query)
    )
    .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));

  const filteredTemplates = WORKFLOW_TEMPLATES.filter(
    (t) =>
      !query ||
      t.name.toLowerCase().includes(query) ||
      (t.category || '').toLowerCase().includes(query) ||
      t.description.toLowerCase().includes(query)
  );

  return (
    <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl">
      {/* Left: Catalog toggle + Name + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <motion.button
          type="button"
          onClick={onTogglePalette}
          whileTap={{ scale: 0.95 }}
          title={showPalette ? 'Masquer le catalogue de briques' : 'Afficher le catalogue de briques'}
          className={`btn !px-2.5 !py-1.5 !text-xs ${showPalette ? 'btn-soft' : 'btn-ghost'}`}
        >
          {showPalette ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
          <span>Briques</span>
        </motion.button>

        <input
          type="text"
          value={workflow.name}
          onChange={(e) => onRenameWorkflow(e.target.value)}
          aria-label="Nom du workflow"
          className="field w-48 sm:w-64 px-3 py-1.5 text-xs font-semibold truncate"
        />

        <div className="flex items-center panel !rounded-lg overflow-hidden shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title={undoLabel ? `Annuler : ${undoLabel}` : 'Annuler (Ctrl+Z)'}
            className="p-1.5 text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] hover:bg-[color:var(--field-bg)] transition-colors disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[color:var(--panel-border)]" />
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title={redoLabel ? `Rétablir : ${redoLabel}` : 'Rétablir (Ctrl+Y)'}
            className="p-1.5 text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] hover:bg-[color:var(--field-bg)] transition-colors disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-[color:var(--text-muted)] truncate max-w-[220px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 anim-pulse-dot" />
          {activeDrawingName} · {workflow.nodes.length} nœuds
        </span>
      </div>

      {/* Center: Templates, Save, Import/Export */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="relative" ref={templateMenuRef}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowTemplateMenu((v) => !v)}
            className={`btn !px-2.5 !py-1.5 !text-xs ${showTemplateMenu ? 'btn-soft' : 'btn-ghost'}`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Modèles & Pipelines</span>
            <ChevronDown className={`w-3.5 h-3.5 opacity-70 transition-transform ${showTemplateMenu ? 'rotate-180' : ''}`} />
          </motion.button>

          <AnimatePresence>
          {showTemplateMenu && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="absolute left-0 mt-2 w-80 sm:w-96 z-50 panel !rounded-2xl overflow-hidden !bg-[color:var(--panel-bg-solid)]"
            >
              <div className="p-2.5 border-b border-[color:var(--panel-border)] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-[color:var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Rechercher un modèle ou pipeline…"
                  className="field w-full !border-0 !bg-transparent !shadow-none px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    onNewBlankWorkflow();
                    setShowTemplateMenu(false);
                  }}
                  className="btn btn-primary !px-2.5 !py-1 !text-[11px] whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="w-3 h-3" />
                  Vierge
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto cad-scroll divide-y divide-[color:var(--panel-border)]">
                {filteredSaved.length > 0 && (
                  <div className="p-2">
                    <div className="px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">
                      Mes workflows sauvegardés ({filteredSaved.length})
                    </div>
                    {filteredSaved.map((item) => (
                      <motion.div
                        key={item.id}
                        layout
                        className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[color:var(--field-bg)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onLoadWorkflow(item);
                            setShowTemplateMenu(false);
                          }}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-xs font-semibold text-[color:var(--text-primary)] truncate">
                            {item.isPinned && <span className="text-amber-500 mr-1">★</span>}
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[color:var(--text-muted)] truncate">
                            {item.nodes.length} briques · {item.edges.length} liens
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              onInsertIntoCanvas(item);
                              setShowTemplateMenu(false);
                            }}
                            title="Insérer dans le graphe courant"
                            className="icon-btn !w-6 !h-6 !rounded-md hover:!text-violet-500"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePinSaved(item.id)}
                            title="Épingler"
                            className={`icon-btn !w-6 !h-6 !rounded-md ${item.isPinned ? 'text-amber-500' : ''}`}
                          >
                            <Star className="w-3.5 h-3.5" fill={item.isPinned ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSaved(item.id)}
                            title="Supprimer"
                            className="icon-btn danger !w-6 !h-6 !rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}

                <div className="p-2">
                  <div className="px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">
                    Modèles & Snippets KJL ({filteredTemplates.length})
                  </div>
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-[color:var(--field-bg)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadWorkflow(tpl);
                          setShowTemplateMenu(false);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-semibold text-[color:var(--text-primary)] truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-[color:var(--text-muted)] truncate">
                          {tpl.category} · {tpl.nodes.length} briques
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertIntoCanvas(tpl);
                          setShowTemplateMenu(false);
                        }}
                        title="Insérer ce snippet dans le graphe courant"
                        className="btn btn-soft !px-2.5 !py-1 !text-[11px] shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        Insérer
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={onSaveCurrent}
          title="Sauvegarder dans le navigateur"
          className="btn btn-ghost !px-2.5 !py-1.5 !text-xs"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sauvegarder</span>
        </button>

        <button
          type="button"
          onClick={onSaveAsCopy}
          title="Dupliquer / Sauvegarder sous…"
          className="icon-btn"
        >
          <CopyPlus className="w-3.5 h-3.5" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.kjlflow.json"
          onChange={onImportJson}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Importer un fichier .kjlflow.json"
          className="icon-btn"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onExportJson}
          title="Exporter en .kjlflow.json"
          className="icon-btn"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Mode switch + Integrated NLP tool + Debugger + Run */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center p-1 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
          <button
            type="button"
            onClick={() => onSetDryRun(true)}
            className={`tab-pill !px-3 !py-1 !text-[11px] ${
              dryRun ? 'active !bg-gradient-to-r !from-sky-500 !to-cyan-500 !shadow-sky-500/40' : ''
            }`}
          >
            Simulation
          </button>
          <button
            type="button"
            onClick={() => onSetDryRun(false)}
            className={`tab-pill !px-3 !py-1 !text-[11px] ${
              !dryRun ? 'active !bg-gradient-to-r !from-amber-500 !to-orange-500 !shadow-amber-500/40' : ''
            }`}
          >
            AutoCAD Réel
          </button>
        </div>

        <button
          type="button"
          onClick={onTogglePromptBar}
          title="Outil NLP intégré pour générer ou chaîner des briques"
          className={`btn !px-2.5 !py-1.5 !text-xs ${showPromptBar ? 'btn-soft' : 'btn-ghost'}`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Outil NLP</span>
        </button>

        <button
          type="button"
          onClick={onToggleLogsDrawer}
          title="Journal d'exécution, données XYZ & annulation"
          className={`btn !px-2.5 !py-1.5 !text-xs ${showLogsDrawer ? 'btn-soft' : 'btn-ghost'}`}
        >
          <TerminalSquare className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Débogueur</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Passer en mode clair (Papier DAO)' : 'Passer en mode sombre (Graphite)'}
          className="icon-btn"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {isRunning ? (
          <motion.button
            type="button"
            onClick={onStopPipeline}
            whileTap={{ scale: 0.95 }}
            className="btn btn-danger !px-3.5 !py-1.5 !text-xs relative overflow-hidden"
          >
            <span className="absolute inset-0 bg-white/10 animate-pulse" />
            <Square className="relative w-3.5 h-3.5" />
            <span className="relative">Arrêter</span>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            onClick={onRunPipeline}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="btn btn-primary !px-3.5 !py-1.5 !text-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Exécuter</span>
          </motion.button>
        )}
      </div>
    </div>
  );
};
