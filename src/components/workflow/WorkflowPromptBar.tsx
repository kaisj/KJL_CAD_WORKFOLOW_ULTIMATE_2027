import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-10 overflow-hidden border-b border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl"
    >
      <div className="px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--text-primary)]">
              <span className="grid place-items-center w-5 h-5 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white">
                <Sparkles className="w-3 h-3" />
              </span>
              Assistant NLP intégré au graphe
              <span className="font-normal text-[color:var(--text-muted)]">
                · connecté à KJL NLP Studio · briques éditables manuellement
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[color:var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={insertSafetyPause}
                  onChange={(e) => setInsertSafetyPause(e.target.checked)}
                />
                <span>Pause avant actions critiques</span>
              </label>

              <div className="flex items-center p-0.5 rounded-lg border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]">
                <button
                  type="button"
                  onClick={() => setApplyMode('append')}
                  className={`tab-pill !px-2.5 !py-1 !text-[11px] ${applyMode === 'append' ? 'active' : ''}`}
                >
                  Chaîner au graphe
                </button>
                <button
                  type="button"
                  onClick={() => setApplyMode('replace')}
                  className={`tab-pill !px-2.5 !py-1 !text-[11px] ${applyMode === 'replace' ? 'active' : ''}`}
                >
                  Remplacer tout
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 group">
              <Sparkles className="w-3.5 h-3.5 text-violet-500 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 group-focus-within:opacity-100 transition-opacity" />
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
                className="field w-full pl-9 pr-3 py-2.5 text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={() => void handleLocalParse()}
                className="btn btn-ghost !px-3 !py-2 !text-xs"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>NLP Core local</span>
              </button>
              <motion.button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={handleGenerateGemini}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                className="btn btn-primary !px-4 !py-2 !text-xs"
              >
                <Sparkles className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'Analyse…' : 'Générer (Gemini)'}</span>
              </motion.button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {EXAMPLE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPrompt(ex)}
                className="chip max-w-xs truncate hover:!border-violet-500/50 hover:!text-violet-600 dark:hover:!text-violet-300"
              >
                {ex}
              </button>
            ))}
          </div>

          <AnimatePresence>
          {errorMsg && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleLocalParse()}
                className="btn !px-2.5 !py-1 !text-[11px] bg-amber-500 hover:bg-amber-400 text-amber-950 font-semibold shrink-0"
              >
                Basculer sur NLP Core local
              </button>
            </motion.div>
          )}
          </AnimatePresence>

          <AnimatePresence>
          {preview && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="p-3.5 rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-500/[0.07] to-transparent dark:from-violet-500/[0.12] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="font-bold text-[color:var(--text-primary)]">
                    Aperçu ({preview.steps.length} briques) :
                  </span>{' '}
                  <span className="text-[color:var(--text-secondary)]">{preview.summary}</span>
                  {preview.proposal && (
                    <span className="ml-2 chip !border-emerald-500/40 !text-emerald-600 dark:!text-emerald-400 tabular-nums">
                      Confiance {Math.round(preview.proposal.confidence * 100)}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {!feedbackAck ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRecordFeedback('positive')}
                        title="Marquer comme exact (NLPFeedback)"
                        className="icon-btn hover:!text-emerald-500 hover:!border-emerald-500/50"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRecordFeedback('negative')}
                        title="Signaler une correction (NLPFeedback)"
                        className="icon-btn hover:!text-amber-500 hover:!border-amber-500/50"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="chip !border-emerald-500/40 !text-emerald-600 dark:!text-emerald-400">
                      <Check className="w-3 h-3" /> Feedback enregistré
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleRememberRule}
                    className="btn btn-ghost !px-2.5 !py-1 !text-[11px]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Mémoriser règle
                  </button>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      onApplyParsedResult(preview, applyMode);
                      setPreview(null);
                    }}
                    className="btn btn-success !px-3 !py-1 !text-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Appliquer au graphe
                  </motion.button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {preview.steps.map((step, idx) => (
                  <React.Fragment key={idx}>
                    <motion.span
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.05 }}
                      className="px-2.5 py-1 rounded-lg border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] text-[color:var(--text-primary)] font-semibold"
                    >
                      {idx + 1}. {step.label}
                    </motion.span>
                    {idx < preview.steps.length - 1 && (
                      <span className="text-[color:var(--text-muted)]" aria-hidden="true">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>

              {preview.warnings?.length > 0 && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  {preview.warnings.join(' · ')}
                </div>
              )}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Fermer l'assistant NLP"
          className="icon-btn shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      </div>
    </motion.div>
  );
};

