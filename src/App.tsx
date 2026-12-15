import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Command, PauseCircle, Play, Square, X } from 'lucide-react';
import { BridgeSdkView } from './components/bridge/BridgeSdkView';
import { GlobalNlpAssistant } from './components/nlp/GlobalNlpAssistant';
import { NlpStudioView } from './components/nlp/NlpStudioView';
import { DomainStudiosView } from './components/studios/DomainStudiosView';
import { WorkflowGraphCanvas } from './components/workflow/WorkflowGraphCanvas';
import { WorkflowInspector } from './components/workflow/WorkflowInspector';
import { WorkflowLogsDrawer } from './components/workflow/WorkflowLogsDrawer';
import { WorkflowNodePalette } from './components/workflow/WorkflowNodePalette';
import { WorkflowPromptBar } from './components/workflow/WorkflowPromptBar';
import { WorkflowToolbar } from './components/workflow/WorkflowToolbar';
import type { NlpInterpretProposal, NlpStoreState } from './nlp/types';
import { runWorkflowPipeline } from './workflow/executionEngine';
import {
  autoLayoutWorkflow,
  createNodeFromType,
  mergeSnippetIntoWorkflow,
  uid,
} from './workflow/graphUtils';
import type { NlpParseResult } from './workflow/localPromptParser';
import { SIMULATED_DRAWING_NAME } from './workflow/mockDrawingContext';
import { DEFAULT_PGP_ALIASES, getNodeDescriptor } from './workflow/nodeRegistry';
import { WORKFLOW_TEMPLATES } from './workflow/templates';
import type {
  BridgeConfig,
  BridgeProbeResult,
  LearnedNlpRule,
  NodeExecutionState,
  PgpAliasEntry,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowLogEntry,
  WorkflowNode,
  WorkflowNodeType,
  WorkflowRevertRecord,
} from './workflow/types';

const STORAGE_SAVED_KEY = 'kjl_workflows_saved_v1';
const STORAGE_RULES_KEY = 'kjl_workflows_nlp_rules_v1';
const STORAGE_PGP_KEY = 'kjl_workflows_pgp_aliases_v1';
const STORAGE_BRIDGE_KEY = 'kjl_workflows_bridge_cfg_v1';

type WorkspaceTab = 'workflows' | 'studios' | 'nlp' | 'bridge';

