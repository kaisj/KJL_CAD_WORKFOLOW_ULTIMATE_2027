import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  History,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { MODULE_LABELS } from '../../nlp/services';
import type {
  NlpInterpretProposal,
  NlpLearningSettings,
  NlpStoreState,
  NlpTargetModule,
} from '../../nlp/types';
import { WORKFLOW_NODE_DESCRIPTORS } from '../../workflow/nodeRegistry';
import type { WorkflowNodeType } from '../../workflow/types';

type NlpSubTab =
  | 'playground'
  | 'intents_entities'
  | 'synonyms_vocab'
  | 'training_feedback'
  | 'evaluation_models'
  | 'history_settings';

interface NlpStudioViewProps {
  nlpState: NlpStoreState | null;
  loading: boolean;
  onRefreshState: () => Promise<void>;
  onApplyProposalToWorkflow: (proposal: NlpInterpretProposal, mode: 'replace' | 'append') => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const SAMPLE_UTTERANCES: Array<{ label: string; utterance: string; module: NlpTargetModule }> = [
  {
    label: 'Calepinage + Excel',
    utterance: 'Calepiner bloc "PT" sur polylignes du calque ELEC_COURANT_FORT tous les 5m et exporter XYZ Excel',
    module: 'workflow_studio',
  },
  {
    label: 'Audit QA/QC ByLayer',
    utterance: 'Auditer la charte graphique QA/QC et nettoyer les doublons overkill',
    module: 'cad_bim_manager',
  },
  {
    label: 'Script Python IN[0]',
    utterance: 'Créer un script Python pour filtrer les entités du calque TOPO_POINTS et exporter en CSV',
    module: 'python_studio',
  },
  {
    label: 'Bridge C# .NET',
    utterance: 'Préparer une transaction C# dotnet dans KJLCadBridge pour inspecter le calque KJL_*',
    module: 'csharp_studio',
  },
];

const SUB_TABS: Array<{ id: NlpSubTab; label: string; icon: React.ReactNode }> = [
  { id: 'playground', label: 'Playground Transversal', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'intents_entities', label: 'Intentions & Entités', icon: <GitBranch className="w-3.5 h-3.5" /> },
  { id: 'synonyms_vocab', label: 'Synonymes & Vocabulaire', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'training_feedback', label: 'Entraînement & Feedback', icon: <ThumbsUp className="w-3.5 h-3.5" /> },
  { id: 'evaluation_models', label: 'Évaluation & Versions', icon: <FlaskConical className="w-3.5 h-3.5" /> },
  { id: 'history_settings', label: 'Historique & Paramètres', icon: <Settings2 className="w-3.5 h-3.5" /> },
];

export const NlpStudioView: React.FC<NlpStudioViewProps> = ({
  nlpState,
  loading,
  onRefreshState,
  onApplyProposalToWorkflow,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<NlpSubTab>('playground');

  // Playground state
  const [utterance, setUtterance] = useState(SAMPLE_UTTERANCES[0].utterance);
  const [contextModule, setContextModule] = useState<NlpTargetModule>('workflow_studio');
  const [interpretMode, setInterpretMode] = useState<'auto' | 'deterministic' | 'gemini'>('auto');
  const [insertSafetyPause, setInsertSafetyPause] = useState(true);
  const [interpreting, setInterpreting] = useState(false);
  const [proposal, setProposal] = useState<NlpInterpretProposal | null>(null);
  const [correctedIntentId, setCorrectedIntentId] = useState('');
  const [correctionNote, setCorrectionNote] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Intents CRUD state
  const [intentSearch, setIntentSearch] = useState('');
  const [newIntentName, setNewIntentName] = useState('');
  const [newIntentModule, setNewIntentModule] = useState<NlpTargetModule>('workflow_studio');
  const [newIntentDesc, setNewIntentDesc] = useState('');
  const [newIntentKeywords, setNewIntentKeywords] = useState('');
  const [newIntentNodes, setNewIntentNodes] = useState<WorkflowNodeType[]>([
    'source_query_entities',
    'output_summary_report',
  ]);

  // Entities CRUD state
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityType, setNewEntityType] = useState<'string' | 'number' | 'enum' | 'handle' | 'command'>('string');
  const [newEntityPattern, setNewEntityPattern] = useState('');
  const [newEntityDesc, setNewEntityDesc] = useState('');

  // Synonyms CRUD state
  const [newSynCanonical, setNewSynCanonical] = useState('');
  const [newSynVariants, setNewSynVariants] = useState('');
  const [newSynDomain, setNewSynDomain] = useState<'autocad' | 'civil3d' | 'python' | 'excel' | 'qaqc' | 'general'>('autocad');

  // Vocab CRUD state
  const [newVocabTerm, setNewVocabTerm] = useState('');
  const [newVocabCategory, setNewVocabCategory] = useState('AutoCAD API');
  const [newVocabDef, setNewVocabDef] = useState('');
  const [newVocabNode, setNewVocabNode] = useState<WorkflowNodeType | ''>('');

  // Eval & Model Publish state
  const [evaluating, setEvaluating] = useState(false);
  const [publishVersion, setPublishVersion] = useState('');
  const [publishNotes, setPublishNotes] = useState('');
  const [publishing, setPublishing] = useState(false);

  const filteredIntents = useMemo(() => {
    if (!nlpState) return [];
    const q = intentSearch.trim().toLowerCase();
    if (!q) return nlpState.NLPIntents;
    return nlpState.NLPIntents.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.keywords.some((k) => k.toLowerCase().includes(q)) ||
        MODULE_LABELS[i.targetModule].toLowerCase().includes(q)
    );
  }, [nlpState, intentSearch]);

