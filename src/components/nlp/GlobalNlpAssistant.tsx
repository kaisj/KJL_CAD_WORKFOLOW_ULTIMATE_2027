import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Command,
  Plus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { MODULE_LABELS } from '../../nlp/services';
import type { NlpContextPayload, NlpInterpretProposal } from '../../nlp/types';

interface GlobalNlpAssistantProps {
  open: boolean;
  onClose: () => void;
  context: NlpContextPayload;
  onApplyProposal: (proposal: NlpInterpretProposal, mode: 'replace' | 'append') => void;
  onFeedbackSubmitted: () => Promise<void>;
  onOpenNlpStudio: () => void;
}

const QUICK_COMMANDS = [
  'Sélection AutoCAD, filtrer blocs "PT", exporter coordonnées XYZ vers Excel',
  'Calepiner bloc "PT" sur polylignes du calque ELEC_COURANT_FORT tous les 5m',
  'Auditer la charte graphique QA/QC et normaliser en ByLayer',
  'Créer un script Python pour enrichir les entités et exporter en CSV',
];

export const GlobalNlpAssistant: React.FC<GlobalNlpAssistantProps> = ({
  open,
  onClose,
  context,
  onApplyProposal,
  onFeedbackSubmitted,
  onOpenNlpStudio,
}) => {
  const [utterance, setUtterance] = useState('');
  const [insertSafetyPause, setInsertSafetyPause] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proposal, setProposal] = useState<NlpInterpretProposal | null>(null);
  const [feedbackAck, setFeedbackAck] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleInterpret = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = utterance.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setFeedbackAck(false);
    try {
      const resp = await fetch('/api/nlp/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: clean,
          insertSafetyPause,
          mode: 'auto',
          context,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Erreur interprétation NLP.');
        return;
      }
      setProposal(data as NlpInterpretProposal);
    } catch {
      setErrorMsg('Impossible de joindre le service NLP KJL.');
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (rating: 'positive' | 'negative') => {
    if (!proposal) return;
    await fetch('/api/nlp/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        utterance: proposal.rawUtterance,
        predictedIntentId: proposal.intentId,
        predictedModule: proposal.targetModule,
        rating,
      }),
    });
    setFeedbackAck(true);
    await onFeedbackSubmitted();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-slate-950/70 backdrop-blur-md anim-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl panel !rounded-3xl !bg-[color:var(--panel-bg-solid)] shadow-2xl overflow-hidden anim-pop">
        {/* Top Command Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[color:var(--panel-border)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--text-primary)]">
            <Command className="w-4 h-4 text-blue-500" />
            <span>Commande Transversale KJL NLP Studio</span>
            <span className="text-[11px] font-normal text-[color:var(--text-muted)]">
              · Contexte : {context.activeTab} ({context.activeDrawingName || 'DWG'})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNlpStudio();
              }}
              className="text-[11px] font-bold text-violet-600 dark:text-violet-300 hover:underline"
            >
              Ouvrir NLP Studio
            </button>
            <button
              type="button"
              onClick={onClose}
              className="icon-btn !w-7 !h-7"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Input Form */}
        <form onSubmit={handleInterpret} className="p-5 space-y-3 border-b border-[color:var(--panel-border)]">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={utterance}
              onChange={(e) => setUtterance(e.target.value)}
              placeholder="Décrivez une action AutoCAD, Python, C#, Excel ou QA/QC…"
              className="field flex-1 px-3.5 py-2.5 text-xs"
            />
            <button
              type="submit"
              disabled={loading || !utterance.trim()}
              className="btn btn-primary !px-5 !py-2.5 !text-xs shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loading ? 'Analyse…' : 'Interpréter'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_COMMANDS.map((cmd, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setUtterance(cmd)}
                  className="chip max-w-[220px] truncate hover:!border-violet-500/50"
                >
                  {cmd}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[color:var(--text-secondary)] font-medium">
              <input
                type="checkbox"
                checked={insertSafetyPause}
                onChange={(e) => setInsertSafetyPause(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600"
              />
              <span>Pause sécurité</span>
            </label>
          </div>
        </form>

        {/* Preview & Confirmation Body */}
        <div className="p-5 space-y-3.5 max-h-[60vh] overflow-y-auto cad-scroll">
          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!proposal && !errorMsg && (
            <div className="text-xs text-[color:var(--text-muted)] py-6 text-center">
              Saisissez une instruction ci-dessus pour prévisualiser l’intention, les entités extraites et les briques générées avant validation.
            </div>
          )}

          {proposal && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[color:var(--text-muted)]">Intention :</span>{' '}
                  <strong className="text-[color:var(--text-primary)]">{proposal.intentName}</strong>{' '}
                  <span className="text-[color:var(--text-muted)]">· {MODULE_LABELS[proposal.targetModule]}</span>
                </div>
                <div className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  Confiance {Math.round(proposal.confidence * 100)}% · Modèle {proposal.modelVersion}
                </div>
              </div>

              {Object.keys(proposal.extractedEntities).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(proposal.extractedEntities).map(([k, v]) => (
                    <span
                      key={k}
                      className="chip !font-mono"
                    >
                      {k}={String(v)}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {proposal.steps.map((s, i) => (
                  <React.Fragment key={i}>
                    <span className="chip !font-semibold">
                      {i + 1}. {s.label}
                    </span>
                    {i < proposal.steps.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-[color:var(--text-muted)]" />
                    )}
                  </React.Fragment>
                ))}
              </div>

              {proposal.warnings.length > 0 && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                  {proposal.warnings.join(' · ')}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-[color:var(--panel-border)]">
                <div className="flex items-center gap-2 text-[11px]">
                  {feedbackAck ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      Feedback enregistré
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleFeedback('positive')}
                        className="btn btn-ghost !px-2.5 !py-1 !text-[11px]"
                      >
                        <ThumbsUp className="w-3 h-3" />
                        Exact
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeedback('negative')}
                        className="btn btn-ghost !px-2.5 !py-1 !text-[11px]"
                      >
                        <ThumbsDown className="w-3 h-3" />
                        Corriger
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={proposal.steps.length === 0 || proposal.validationErrors.length > 0}
                    onClick={() => {
                      onApplyProposal(proposal, 'append');
                      onClose();
                    }}
                    className="btn btn-ghost !px-3.5 !py-1.5 !text-xs disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Chaîner au graphe
                  </button>
                  <button
                    type="button"
                    disabled={proposal.steps.length === 0 || proposal.validationErrors.length > 0}
                    onClick={() => {
                      onApplyProposal(proposal, 'replace');
                      onClose();
                    }}
                    className="btn btn-success !px-4 !py-1.5 !text-xs disabled:opacity-45"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirmer & Appliquer
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
