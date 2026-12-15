import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Cpu,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { NlpInterpretProposal } from '../../nlp/types';
import { parsePromptDeterministically, type NlpParseResult } from '../../workflow/localPromptParser';
import type { LearnedNlpRule } from '../../workflow/types';

interface WorkflowPromptBarProps {
  learnedRules: LearnedNlpRule[];
  onApplyParsedResult: (result: NlpParseResult, mode: 'replace' | 'append') => void;
  onSaveLearnedRule: (rule: LearnedNlpRule) => void;
  onFeedbackRecorded?: () => Promise<void>;
  onClose: () => void;
}

const EXAMPLE_PROMPTS = [
  'Sélection AutoCAD, filtrer blocs "PT", exporter coordonnées XYZ vers Excel',
  'Lire calques et métrés, boucle par calque, script AutoLISP puis tableau AutoCAD',
  'Scanner les blocs, filtrer LAMPE_OLD, validation manuelle, remplacer par LAMPE_LED et purger',
  'Requête polylignes calque ELEC_COURANT_FORT, calepiner tous les 5m, traitement Python et bilan',
];

export const WorkflowPromptBar: React.FC<WorkflowPromptBarProps> = ({
  learnedRules,
  onApplyParsedResult,
  onSaveLearnedRule,
  onFeedbackRecorded,
  onClose,
}) => {
  const [prompt, setPrompt] = useState('');
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>('append');
  const [insertSafetyPause, setInsertSafetyPause] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<(NlpParseResult & { proposal?: NlpInterpretProposal }) | null>(
    null
  );
  const [feedbackAck, setFeedbackAck] = useState(false);

  const handleGenerateGemini = async () => {
    const clean = prompt.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setFeedbackAck(false);
    try {
      const resp = await fetch('/api/workflows/nlp-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean, insertSafetyPause }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Échec du service NLP Gemini.');
        setPreview(null);
        return;
      }
      setPreview(data as NlpParseResult & { proposal?: NlpInterpretProposal });
    } catch {
      setErrorMsg('Serveur injoignable. Utilisez le parseur local déterministe.');
    } finally {
      setLoading(false);
    }
  };

  const handleLocalParse = async () => {
    const clean = prompt.trim();
    if (!clean) return;
    setErrorMsg(null);
    setFeedbackAck(false);

    // Check explicit learned rule first, else use unified NlpCoreService endpoint with offline fallback
    const matchedRule = learnedRules.find(
      (r) => r.pattern.trim().toLowerCase() === clean.toLowerCase()
    );
    if (matchedRule) {
      setPreview(
        parsePromptDeterministically(clean, {
          learnedRules,
          insertSafetyPause,
        })
      );
      return;
    }

    try {
      const resp = await fetch('/api/nlp/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: clean,
          mode: 'deterministic',
          insertSafetyPause,
          context: { activeTab: 'workflows' },
        }),
      });
      if (resp.ok) {
        const prop = (await resp.json()) as NlpInterpretProposal;
        setPreview({
          workflowName: prop.intentName,
          summary: prop.summary,
          warnings: prop.warnings,
          steps: prop.steps,
          engine: 'local_deterministic',
          proposal: prop,
        });
        return;
      }
    } catch {
      // Fallback gracefully if server request fails
    }

    const result = parsePromptDeterministically(clean, {
      learnedRules,
      insertSafetyPause,
    });
    setPreview(result);
  };

  const handleRememberRule = () => {
    if (!preview || preview.steps.length === 0 || !prompt.trim()) return;
    onSaveLearnedRule({
      id: `rule_${Date.now()}`,
      pattern: prompt.trim(),
      description: preview.summary,
      steps: preview.steps.map((s) => ({
        nodeType: s.nodeType,
        label: s.label,
        sourcePort: s.sourcePort,
        config: s.config,
      })),
      createdAt: new Date().toISOString(),
    });
  };

  const handleRecordFeedback = async (rating: 'positive' | 'negative') => {
    if (!preview) return;
    await fetch('/api/nlp/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        utterance: prompt.trim(),
        predictedIntentId: preview.proposal?.intentId || 'intent_autocad_command_lisp',
        predictedModule: preview.proposal?.targetModule || 'workflow_studio',
        rating,
      }),
    }).catch(() => {});
    setFeedbackAck(true);
    if (onFeedbackRecorded) await onFeedbackRecorded();
  };

  return (
    <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#10151E] px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Assistant NLP intégré au graphe (connecté à KJL NLP Studio · briques éditables manuellement)
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={insertSafetyPause}
                  onChange={(e) => setInsertSafetyPause(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600"
                />
                <span>Pause avant actions critiques</span>
              </label>

              <div className="flex items-center p-0.5 rounded bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setApplyMode('append')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    applyMode === 'append'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Chaîner au graphe
                </button>
                <button
                  type="button"
                  onClick={() => setApplyMode('replace')}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    applyMode === 'replace'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Remplacer tout
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleLocalParse();
                }
              }}
              placeholder="Ex. Sélection AutoCAD, filtrer blocs PT, exécuter script Python puis exporter coordonnées XYZ…"
              className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={() => void handleLocalParse()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-45 whitespace-nowrap"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>NLP Core local</span>
              </button>
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={handleGenerateGemini}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-45 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? 'Analyse…' : 'Générer (Gemini)'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {EXAMPLE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPrompt(ex)}
                className="text-[11px] px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 truncate max-w-xs"
              >
                {ex}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleLocalParse()}
                className="px-2.5 py-1 rounded bg-amber-600 text-white text-[11px] font-medium hover:bg-amber-500 shrink-0"
              >
                Basculer sur NLP Core local
              </button>
            </div>
          )}

          {preview && (
            <div className="p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Aperçu ({preview.steps.length} briques) :
                  </span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">{preview.summary}</span>
                  {preview.proposal && (
                    <span className="ml-2 text-[11px] text-slate-400 tabular-nums">
                      · Confiance {Math.round(preview.proposal.confidence * 100)}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {!feedbackAck ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRecordFeedback('positive')}
                        title="Marquer comme exact (NLPFeedback)"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-600"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRecordFeedback('negative')}
                        title="Signaler une correction (NLPFeedback)"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-600"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Feedback enregistré
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleRememberRule}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Mémoriser règle
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyParsedResult(preview, applyMode);
                      setPreview(null);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Appliquer au graphe
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {preview.steps.map((step, idx) => (
                  <React.Fragment key={idx}>
                    <span className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-800 dark:text-slate-200 font-medium">
                      {idx + 1}. {step.label}
                    </span>
                    {idx < preview.steps.length - 1 && (
                      <span className="text-slate-400" aria-hidden="true">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>

              {preview.warnings?.length > 0 && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  {preview.warnings.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Fermer l'assistant NLP"
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