  const pendingFeedbackCount = useMemo(
    () => nlpState?.NLPFeedback.filter((f) => f.status === 'pending').length ?? 0,
    [nlpState]
  );

  const latestEval = nlpState?.NLPEvaluationRuns[0] ?? null;

  const handleInterpret = async () => {
    const clean = utterance.trim();
    if (!clean) return;
    setInterpreting(true);
    setFeedbackSent(false);
    try {
      const resp = await fetch('/api/nlp/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: clean,
          mode: interpretMode,
          insertSafetyPause,
          context: {
            activeTab:
              contextModule === 'csharp_studio'
                ? 'bridge'
                : contextModule === 'workflow_studio'
                ? 'workflows'
                : 'studios',
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onNotify(data.error || 'Erreur interprétation NLP.', 'error');
        return;
      }
      setProposal(data as NlpInterpretProposal);
      setCorrectedIntentId((data as NlpInterpretProposal).intentId);
    } catch {
      onNotify('Impossible de contacter le service NLP intégré.', 'error');
    } finally {
      setInterpreting(false);
    }
  };

  const handleRecordFeedback = async (rating: 'positive' | 'negative') => {
    if (!proposal) return;
    try {
      const resp = await fetch('/api/nlp/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: proposal.rawUtterance,
          predictedIntentId: proposal.intentId,
          predictedModule: proposal.targetModule,
          rating,
          correctedIntentId:
            rating === 'negative' && correctedIntentId && correctedIntentId !== proposal.intentId
              ? correctedIntentId
              : undefined,
          correctionNote: rating === 'negative' ? correctionNote : undefined,
        }),
      });
      if (resp.ok) {
        setFeedbackSent(true);
        setCorrectionNote('');
        await onRefreshState();
        onNotify(
          'Feedback enregistré dans la file de révision (non promu automatiquement).',
          'success'
        );
      }
    } catch {
      onNotify('Échec enregistrement feedback.', 'error');
    }
  };

  const handleAddIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIntentName.trim()) return;
    const resp = await fetch('/api/nlp/intents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newIntentName.trim(),
        targetModule: newIntentModule,
        description: newIntentDesc.trim(),
        keywords: newIntentKeywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        compatibleNodes: newIntentNodes,
        enabled: true,
      }),
    });
    if (resp.ok) {
      setNewIntentName('');
      setNewIntentDesc('');
      setNewIntentKeywords('');
      await onRefreshState();
      onNotify('Intention ajoutée au registre NLP.', 'success');
    }
  };

  const handleToggleIntent = async (intent: NlpStoreState['NLPIntents'][number]) => {
    await fetch('/api/nlp/intents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...intent, enabled: !intent.enabled }),
    });
    await onRefreshState();
  };

  const handleDeleteIntent = async (id: string) => {
    await fetch(`/api/nlp/intents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await onRefreshState();
    onNotify('Intention supprimée.', 'info');
  };

  const handleAddEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEntityName.trim() || !newEntityPattern.trim()) return;
    const resp = await fetch('/api/nlp/entities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newEntityName.trim(),
        valueType: newEntityType,
        pattern: newEntityPattern.trim(),
        description: newEntityDesc.trim(),
        examples: [],
      }),
    });
    if (resp.ok) {
      setNewEntityName('');
      setNewEntityPattern('');
      setNewEntityDesc('');
      await onRefreshState();
      onNotify('Extracteur d’entité ajouté.', 'success');
    }
  };

  const handleAddSynonym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSynCanonical.trim()) return;
    const resp = await fetch('/api/nlp/synonyms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        canonical: newSynCanonical.trim(),
        variants: newSynVariants
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        domain: newSynDomain,
      }),
    });
    if (resp.ok) {
      setNewSynCanonical('');
      setNewSynVariants('');
      await onRefreshState();
      onNotify('Groupe de synonymes ajouté.', 'success');
    }
  };

  const handleAddVocabulary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVocabTerm.trim()) return;
    const resp = await fetch('/api/nlp/vocabulary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        term: newVocabTerm.trim(),
        category: newVocabCategory.trim(),
        definition: newVocabDef.trim(),
        mappedNodeType: newVocabNode || undefined,
      }),
    });
    if (resp.ok) {
      setNewVocabTerm('');
      setNewVocabDef('');
      setNewVocabNode('');
      await onRefreshState();
      onNotify('Terme métier ajouté au dictionnaire.', 'success');
    }
  };

  const handlePromoteFeedback = async (id: string) => {
    const resp = await fetch(`/api/nlp/feedback/${encodeURIComponent(id)}/promote`, {
      method: 'POST',
    });
    if (resp.ok) {
      await onRefreshState();
      onNotify('Feedback validé et promu vers NLPTrainingExamples.', 'success');
    }
  };

  const handleDismissFeedback = async (id: string) => {
    const resp = await fetch(`/api/nlp/feedback/${encodeURIComponent(id)}/dismiss`, {
      method: 'POST',
    });
    if (resp.ok) {
      await onRefreshState();
      onNotify('Feedback archivé comme rejeté.', 'info');
    }
  };

  const handleRunEvaluation = async () => {
    setEvaluating(true);
    try {
      const resp = await fetch('/api/nlp/evaluate', { method: 'POST' });
      const data = await resp.json();
      if (resp.ok) {
        await onRefreshState();
        onNotify(
          `Évaluation terminée : ${data.run.passedCases}/${data.run.totalCases} réussis (${data.run.intentAccuracy}%).`,
          'success'
        );
      }
    } finally {
      setEvaluating(false);
    }
  };

  const handlePublishModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      const resp = await fetch('/api/nlp/models/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: publishVersion, notes: publishNotes }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onNotify(data.error || 'Promotion bloquée.', 'error');
        return;
      }
      setPublishVersion('');
      setPublishNotes('');
      await onRefreshState();
      onNotify(`Modèle ${data.activeModelVersion} publié et activé.`, 'success');
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async (versionId: string) => {
    const resp = await fetch(`/api/nlp/models/${encodeURIComponent(versionId)}/rollback`, {
      method: 'POST',
    });
    if (resp.ok) {
      const data = await resp.json();
      await onRefreshState();
      onNotify(`Rollback effectué vers ${data.activeModelVersion}.`, 'info');
    }
  };

  const handleUpdateSettings = async (patch: Partial<NlpLearningSettings>) => {
    if (!nlpState) return;
    const resp = await fetch('/api/nlp/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...nlpState.settings, ...patch }),
    });
    if (resp.ok) {
      await onRefreshState();
      onNotify('Gouvernance NLP mise à jour.', 'success');
    }
  };

  if (loading && !nlpState) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-[#0D1117] text-xs text-[color:var(--text-muted)]">
        Chargement du sous-système KJL NLP Studio…
      </div>
    );
  }

  if (!nlpState) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-[#0D1117] text-xs text-red-500">
        Impossible de charger le dépôt NLP unifié.
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100">
      {/* Unified Header + Metrics Strip */}
      <div className="border-b border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[color:var(--text-primary)]">
              KJL NLP Studio — Couche Intelligente Transversale
            </h2>
            <p className="text-xs text-[color:var(--text-muted)]">
              Module natif unifié sur le registre des 29 briques, le moteur Workflows Studio et le Bridge AutoCAD/Civil 3D.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[color:var(--text-secondary)] tabular-nums">
            <span>
              Modèle actif : <strong className="text-[color:var(--text-primary)]">{nlpState.activeModelVersion}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>
              Intentions : <strong>{nlpState.NLPIntents.length}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>
              Exemples validés : <strong>{nlpState.NLPTrainingExamples.length}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>
              Précision éval. :{' '}
              <strong className={latestEval && latestEval.intentAccuracy >= 80 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                {latestEval ? `${latestEval.intentAccuracy}%` : '—'}
              </strong>
            </span>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="max-w-7xl mx-auto mt-4 flex flex-wrap items-center gap-1.5">
          {SUB_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/30'
                  : 'bg-[color:var(--field-bg)] text-[color:var(--text-secondary)] hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.id === 'training_feedback' && pendingFeedbackCount > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                  {pendingFeedbackCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Workspace Content */}
      <div className="flex-1 overflow-y-auto cad-scroll p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* 1. PLAYGROUND TRANSVERSAL */}
          {subTab === 'playground' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-4">
                <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">
                      Requête en langage naturel
                    </h3>
                    <span className="text-[11px] text-[color:var(--text-muted)] tabular-nums">
                      Modèle {nlpState.activeModelVersion}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[color:var(--text-secondary)]">
                      Contexte applicatif cible
                    </label>
                    <select
                      value={contextModule}
                      onChange={(e) => setContextModule(e.target.value as NlpTargetModule)}
                      className="w-full px-3 py-2 rounded-xl border border-[color:var(--panel-border-strong)] bg-white dark:bg-[#0B0F14] text-xs"
                    >
                      {(Object.keys(MODULE_LABELS) as NlpTargetModule[]).map((mod) => (
                        <option key={mod} value={mod}>
                          {MODULE_LABELS[mod]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[color:var(--text-secondary)]">
                      Instruction métier (FR / EN / Jargon CAO)
                    </label>
                    <textarea
                      rows={4}
                      value={utterance}
                      onChange={(e) => setUtterance(e.target.value)}
                      placeholder="Décrivez l'automatisation AutoCAD, script Python, audit QA/QC ou export Excel..."
                      className="w-full px-3 py-2 rounded-xl border border-[color:var(--panel-border-strong)] bg-white dark:bg-[#0B0F14] text-xs focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1 p-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {(['auto', 'deterministic', 'gemini'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setInterpretMode(m)}
                          className={`px-2 py-1 rounded text-[11px] font-medium ${
                            interpretMode === m
                              ? 'bg-white dark:bg-slate-700 text-[color:var(--text-primary)]'
                              : 'text-[color:var(--text-muted)]'
                          }`}
                        >
                          {m === 'auto' ? 'Auto' : m === 'deterministic' ? 'Local' : 'Gemini'}
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[color:var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={insertSafetyPause}
                        onChange={(e) => setInsertSafetyPause(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-600"
                      />
                      <span>Pause sécurité</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={interpreting || !utterance.trim()}
                    onClick={handleInterpret}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {interpreting ? 'Analyse NLP en cours…' : 'Interpréter et prévisualiser'}
                  </button>

                  <div className="pt-2 border-t border-[color:var(--panel-border)] space-y-1.5">
                    <div className="text-[11px] font-medium text-[color:var(--text-muted)]">Exemples rapides :</div>
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_UTTERANCES.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => {
                            setUtterance(s.utterance);
                            setContextModule(s.module);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                {!proposal ? (
                  <div className="p-8 rounded-lg border border-dashed border-[color:var(--panel-border-strong)] bg-white/60 dark:bg-[#11161F]/60 text-center space-y-2">
                    <Activity className="w-6 h-6 mx-auto text-slate-400" />
                    <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Aperçu de l’interprétation transversale (9 étapes)
                    </div>
                    <p className="text-xs text-[color:var(--text-muted)] max-w-md mx-auto">
                      Lancez une analyse pour inspecter l’intention détectée, la normalisation des synonymes, les entités extraites et le pipeline proposé avant toute exécution.
                    </p>
                  </div>
                ) : (
                  <div className="p-5 panel !rounded-2xl bg-[color:var(--panel-bg)] space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--panel-border)] pb-3">
                      <div>
                        <div className="text-xs text-[color:var(--text-muted)]">
                          Module cible :{' '}
                          <strong className="text-[color:var(--text-primary)]">
                            {MODULE_LABELS[proposal.targetModule]}
                          </strong>{' '}
                          · Moteur : {proposal.engine === 'gemini' ? 'Gemini enrichi' : 'NLP Core local'}
                        </div>
                        <h3 className="text-sm font-bold text-[color:var(--text-primary)] mt-0.5">
                          {proposal.intentName}
                        </h3>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-xs text-[color:var(--text-muted)]">Confiance</div>
                        <div
                          className={`text-base font-bold ${
                            proposal.confidence >= 0.75
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {Math.round(proposal.confidence * 100)}%
                        </div>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <div className="text-[color:var(--text-muted)]">Utterance normalisée (synonymes appliqués) :</div>
                      <div className="p-2 rounded bg-[color:var(--field-bg)] border border-[color:var(--panel-border)] font-mono text-[11px]">
                        {proposal.normalizedUtterance}
                      </div>
                    </div>

                    <div className="text-xs space-y-1.5">
                      <div className="text-[color:var(--text-muted)]">Entités extraites :</div>
                      {Object.keys(proposal.extractedEntities).length === 0 ? (
                        <div className="text-slate-400 italic">Aucune entité explicite détectée (paramètres par défaut du registre).</div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(proposal.extractedEntities).map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-[color:var(--field-bg)] font-mono text-[11px]"
                            >
                              {k}: <strong>{String(v)}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-xs space-y-2">
                      <div className="text-[color:var(--text-muted)]">
                        Pipeline de briques proposé ({proposal.steps.length} étapes) :
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {proposal.steps.map((s, i) => (
                          <React.Fragment key={i}>
                            <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-[color:var(--field-bg)] text-xs">
                              <span className="font-semibold">{i + 1}. {s.label}</span>
                              <span className="ml-1.5 text-[10px] font-mono text-slate-400">{s.nodeType}</span>
                            </div>
                            {i < proposal.steps.length - 1 && (
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    {(proposal.warnings.length > 0 || proposal.validationErrors.length > 0) && (
                      <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                        {proposal.validationErrors.map((e, i) => (
                          <div key={i} className="flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>{e}</span>
                          </div>
                        ))}
                        {proposal.warnings.map((w, i) => (
                          <div key={i} className="flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Explicit Confirmation Dispatch */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[color:var(--panel-border)]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={proposal.validationErrors.length > 0 || proposal.steps.length === 0}
                          onClick={() => onApplyProposalToWorkflow(proposal, 'append')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Chaîner au graphe
                        </button>
                        <button
                          type="button"
                          disabled={proposal.validationErrors.length > 0 || proposal.steps.length === 0}
                          onClick={() => onApplyProposalToWorkflow(proposal, 'replace')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-white text-xs font-semibold disabled:opacity-45"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Confirmer & Ouvrir dans Workflows Studio
                        </button>
                      </div>
                    </div>

                    {/* Feedback Capture Section */}
                    <div className="p-3 rounded border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[color:var(--text-secondary)]">
                          Évaluation opérateur (apprentissage contrôlé) :
                        </span>
                        {feedbackSent ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Feedback enregistré pour validation
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRecordFeedback('positive')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 text-[11px] font-medium"
                            >
                              <ThumbsUp className="w-3 h-3" />
                              Interprétation exacte
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRecordFeedback('negative')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-[11px] font-medium"
                            >
                              <ThumbsDown className="w-3 h-3" />
                              Signaler correction
                            </button>
                          </div>
                        )}
                      </div>
                      {!feedbackSent && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={correctedIntentId}
                            onChange={(e) => setCorrectedIntentId(e.target.value)}
                            className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--panel-bg)] text-[11px]"
                          >
                            {nlpState.NLPIntents.map((i) => (
                              <option key={i.id} value={i.id}>
                                Intention attendue : {i.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={correctionNote}
                            onChange={(e) => setCorrectionNote(e.target.value)}
                            placeholder="Note corrective optionnelle…"
                            className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--panel-bg)] text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. INTENTS & ENTITIES */}
          {subTab === 'intents_entities' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Intents List */}
                <div className="lg:col-span-8 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">
                      Registre des Intentions ({nlpState.NLPIntents.length})
                    </h3>
                    <input
                      type="text"
                      value={intentSearch}
                      onChange={(e) => setIntentSearch(e.target.value)}
                      placeholder="Rechercher intention ou mot-clé…"
                      className="px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs w-60"
                    />
                  </div>
                  <div className="divide-y divide-[color:var(--panel-border)]">
                    {filteredIntents.map((intent) => (
                      <div key={intent.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[color:var(--text-primary)]">
                              {intent.name}
                            </span>
                            <span className="text-[11px] text-[color:var(--text-muted)]">
                              · {MODULE_LABELS[intent.targetModule]}
                            </span>
                          </div>
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {intent.description}
                          </p>
                          <div className="text-[11px] font-mono text-[color:var(--text-muted)] truncate">
                            Mots-clés : {intent.keywords.join(', ') || '—'}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Briques : {intent.compatibleNodes.join(' → ') || '—'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleIntent(intent)}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              intent.enabled
                                ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                                : 'border-[color:var(--panel-border-strong)] text-[color:var(--text-muted)]'
                            }`}
                          >
                            {intent.enabled ? 'Actif' : 'Inactif'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIntent(intent.id)}
                            title="Supprimer intention"
                            className="p-1.5 rounded text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Add Intent Form */}
                <form
                  onSubmit={handleAddIntent}
                  className="lg:col-span-4 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3 h-fit"
                >
                  <h3 className="text-sm font-bold">Nouvelle intention métier</h3>
                  <input
                    type="text"
                    required
                    value={newIntentName}
                    onChange={(e) => setNewIntentName(e.target.value)}
                    placeholder="Nom (ex. Extraction gabarits réseaux)"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <select
                    value={newIntentModule}
                    onChange={(e) => setNewIntentModule(e.target.value as NlpTargetModule)}
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  >
                    {(Object.keys(MODULE_LABELS) as NlpTargetModule[]).map((m) => (
                      <option key={m} value={m}>
                        {MODULE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    value={newIntentDesc}
                    onChange={(e) => setNewIntentDesc(e.target.value)}
                    placeholder="Description fonctionnelle…"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <input
                    type="text"
                    value={newIntentKeywords}
                    onChange={(e) => setNewIntentKeywords(e.target.value)}
                    placeholder="Mots-clés (séparés par virgule)"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-[color:var(--text-muted)]">
                      Briques compatibles (catalogue 29 nœuds) :
                    </div>
                    <div className="max-h-36 overflow-y-auto cad-scroll border border-[color:var(--panel-border)] rounded p-2 space-y-1">
                      {WORKFLOW_NODE_DESCRIPTORS.map((d) => {
                        const checked = newIntentNodes.includes(d.type);
                        return (
                          <label key={d.type} className="flex items-center gap-2 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setNewIntentNodes((prev) =>
                                  e.target.checked
                                    ? [...prev, d.type]
                                    : prev.filter((x) => x !== d.type)
                                )
                              }
                            />
                            <span className="truncate">{d.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold"
                  >
                    Ajouter l’intention
                  </button>
                </form>
              </div>

              {/* Entities Section */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                  <h3 className="text-sm font-bold">
                    Extracteurs d’Entités ({nlpState.NLPEntities.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[color:var(--panel-border)] text-[color:var(--text-muted)]">
                          <th className="py-2 pr-3">Entité</th>
                          <th className="py-2 pr-3">Type</th>
                          <th className="py-2 pr-3">Motif Regex</th>
                          <th className="py-2 pr-3">Description</th>
                          <th className="py-2 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[color:var(--panel-border)]">
                        {nlpState.NLPEntities.map((ent) => (
                          <tr key={ent.id}>
                            <td className="py-2 pr-3 font-mono font-semibold">{ent.name}</td>
                            <td className="py-2 pr-3 text-[color:var(--text-muted)]">{ent.valueType}</td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-violet-600 dark:text-violet-300">
                              {ent.pattern}
                            </td>
                            <td className="py-2 pr-3 text-[color:var(--text-muted)]">{ent.description}</td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/nlp/entities/${encodeURIComponent(ent.id)}`, {
                                    method: 'DELETE',
                                  });
                                  await onRefreshState();
                                }}
                                className="p-1 text-slate-400 hover:text-red-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form
                  onSubmit={handleAddEntity}
                  className="lg:col-span-4 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3 h-fit"
                >
                  <h3 className="text-sm font-bold">Ajouter une entité</h3>
                  <input
                    type="text"
                    required
                    value={newEntityName}
                    onChange={(e) => setNewEntityName(e.target.value)}
                    placeholder="Nom clé (ex. diameterMm)"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs font-mono"
                  />
                  <select
                    value={newEntityType}
                    onChange={(e) => setNewEntityType(e.target.value as any)}
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="enum">enum</option>
                    <option value="handle">handle</option>
                    <option value="command">command</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={newEntityPattern}
                    onChange={(e) => setNewEntityPattern(e.target.value)}
                    placeholder="Regex (ex. DN\s*(\d+))"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={newEntityDesc}
                    onChange={(e) => setNewEntityDesc(e.target.value)}
                    placeholder="Description métier…"
                    className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold"
                  >
                    Ajouter l’entité
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* 3. SYNONYMS & VOCABULARY */}
          {subTab === 'synonyms_vocab' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Synonyms */}
              <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-4">
                <h3 className="text-sm font-bold">
                  Synonymes CAO / Civil 3D ({nlpState.NLPSynonyms.length})
                </h3>
                <form onSubmit={handleAddSynonym} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={newSynCanonical}
                    onChange={(e) => setNewSynCanonical(e.target.value)}
                    placeholder="Terme canonique"
                    className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <input
                    type="text"
                    value={newSynVariants}
                    onChange={(e) => setNewSynVariants(e.target.value)}
                    placeholder="Variantes (virgule)"
                    className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <div className="flex gap-1.5">
                    <select
                      value={newSynDomain}
                      onChange={(e) => setNewSynDomain(e.target.value as any)}
                      className="flex-1 px-2 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                    >
                      <option value="autocad">autocad</option>
                      <option value="civil3d">civil3d</option>
                      <option value="qaqc">qaqc</option>
                      <option value="excel">excel</option>
                      <option value="python">python</option>
                      <option value="general">general</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold"
                    >
                      +
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-[color:var(--panel-border)]">
                  {nlpState.NLPSynonyms.map((syn) => (
                    <div key={syn.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[color:var(--text-primary)]">
                          {syn.canonical}
                        </span>{' '}
                        <span className="text-[11px] text-[color:var(--text-muted)]">· {syn.domain}</span>
                        <div className="text-[11px] text-[color:var(--text-muted)] mt-0.5">
                          Variantes : {syn.variants.join(', ') || '—'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/nlp/synonyms/${encodeURIComponent(syn.id)}`, {
                            method: 'DELETE',
                          });
                          await onRefreshState();
                        }}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Vocabulary */}
              <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-4">
                <h3 className="text-sm font-bold">
                  Vocabulaire technique KJL ({nlpState.NLPVocabulary.length})
                </h3>
                <form onSubmit={handleAddVocabulary} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newVocabTerm}
                      onChange={(e) => setNewVocabTerm(e.target.value)}
                      placeholder="Terme technique"
                      className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                    />
                    <input
                      type="text"
                      value={newVocabCategory}
                      onChange={(e) => setNewVocabCategory(e.target.value)}
                      placeholder="Domaine (ex. AutoCAD API)"
                      className="px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={newVocabDef}
                    onChange={(e) => setNewVocabDef(e.target.value)}
                    placeholder="Définition opérationnelle…"
                    className="w-full px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                  />
                  <div className="flex gap-2">
                    <select
                      value={newVocabNode}
                      onChange={(e) => setNewVocabNode(e.target.value as WorkflowNodeType | '')}
                      className="flex-1 px-2.5 py-1.5 rounded border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                    >
                      <option value="">Brique associée (optionnel)</option>
                      {WORKFLOW_NODE_DESCRIPTORS.map((d) => (
                        <option key={d.type} value={d.type}>
                          {d.label} ({d.type})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold"
                    >
                      Ajouter
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-[color:var(--panel-border)]">
                  {nlpState.NLPVocabulary.map((voc) => (
                    <div key={voc.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[color:var(--text-primary)]">{voc.term}</span>{' '}
                        <span className="text-[11px] text-[color:var(--text-muted)]">· {voc.category}</span>
                        <p className="text-[11px] text-[color:var(--text-muted)] mt-0.5">{voc.definition}</p>
                        {voc.mappedNodeType && (
                          <div className="text-[11px] font-mono text-violet-600 dark:text-violet-300 mt-0.5">
                            → {voc.mappedNodeType}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/nlp/vocabulary/${encodeURIComponent(voc.id)}`, {
                            method: 'DELETE',
                          });
                          await onRefreshState();
                        }}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. TRAINING EXAMPLES vs SEPARATED FEEDBACK */}
          {subTab === 'training_feedback' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Pending Feedback Queue (never auto-promoted) */}
              <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                <div>
                  <h3 className="text-sm font-bold">
                    File de Feedback Utilisateur (`NLPFeedback` · {nlpState.NLPFeedback.length})
                  </h3>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Séparée des données d’entraînement : chaque correction requiert une promotion explicite.
                  </p>
                </div>
                {nlpState.NLPFeedback.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-[color:var(--panel-border)] rounded">
                    Aucun feedback enregistré pour le moment. Utilisez le Playground ou l’Assistant Ctrl+K.
                  </div>
                ) : (
                  <div className="divide-y divide-[color:var(--panel-border)]">
                    {nlpState.NLPFeedback.map((fb) => (
                      <div key={fb.id} className="py-3 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-[color:var(--text-primary)]">
                            « {fb.utterance} »
                          </div>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              fb.status === 'promoted'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : fb.status === 'dismissed'
                                ? 'text-slate-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {fb.status === 'promoted'
                              ? 'Promu'
                              : fb.status === 'dismissed'
                              ? 'Rejeté'
                              : 'En attente'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[color:var(--text-muted)]">
                          {fb.rating === 'positive' ? 'Positif' : 'Correctif'} · Prédit :{' '}
                          <span className="font-mono">{fb.predictedIntentId}</span>
                          {fb.correctedIntentId && (
                            <>
                              {' '}
                              → Attendu :{' '}
                              <span className="font-mono font-semibold text-violet-600 dark:text-violet-300">
                                {fb.correctedIntentId}
                              </span>
                            </>
                          )}
                        </div>
                        {fb.correctionNote && (
                          <div className="text-[11px] text-slate-400 italic">
                            Note : {fb.correctionNote}
                          </div>
                        )}
                        {fb.status === 'pending' && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handlePromoteFeedback(fb.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-white text-[11px] font-medium"
                            >
                              <Check className="w-3 h-3" />
                              Promouvoir vers Training
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissFeedback(fb.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[color:var(--panel-border-strong)] text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <X className="w-3 h-3" />
                              Rejeter
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Validated Training Dataset */}
              <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                <div>
                  <h3 className="text-sm font-bold">
                    Jeu d’Entraînement Validé (`NLPTrainingExamples` · {nlpState.NLPTrainingExamples.length})
                  </h3>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    Référentiel gouverné utilisé pour le scoring contextuel et les tests de non-régression.
                  </p>
                </div>
                <div className="divide-y divide-[color:var(--panel-border)]">
                  {nlpState.NLPTrainingExamples.map((ex) => (
                    <div key={ex.id} className="py-2.5 space-y-1 text-xs">
                      <div className="font-medium text-[color:var(--text-primary)]">
                        {ex.utterance}
                      </div>
                      <div className="text-[11px] text-[color:var(--text-muted)]">
                        Intention : <span className="font-mono">{ex.intentId}</span> · Module :{' '}
                        {MODULE_LABELS[ex.targetModule]} · Validé par {ex.validatedBy}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        Briques : {ex.expectedNodes.join(' → ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. EVALUATION & MODEL VERSIONS */}
          {subTab === 'evaluation_models' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 tabular-nums">
                <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)]">
                  <div className="text-xs text-[color:var(--text-muted)]">Version active</div>
                  <div className="text-xl font-bold mt-1">{nlpState.activeModelVersion}</div>
                </div>
                <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)]">
                  <div className="text-xs text-[color:var(--text-muted)]">Précision Intentions</div>
                  <div className="text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                    {latestEval ? `${latestEval.intentAccuracy}%` : '—'}
                  </div>
                </div>
                <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)]">
                  <div className="text-xs text-[color:var(--text-muted)]">Cas validés</div>
                  <div className="text-xl font-bold mt-1">
                    {latestEval ? `${latestEval.passedCases}/${latestEval.totalCases}` : '—'}
                  </div>
                </div>
                <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)]">
                  <div className="text-xs text-[color:var(--text-muted)]">Latence moyenne</div>
                  <div className="text-xl font-bold mt-1">
                    {latestEval ? `${latestEval.avgLatencyMs} ms` : '—'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">Dernière Évaluation de Non-Régression</h3>
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={handleRunEvaluation}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white shadow-lg shadow-violet-600/30 text-xs font-semibold disabled:opacity-50"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      {evaluating ? 'Évaluation…' : 'Lancer une évaluation'}
                    </button>
                  </div>

                  {latestEval && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-[color:var(--panel-border)] text-[color:var(--text-muted)]">
                            <th className="py-2 pr-3">Cas de test</th>
                            <th className="py-2 pr-3">Attendu</th>
                            <th className="py-2 pr-3">Prédit</th>
                            <th className="py-2 pr-3">Conf.</th>
                            <th className="py-2">Statut</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[color:var(--panel-border)]">
                          {latestEval.cases.map((c) => (
                            <tr key={c.exampleId}>
                              <td className="py-2 pr-3 max-w-xs truncate">{c.utterance}</td>
                              <td className="py-2 pr-3 font-mono text-[11px]">{c.expectedIntentId}</td>
                              <td className="py-2 pr-3 font-mono text-[11px]">{c.predictedIntentId}</td>
                              <td className="py-2 pr-3">{Math.round(c.confidence * 100)}%</td>
                              <td className="py-2 font-semibold">
                                {c.passed ? (
                                  <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                                ) : (
                                  <span className="text-red-500">ÉCHEC</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <form
                    onSubmit={handlePublishModel}
                    className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3"
                  >
                    <h3 className="text-sm font-bold">Publier une nouvelle version modèle</h3>
                    <input
                      type="text"
                      value={publishVersion}
                      onChange={(e) => setPublishVersion(e.target.value)}
                      placeholder={`Ex. v1.${nlpState.NLPModelVersions.length}.0`}
                      className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={publishNotes}
                      onChange={(e) => setPublishNotes(e.target.value)}
                      placeholder="Notes de version (intentions / synonymes mis à jour)…"
                      className="w-full px-3 py-1.5 rounded-xl border border-[color:var(--panel-border-strong)] bg-[color:var(--field-bg)] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={publishing}
                      className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {publishing ? 'Publication…' : 'Promouvoir la version'}
                    </button>
                  </form>

                  <div className="panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                    <h3 className="text-sm font-bold">
                      Versions enregistrées (`NLPModelVersions`)
                    </h3>
                    <div className="divide-y divide-[color:var(--panel-border)]">
                      {nlpState.NLPModelVersions.map((ver) => (
                        <div key={ver.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-semibold">
                              {ver.version}{' '}
                              <span className="text-[11px] font-normal text-[color:var(--text-muted)]">
                                · {ver.status === 'active' ? 'Active' : 'Archivée'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[color:var(--text-muted)]">{ver.notes}</div>
                          </div>
                          {ver.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => handleRollback(ver.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[color:var(--panel-border-strong)] text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Rollback
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. HISTORY & SETTINGS */}
          {subTab === 'history_settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-4 h-fit">
                <h3 className="text-sm font-bold">Gouvernance & Apprentissage Contrôlé</h3>

                {(
                  [
                    [
                      'captureExecutionFeedback',
                      'Capturer les feedbacks d’exécution dans NLPFeedback',
                    ],
                    [
                      'requireEvaluationBeforePromotion',
                      'Exiger une évaluation (>= 60%) avant promotion de version',
                    ],
                    [
                      'allowSynonymExpansion',
                      'Activer l’expansion des synonymes métier CAO/Civil 3D',
                    ],
                    [
                      'preferGeminiWhenAvailable',
                      'Enrichir le graphe avec Gemini si configuré côté serveur',
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-start justify-between gap-3 text-xs cursor-pointer">
                    <span className="text-[color:var(--text-secondary)]">{label}</span>
                    <input
                      type="checkbox"
                      checked={nlpState.settings[key]}
                      onChange={(e) => handleUpdateSettings({ [key]: e.target.checked })}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
                    />
                  </label>
                ))}

                <div className="space-y-1 pt-2 border-t border-[color:var(--panel-border)] text-xs">
                  <div className="flex justify-between tabular-nums">
                    <span>Seuil minimal de confiance</span>
                    <strong>{Math.round(nlpState.settings.minConfidenceThreshold * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={0.85}
                    step={0.05}
                    value={nlpState.settings.minConfidenceThreshold}
                    onChange={(e) =>
                      handleUpdateSettings({ minConfidenceThreshold: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 panel !rounded-2xl p-4 bg-[color:var(--panel-bg)] space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-400" />
                  <h3 className="text-sm font-bold">
                    Journal d’Audit NLP (`NLPLearningHistory` · {nlpState.NLPLearningHistory.length})
                  </h3>
                </div>
                <div className="overflow-x-auto max-h-[460px] overflow-y-auto cad-scroll">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[color:var(--panel-border)] text-[color:var(--text-muted)]">
                        <th className="py-2 pr-3">Horodatage</th>
                        <th className="py-2 pr-3">Action</th>
                        <th className="py-2 pr-3">Version</th>
                        <th className="py-2">Résumé</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[color:var(--panel-border)]">
                      {nlpState.NLPLearningHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">
                            {new Date(h.timestamp).toLocaleString('fr-FR')}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px]">{h.action}</td>
                          <td className="py-2 pr-3 font-mono text-[11px]">{h.modelVersion}</td>
                          <td className="py-2 text-[color:var(--text-secondary)]">{h.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