interface HistoryEntry {
  label: string;
  workflow: WorkflowDefinition;
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workflows');
  const [isDark, setIsDark] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark');
  });

  // Core Workflow State + Undo/Redo History
  const [workflow, setWorkflow] = useState<WorkflowDefinition>(() =>
    JSON.parse(JSON.stringify(WORKFLOW_TEMPLATES[0]))
  );
  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    WORKFLOW_TEMPLATES[0].nodes[0]?.id ?? null
  );

  // Saved workflows, PGP, NLP rules, Bridge config
  const [savedWorkflows, setSavedWorkflows] = useState<WorkflowDefinition[]>(() =>
    loadJsonStorage(STORAGE_SAVED_KEY, [])
  );
  const [learnedRules, setLearnedRules] = useState<LearnedNlpRule[]>(() =>
    loadJsonStorage(STORAGE_RULES_KEY, [])
  );
  const [pgpAliases, setPgpAliases] = useState<PgpAliasEntry[]>(() =>
    loadJsonStorage(STORAGE_PGP_KEY, DEFAULT_PGP_ALIASES)
  );
  const [bridgeConfig, setBridgeConfig] = useState<BridgeConfig>(() =>
    loadJsonStorage(STORAGE_BRIDGE_KEY, {
      hostUrl: 'http://127.0.0.1:5055',
      targetAutoCadVersion: '2025-2026',
      authToken: '',
    })
  );
  const [probeResult, setProbeResult] = useState<BridgeProbeResult | null>(null);
  const [probingBridge, setProbingBridge] = useState(false);

  // Studio UI Panels
  const [showPalette, setShowPalette] = useState(true);
  const [showPromptBar, setShowPromptBar] = useState(false);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);
  const [dryRun, setDryRun] = useState(true);

  // Integrated KJL NLP Studio State
  const [nlpState, setNlpState] = useState<NlpStoreState | null>(null);
  const [loadingNlp, setLoadingNlp] = useState(false);
  const [showGlobalNlp, setShowGlobalNlp] = useState(false);

  // Execution State
  const [isRunning, setIsRunning] = useState(false);
  const [nodeStates, setNodeStates] = useState<Record<string, NodeExecutionState>>({});
  const [logs, setLogs] = useState<WorkflowLogEntry[]>([]);
  const [revertRecords, setRevertRecords] = useState<WorkflowRevertRecord[]>([]);
  const [latestExport, setLatestExport] = useState<{
    fileName: string;
    format: 'xlsx' | 'csv';
    rows: Array<Record<string, any>>;
  } | null>(null);

  const [pendingPause, setPendingPause] = useState<{
    node: WorkflowNode;
    count: number;
    resolve: (approved: boolean) => void;
  } | null>(null);

  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(
    null
  );

  const abortRef = useRef<AbortController | null>(null);
  const dragInitialSnapshotRef = useRef<WorkflowDefinition | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  }, []);

  const fetchNlpState = useCallback(async () => {
    setLoadingNlp(true);
    try {
      const resp = await fetch('/api/nlp/state');
      if (resp.ok) {
        const data = (await resp.json()) as NlpStoreState;
        setNlpState(data);
      }
    } catch {
      // Ignore transient load failures
    } finally {
      setLoadingNlp(false);
    }
  }, []);

  useEffect(() => {
    void fetchNlpState();
  }, [fetchNlpState]);

  // Theme sync
  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  }, []);

  // Persist local collections
  useEffect(() => {
    localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedWorkflows));
  }, [savedWorkflows]);
  useEffect(() => {
    localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(learnedRules));
  }, [learnedRules]);
  useEffect(() => {
    localStorage.setItem(STORAGE_PGP_KEY, JSON.stringify(pgpAliases));
  }, [pgpAliases]);
  useEffect(() => {
    localStorage.setItem(STORAGE_BRIDGE_KEY, JSON.stringify(bridgeConfig));
  }, [bridgeConfig]);

  // History helper
  const commitWorkflowChange = useCallback(
    (label: string, mutator: (curr: WorkflowDefinition) => WorkflowDefinition) => {
      setWorkflow((curr) => {
        const next = mutator(curr);
        if (next === curr) return curr;
        setUndoStack((u) => [...u.slice(-29), { label, workflow: curr }]);
        setRedoStack([]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setWorkflow((curr) => {
        setRedoStack((r) => [...r, { label: last.label, workflow: curr }]);
        return last.workflow;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setWorkflow((curr) => {
        setUndoStack((u) => [...u, { label: next.label, workflow: curr }]);
        return next.workflow;
      });
      return r.slice(0, -1);
    });
  }, []);

  // Keyboard Ctrl+Z / Ctrl+Y / Ctrl+K (Global NLP Command)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowGlobalNlp((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo]);

  // Node & Edge operations
  const handleMoveNode = useCallback(
    (nodeId: string, x: number, y: number, commit = false) => {
      setWorkflow((curr) => {
        if (!dragInitialSnapshotRef.current && !commit) {
          dragInitialSnapshotRef.current = curr;
        }
        const updated: WorkflowDefinition = {
          ...curr,
          nodes: curr.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
        };
        if (commit && dragInitialSnapshotRef.current) {
          const prev = dragInitialSnapshotRef.current;
          dragInitialSnapshotRef.current = null;
          setUndoStack((u) => [...u.slice(-29), { label: 'Déplacer nœud', workflow: prev }]);
          setRedoStack([]);
        }
        return updated;
      });
    },
    []
  );

  const handleConnectPorts = useCallback(
    (sourceId: string, sourcePort: 'out' | 'true' | 'false', targetId: string) => {
      commitWorkflowChange('Connecter briques', (curr) => {
        const exists = curr.edges.some(
          (e) => e.source === sourceId && e.sourcePort === sourcePort && e.target === targetId
        );
        if (exists) return curr;
        const newEdge: WorkflowEdge = {
          id: uid('e'),
          source: sourceId,
          sourcePort,
          target: targetId,
          targetPort: 'in',
        };
        return {
          ...curr,
          edges: [...curr.edges, newEdge],
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [commitWorkflowChange]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      commitWorkflowChange('Supprimer lien', (curr) => ({
        ...curr,
        edges: curr.edges.filter((e) => e.id !== edgeId),
        updatedAt: new Date().toISOString(),
      }));
    },
    [commitWorkflowChange]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitWorkflowChange('Supprimer brique', (curr) => ({
        ...curr,
        nodes: curr.nodes.filter((n) => n.id !== nodeId),
        edges: curr.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        updatedAt: new Date().toISOString(),
      }));
      setSelectedNodeId((sel) => (sel === nodeId ? null : sel));
    },
    [commitWorkflowChange]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const target = workflow.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const copy: WorkflowNode = {
        ...JSON.parse(JSON.stringify(target)),
        id: uid('n'),
        label: `${target.label} (copie)`,
        x: target.x + 40,
        y: target.y + 40,
      };
      commitWorkflowChange('Dupliquer brique', (curr) => ({
        ...curr,
        nodes: [...curr.nodes, copy],
      }));
      setSelectedNodeId(copy.id);
    },
    [workflow.nodes, commitWorkflowChange]
  );

  const handleToggleDisableNode = useCallback(
    (nodeId: string) => {
      commitWorkflowChange('Activer/Désactiver brique', (curr) => ({
        ...curr,
        nodes: curr.nodes.map((n) => (n.id === nodeId ? { ...n, disabled: !n.disabled } : n)),
      }));
    },
    [commitWorkflowChange]
  );

  const handleAddNodeAt = useCallback(
    (type: WorkflowNodeType, x: number, y: number, customLabel?: string, configOverride?: Record<string, any>) => {
      const newNode = createNodeFromType(type, x, y, customLabel, configOverride);
      commitWorkflowChange(`Ajouter ${newNode.label}`, (curr) => ({
        ...curr,
        nodes: [...curr.nodes, newNode],
        updatedAt: new Date().toISOString(),
      }));
      setSelectedNodeId(newNode.id);
    },
    [commitWorkflowChange]
  );

  const handleQuickChainNode = useCallback(
    (sourceId: string, sourcePort: 'out' | 'true' | 'false', targetType: WorkflowNodeType) => {
      const src = workflow.nodes.find((n) => n.id === sourceId);
      if (!src) return;
      const newNode = createNodeFromType(
        targetType,
        src.x + 320,
        sourcePort === 'false' ? src.y + 160 : src.y
      );
      const newEdge: WorkflowEdge = {
        id: uid('e'),
        source: sourceId,
        sourcePort,
        target: newNode.id,
        targetPort: 'in',
      };
      commitWorkflowChange(`Chaîner ${newNode.label}`, (curr) => ({
        ...curr,
        nodes: [...curr.nodes, newNode],
        edges: [...curr.edges, newEdge],
        updatedAt: new Date().toISOString(),
      }));
      setSelectedNodeId(newNode.id);
    },
    [workflow.nodes, commitWorkflowChange]
  );

  // Apply NLP result onto canvas
  const handleApplyNlpResult = useCallback(
    (result: NlpParseResult, mode: 'replace' | 'append') => {
      const newNodes: WorkflowNode[] = [];
      const newEdges: WorkflowEdge[] = [];
      const baseX = mode === 'append' && workflow.nodes.length > 0 ? 60 : 60;
      const baseY =
        mode === 'append' && workflow.nodes.length > 0
          ? Math.max(...workflow.nodes.map((n) => n.y)) + 210
          : 120;

      result.steps.forEach((step, idx) => {
        const node = createNodeFromType(
          step.nodeType,
          baseX + idx * 310,
          baseY,
          step.label,
          step.config
        );
        newNodes.push(node);
        if (
          typeof step.connectFromStepIndex === 'number' &&
          newNodes[step.connectFromStepIndex]
        ) {
          newEdges.push({
            id: uid('e'),
            source: newNodes[step.connectFromStepIndex].id,
            sourcePort: step.sourcePort || 'out',
            target: node.id,
            targetPort: 'in',
          });
        }
      });

      commitWorkflowChange('Appliquer pipeline NLP', (curr) => {
        if (mode === 'replace') {
          return {
            ...curr,
            name: result.workflowName || curr.name,
            nodes: newNodes,
            edges: newEdges,
            generatedFromPrompt: result.summary,
            updatedAt: new Date().toISOString(),
          };
        }
        return {
          ...curr,
          nodes: [...curr.nodes, ...newNodes],
          edges: [...curr.edges, ...newEdges],
          updatedAt: new Date().toISOString(),
        };
      });

      if (newNodes[0]) setSelectedNodeId(newNodes[0].id);
      notify(`${newNodes.length} brique(s) ajoutée(s) au graphe.`, 'success');
    },
    [workflow.nodes, commitWorkflowChange, notify]
  );

  // Pipeline Save / Load / Import / Export
  const handleSaveCurrent = useCallback(() => {
    const updated: WorkflowDefinition = {
      ...workflow,
      isTemplate: false,
      updatedAt: new Date().toISOString(),
    };
    setWorkflow(updated);
    setSavedWorkflows((prev) => {
      const exists = prev.some((w) => w.id === updated.id);
      return exists ? prev.map((w) => (w.id === updated.id ? updated : w)) : [updated, ...prev];
    });
    notify(`Workflow « ${updated.name} » sauvegardé.`, 'success');
  }, [workflow, notify]);

  const handleSaveAsCopy = useCallback(() => {
    const copy: WorkflowDefinition = {
      ...JSON.parse(JSON.stringify(workflow)),
      id: uid('wf'),
      name: `${workflow.name} (copie)`,
      isTemplate: false,
      updatedAt: new Date().toISOString(),
    };
    setWorkflow(copy);
    setSavedWorkflows((prev) => [copy, ...prev]);
    notify(`Nouvelle copie « ${copy.name} » créée.`, 'success');
  }, [workflow, notify]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workflow.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.kjlflow.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Fichier .kjlflow.json exporté.', 'success');
  }, [workflow, notify]);

  const handleImportJson = useCallback(
    async (ev: React.ChangeEvent<HTMLInputElement>) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as WorkflowDefinition;
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error('Format .kjlflow.json invalide');
        }
        setWorkflow(parsed);
        setNodeStates({});
        setSelectedNodeId(parsed.nodes[0]?.id ?? null);
        notify(`Workflow « ${parsed.name || file.name} » importé.`, 'success');
      } catch (err: any) {
        notify(err?.message || 'Erreur lecture JSON.', 'error');
      } finally {
        ev.target.value = '';
      }
    },
    [notify]
  );

  // Run Pipeline
  const handleRunPipeline = useCallback(async () => {
    if (workflow.nodes.length === 0) {
      notify('Ajoutez au moins une brique sur le canevas avant exécution.', 'error');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setShowLogsDrawer(true);
    setNodeStates({});
    setRevertRecords([]);
    setLatestExport(null);

    try {
      await runWorkflowPipeline(workflow, {
        dryRun,
        bridgeConfig,
        signal: controller.signal,
        onNodeState: (nodeId, state) => {
          setNodeStates((prev) => ({ ...prev, [nodeId]: state }));
        },
        onLog: (entry) => {
          setLogs((prev) => [entry, ...prev].slice(0, 300));
        },
        onRevertRecord: (rec) => {
          setRevertRecords((prev) => [rec, ...prev]);
        },
        onExcelReady: (exp) => {
          setLatestExport({ fileName: exp.fileName, format: exp.format, rows: exp.rows });
        },
        onPauseForConfirmation: (node, payload) => {
          return new Promise<boolean>((resolve) => {
            setPendingPause({
              node,
              count: payload.count,
              resolve: (approved) => {
                setPendingPause(null);
                resolve(approved);
              },
            });
          });
        },
      });
    } finally {
      setIsRunning(false);
      setPendingPause(null);
      abortRef.current = null;
    }
  }, [workflow, dryRun, bridgeConfig, notify]);

  const handleStopPipeline = useCallback(() => {
    abortRef.current?.abort();
    pendingPause?.resolve(false);
    setIsRunning(false);
    notify('Exécution interrompue.', 'info');
  }, [pendingPause, notify]);

  // Probe AutoCAD Bridge
  const handleProbeBridge = useCallback(
    async (autoScanPorts = false) => {
      setProbingBridge(true);
      try {
        const resp = await fetch('/api/bridge/probe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...bridgeConfig, autoScanPorts }),
        });
        const data = (await resp.json()) as BridgeProbeResult;
        setProbeResult(data);
        if (data.connected && data.hostUrl && data.hostUrl !== bridgeConfig.hostUrl) {
          setBridgeConfig((curr) => ({ ...curr, hostUrl: data.hostUrl }));
          notify(`Bridge détecté sur ${data.hostUrl}.`, 'success');
        }
      } catch {
        setProbeResult({
          connected: false,
          hostUrl: bridgeConfig.hostUrl,
          checkedAt: new Date().toISOString(),
          error: 'Erreur réseau lors du test Bridge.',
        });
      } finally {
        setProbingBridge(false);
      }
    },
    [bridgeConfig, notify]
  );

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Brand wordmark — Concise Nav Links — 1 Primary Action */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-8 px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131B]">
        <a
          href="#workflows"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('workflows');
          }}
          className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 font-display"
        >
          KJL Workflows Studio
        </a>

        <nav className="flex items-center gap-6 text-xs sm:text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('workflows')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'workflows'
                ? 'border-blue-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Workflows Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('studios')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'studios'
                ? 'border-blue-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Studios Métier
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('nlp')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'nlp'
                ? 'border-blue-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            NLP Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bridge')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'bridge'
                ? 'border-blue-500 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Bridge & SDK
          </button>
        </nav>

        <div className="shrink-0">
          {activeTab === 'workflows' ? (
            isRunning ? (
              <button
                type="button"
                onClick={handleStopPipeline}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-500 text-white whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5" />
                Arrêter
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRunPipeline}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Exécuter le flux
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('workflows')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white whitespace-nowrap shrink-0"
            >
              Ouvrir le studio
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      {activeTab === 'workflows' && (
        <div className="flex-1 flex flex-col min-h-0">
          <WorkflowToolbar
            workflow={workflow}
            savedWorkflows={savedWorkflows}
            activeDrawingName={
              probeResult?.connected && probeResult.activeDocument
                ? probeResult.activeDocument
                : SIMULATED_DRAWING_NAME
            }
            showPalette={showPalette}
            showPromptBar={showPromptBar}
            showLogsDrawer={showLogsDrawer}
            dryRun={dryRun}
            isRunning={isRunning}
            isDark={isDark}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            undoLabel={undoStack[undoStack.length - 1]?.label}
            redoLabel={redoStack[redoStack.length - 1]?.label}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onTogglePalette={() => setShowPalette((v) => !v)}
            onTogglePromptBar={() => setShowPromptBar((v) => !v)}
            onToggleLogsDrawer={() => setShowLogsDrawer((v) => !v)}
            onToggleTheme={toggleTheme}
            onRenameWorkflow={(name) =>
              setWorkflow((curr) => ({ ...curr, name, updatedAt: new Date().toISOString() }))
            }
            onLoadWorkflow={(def) => {
              const cloned = JSON.parse(JSON.stringify(def)) as WorkflowDefinition;
              commitWorkflowChange(`Charger ${cloned.name}`, () => cloned);
              setNodeStates({});
              setSelectedNodeId(cloned.nodes[0]?.id ?? null);
            }}
            onNewBlankWorkflow={() => {
              const blank: WorkflowDefinition = {
                id: uid('wf'),
                name: 'Nouveau Workflow AutoCAD',
                description: '',
                routingMode: 'bezier',
                nodes: [],
                edges: [],
                updatedAt: new Date().toISOString(),
              };
              commitWorkflowChange('Nouveau graphe vierge', () => blank);
              setNodeStates({});
              setSelectedNodeId(null);
            }}
            onInsertIntoCanvas={(snippet) => {
              commitWorkflowChange(`Insérer « ${snippet.name} »`, (curr) => {
                const { updated, addedNodes } = mergeSnippetIntoWorkflow(curr, snippet);
                if (addedNodes[0]) setSelectedNodeId(addedNodes[0].id);
                return updated;
              });
              notify(`Snippet « ${snippet.name} » inséré dans le graphe.`, 'success');
            }}
            onTogglePinSaved={(id) =>
              setSavedWorkflows((prev) =>
                prev.map((w) => (w.id === id ? { ...w, isPinned: !w.isPinned } : w))
              )
            }
            onDeleteSaved={(id) =>
              setSavedWorkflows((prev) => prev.filter((w) => w.id !== id))
            }
            onSaveCurrent={handleSaveCurrent}
            onSaveAsCopy={handleSaveAsCopy}
            onImportJson={handleImportJson}
            onExportJson={handleExportJson}
            onSetDryRun={setDryRun}
            onRunPipeline={handleRunPipeline}
            onStopPipeline={handleStopPipeline}
          />

          {/* Collapsible Integrated NLP Tool Bar */}
          {showPromptBar && (
            <WorkflowPromptBar
              learnedRules={learnedRules}
              onApplyParsedResult={handleApplyNlpResult}
              onSaveLearnedRule={(rule) => {
                setLearnedRules((prev) => [rule, ...prev]);
                notify(`Règle « ${rule.pattern} » mémorisée.`, 'success');
              }}
              onFeedbackRecorded={fetchNlpState}
              onClose={() => setShowPromptBar(false)}
            />
          )}

          {/* Manual Validation Gate Banner */}
          {pendingPause && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200 text-xs">
              <div className="flex items-center gap-2 font-medium">
                <PauseCircle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  Validation manuelle ({pendingPause.node.label}) :{' '}
                  {pendingPause.node.config.promptMessage || 'Confirmer la suite du pipeline ?'} ·{' '}
                  <strong className="tabular-nums">{pendingPause.count}</strong> objet(s) en flux
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => pendingPause.resolve(false)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-slate-700 text-white hover:bg-slate-600 font-medium"
                >
                  <X className="w-3.5 h-3.5" />
                  Arrêter
                </button>
                <button
                  type="button"
                  onClick={() => pendingPause.resolve(true)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  Valider et continuer
                </button>
              </div>
            </div>
          )}

          {/* Main 3-Pane Visual Programming Workspace */}
          <div className="flex-1 flex min-h-0">
            {showPalette && (
              <WorkflowNodePalette
                onAddNode={(type) => {
                  const offset = (workflow.nodes.length % 5) * 35;
                  handleAddNodeAt(type, 160 + offset, 120 + offset);
                }}
              />
            )}

            <WorkflowGraphCanvas
              workflow={workflow}
              selectedNodeId={selectedNodeId}
              nodeStates={nodeStates}
              isRunning={isRunning}
              onSelectNode={setSelectedNodeId}
              onMoveNode={handleMoveNode}
              onConnectPorts={handleConnectPorts}
              onDeleteEdge={handleDeleteEdge}
              onDeleteNode={handleDeleteNode}
              onDuplicateNode={handleDuplicateNode}
              onToggleDisableNode={handleToggleDisableNode}
              onAddNodeAt={(type, x, y) => handleAddNodeAt(type, x, y)}
              onQuickChainNode={handleQuickChainNode}
              onAutoLayout={() => {
                commitWorkflowChange('Organiser graphe', (curr) => autoLayoutWorkflow(curr));
              }}
              onToggleRoutingMode={() =>
                commitWorkflowChange('Changer style des liens', (curr) => ({
                  ...curr,
                  routingMode: curr.routingMode === 'orthogonal' ? 'bezier' : 'orthogonal',
                }))
              }
            />

            <WorkflowInspector
              node={selectedNode}
              nodeState={selectedNode ? nodeStates[selectedNode.id] : undefined}
              pgpAliases={pgpAliases}
              onImportPgpAliases={(entries) => {
                setPgpAliases((prev) => {
                  const map = new Map(prev.map((p) => [p.alias, p]));
                  entries.forEach((e) => map.set(e.alias, e));
                  return Array.from(map.values());
                });
                notify(`${entries.length} alias .pgp importé(s).`, 'success');
              }}
              onUpdateNode={(nodeId, updater) =>
                commitWorkflowChange('Modifier paramètres brique', (curr) => ({
                  ...curr,
                  nodes: curr.nodes.map((n) => (n.id === nodeId ? updater(n) : n)),
                  updatedAt: new Date().toISOString(),
                }))
              }
              onDeleteNode={handleDeleteNode}
              onDuplicateNode={handleDuplicateNode}
              onQuickChainNode={handleQuickChainNode}
            />
          </div>

          {/* Bottom Execution Debugger & Export Drawer */}
          {showLogsDrawer && (
            <WorkflowLogsDrawer
              logs={logs}
              revertRecords={revertRecords}
              latestExport={latestExport}
              onClearLogs={() => setLogs([])}
              onRevertAll={() => {
                setRevertRecords([]);
                notify(
                  dryRun
                    ? 'Instantanés simulés restaurés (mode Simulation).'
                    : 'Commande de restauration envoyée au Bridge AutoCAD.',
                  'info'
                );
              }}
              onClose={() => setShowLogsDrawer(false)}
            />
          )}
        </div>
      )}

      {activeTab === 'studios' && (
        <DomainStudiosView
          onInjectBrick={(type, label, config) => {
            const x = 140 + (workflow.nodes.length % 4) * 280;
            const y = 140 + Math.floor(workflow.nodes.length / 4) * 180;
            const newNode = createNodeFromType(
              type,
              x,
              y,
              label || getNodeDescriptor(type).label,
              config
            );
            commitWorkflowChange(`Ajouter depuis Studio : ${newNode.label}`, (curr) => ({
              ...curr,
              nodes: [...curr.nodes, newNode],
            }));
            setSelectedNodeId(newNode.id);
            setActiveTab('workflows');
            notify(`Brique « ${newNode.label} » ajoutée au graphe.`, 'success');
          }}
        />
      )}

      {activeTab === 'nlp' && (
        <NlpStudioView
          nlpState={nlpState}
          loading={loadingNlp}
          onRefreshState={fetchNlpState}
          onNotify={notify}
          onApplyProposalToWorkflow={(prop, mode) => {
            handleApplyNlpResult(
              {
                workflowName: prop.intentName,
                summary: prop.summary,
                warnings: prop.warnings,
                steps: prop.steps,
                engine: prop.engine === 'gemini' ? 'gemini' : 'local_deterministic',
              },
              mode
            );
            setActiveTab('workflows');
          }}
        />
      )}

      {activeTab === 'bridge' && (
        <BridgeSdkView
          bridgeConfig={bridgeConfig}
          probeResult={probeResult}
          probing={probingBridge}
          onUpdateConfig={setBridgeConfig}
          onProbeBridge={handleProbeBridge}
        />
      )}

      {/* Discrete Global Transversal Command Launcher (non-canvas views; Ctrl+K active everywhere) */}
      {activeTab !== 'workflows' && (
        <button
          type="button"
          onClick={() => setShowGlobalNlp(true)}
          title="Ouvrir la commande NLP transversale (Ctrl+K)"
          className="fixed bottom-4 right-5 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-[#161B22]/95 text-slate-700 dark:text-slate-200 hover:border-blue-500 text-xs font-medium shadow-md"
        >
          <Command className="w-3.5 h-3.5 text-blue-500" />
          <span>NLP (Ctrl+K)</span>
        </button>
      )}

      {/* Global Transversal Command Assistant Modal */}
      <GlobalNlpAssistant
        open={showGlobalNlp}
        onClose={() => setShowGlobalNlp(false)}
        context={{
          activeTab,
          activeDrawingName:
            probeResult?.connected && probeResult.activeDocument
              ? probeResult.activeDocument
              : SIMULATED_DRAWING_NAME,
          selectedNodeType: selectedNode?.type,
          nodeCount: workflow.nodes.length,
        }}
        onApplyProposal={(prop, mode) => {
          handleApplyNlpResult(
            {
              workflowName: prop.intentName,
              summary: prop.summary,
              warnings: prop.warnings,
              steps: prop.steps,
              engine: prop.engine === 'gemini' ? 'gemini' : 'local_deterministic',
            },
            mode
          );
          setActiveTab('workflows');
        }}
        onFeedbackSubmitted={fetchNlpState}
        onOpenNlpStudio={() => setActiveTab('nlp')}
      />

      {/* Non-intrusive Floating Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-md border text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'bg-red-950 border-red-700 text-red-100'
              : toast.tone === 'success'
              ? 'bg-emerald-950 border-emerald-700 text-emerald-100'
              : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
