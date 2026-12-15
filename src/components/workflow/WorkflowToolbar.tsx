import React, { useEffect, useRef, useState } from 'react';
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
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121720]">
      {/* Left: Catalog toggle + Name + Undo/Redo */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onTogglePalette}
          title={showPalette ? 'Masquer le catalogue de briques' : 'Afficher le catalogue de briques'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showPalette ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
          <span>Briques</span>
        </button>

        <input
          type="text"
          value={workflow.name}
          onChange={(e) => onRenameWorkflow(e.target.value)}
          aria-label="Nom du workflow"
          className="w-48 sm:w-64 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 truncate"
        />

        <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title={undoLabel ? `Annuler : ${undoLabel}` : 'Annuler (Ctrl+Z)'}
            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title={redoLabel ? `Rétablir : ${redoLabel}` : 'Rétablir (Ctrl+Y)'}
            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="hidden xl:inline-block text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
          {activeDrawingName} · {workflow.nodes.length} nœuds
        </span>
      </div>

      {/* Center: Templates, Save, Import/Export */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="relative" ref={templateMenuRef}>
          <button
            type="button"
            onClick={() => setShowTemplateMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Modèles & Pipelines</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {showTemplateMenu && (
            <div className="absolute left-0 mt-1.5 w-80 sm:w-96 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
              <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Rechercher un modèle ou pipeline…"
                  className="w-full text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    onNewBlankWorkflow();
                    setShowTemplateMenu(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="w-3 h-3" />
                  Vierge
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto cad-scroll divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSaved.length > 0 && (
                  <div className="p-2">
                    <div className="px-1.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Mes workflows sauvegardés ({filteredSaved.length})
                    </div>
                    {filteredSaved.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800/70"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onLoadWorkflow(item);
                            setShowTemplateMenu(false);
                          }}
                          className="text-left min-w-0 flex-1"
                        >
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.nodes.length} briques · {item.edges.length} liens
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onInsertIntoCanvas(item);
                              setShowTemplateMenu(false);
                            }}
                            title="Insérer dans le graphe courant"
                            className="p-1 text-slate-500 hover:text-blue-500 rounded"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePinSaved(item.id)}
                            title="Épingler"
                            className={`p-1 rounded ${
                              item.isPinned ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" fill={item.isPinned ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSaved(item.id)}
                            title="Supprimer"
                            className="p-1 text-slate-400 hover:text-red-500 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-2">
                  <div className="px-1.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Modèles & Snippets KJL ({filteredTemplates.length})
                  </div>
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 px-2 py-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadWorkflow(tpl);
                          setShowTemplateMenu(false);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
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
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        Insérer
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSaveCurrent}
          title="Sauvegarder dans le navigateur"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sauvegarder</span>
        </button>

        <button
          type="button"
          onClick={onSaveAsCopy}
          title="Dupliquer / Sauvegarder sous…"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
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
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onExportJson}
          title="Exporter en .kjlflow.json"
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Mode switch + Integrated NLP tool + Debugger + Run */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onSetDryRun(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              dryRun
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Simulation
          </button>
          <button
            type="button"
            onClick={() => onSetDryRun(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              !dryRun
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            AutoCAD Réel
          </button>
        </div>

        <button
          type="button"
          onClick={onTogglePromptBar}
          title="Outil NLP intégré pour générer ou chaîner des briques"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
            showPromptBar
              ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Outil NLP</span>
        </button>

        <button
          type="button"
          onClick={onToggleLogsDrawer}
          title="Journal d'exécution, données XYZ & annulation"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
            showLogsDrawer
              ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <TerminalSquare className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Débogueur</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? 'Passer en mode clair (Papier DAO)' : 'Passer en mode sombre (Graphite)'}
          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {isRunning ? (
          <button
            type="button"
            onClick={onStopPipeline}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Arrêter</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunPipeline}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Exécuter</span>
          </button>
        )}
      </div>
    </div>
  );
};
