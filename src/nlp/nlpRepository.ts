import fs from 'fs';
import path from 'path';
import { createInitialNlpStore } from './seedData';
import {
  ModelDatasetManagementService,
  NlpCoreService,
  NlpEvaluationService,
  NlpLearningFeedbackService,
} from './services';
import type {
  NlpContextPayload,
  NlpEntityRecord,
  NlpFeedbackRecord,
  NlpIntentRecord,
  NlpLearningSettings,
  NlpStoreState,
  NlpSynonymRecord,
  NlpVocabularyRecord,
} from './types';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 7)}_${Date.now().toString(36).slice(-4)}`;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'kjl_nlp_store.json');

export class NlpRepository {
  private state: NlpStoreState;
  private readonly coreSvc = new NlpCoreService();
  private readonly feedbackSvc = new NlpLearningFeedbackService();
  private readonly evalSvc = new NlpEvaluationService();
  private readonly modelSvc = new ModelDatasetManagementService();

  constructor() {
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): NlpStoreState {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<NlpStoreState>;
        const seed = createInitialNlpStore();
        return {
          activeModelVersion: parsed.activeModelVersion || seed.activeModelVersion,
          settings: { ...seed.settings, ...(parsed.settings || {}) },
          NLPIntents: Array.isArray(parsed.NLPIntents) && parsed.NLPIntents.length > 0 ? parsed.NLPIntents : seed.NLPIntents,
          NLPEntities: Array.isArray(parsed.NLPEntities) ? parsed.NLPEntities : seed.NLPEntities,
          NLPSynonyms: Array.isArray(parsed.NLPSynonyms) ? parsed.NLPSynonyms : seed.NLPSynonyms,
          NLPVocabulary: Array.isArray(parsed.NLPVocabulary) ? parsed.NLPVocabulary : seed.NLPVocabulary,
          NLPTrainingExamples: Array.isArray(parsed.NLPTrainingExamples) ? parsed.NLPTrainingExamples : seed.NLPTrainingExamples,
          NLPFeedback: Array.isArray(parsed.NLPFeedback) ? parsed.NLPFeedback : seed.NLPFeedback,
          NLPEvaluationRuns: Array.isArray(parsed.NLPEvaluationRuns) ? parsed.NLPEvaluationRuns : seed.NLPEvaluationRuns,
          NLPModelVersions: Array.isArray(parsed.NLPModelVersions) && parsed.NLPModelVersions.length > 0 ? parsed.NLPModelVersions : seed.NLPModelVersions,
          NLPLearningHistory: Array.isArray(parsed.NLPLearningHistory) ? parsed.NLPLearningHistory : seed.NLPLearningHistory,
        };
      }
    } catch (err) {
      console.warn('[KJL-NLP] Fallback to seed store due to read error:', err);
    }
    const initial = createInitialNlpStore();
    this.persist(initial);
    return initial;
  }

  private persist(next: NlpStoreState): NlpStoreState {
    this.state = next;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8');
      fs.renameSync(tmp, STORE_FILE);
    } catch (err) {
      console.error('[KJL-NLP] Persist error:', err);
    }
    return this.state;
  }

  getState(): NlpStoreState {
    return this.state;
  }

  interpretDeterministic(utterance: string, options?: { context?: NlpContextPayload; insertSafetyPause?: boolean }) {
    return this.coreSvc.interpret(utterance, this.state, options);
  }

  upsertIntent(input: Partial<NlpIntentRecord> & { name: string; targetModule: NlpIntentRecord['targetModule'] }): NlpStoreState {
    const now = new Date().toISOString();
    const existing = input.id ? this.state.NLPIntents.find((i) => i.id === input.id) : undefined;
    const record: NlpIntentRecord = existing
      ? {
          ...existing,
          ...input,
          keywords: Array.isArray(input.keywords) ? input.keywords : existing.keywords,
          compatibleNodes: Array.isArray(input.compatibleNodes) ? input.compatibleNodes : existing.compatibleNodes,
          updatedAt: now,
        }
      : {
          id: input.id || uid('intent'),
          name: input.name.trim(),
          targetModule: input.targetModule,
          description: (input.description || '').trim(),
          keywords: Array.isArray(input.keywords) ? input.keywords : [],
          compatibleNodes: Array.isArray(input.compatibleNodes) ? input.compatibleNodes : [],
          enabled: input.enabled ?? true,
          updatedAt: now,
        };

    const nextIntents = existing
      ? this.state.NLPIntents.map((i) => (i.id === record.id ? record : i))
      : [record, ...this.state.NLPIntents];

    return this.persist({
      ...this.state,
      NLPIntents: nextIntents,
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'intent_updated' as const,
          actor: 'Administrateur NLP',
          summary: `${existing ? 'Mise à jour' : 'Ajout'} de l'intention « ${record.name} ».`,
          modelVersion: this.state.activeModelVersion,
          timestamp: now,
        },
        ...this.state.NLPLearningHistory,
      ].slice(0, 250),
    });
  }

  deleteIntent(intentId: string): NlpStoreState {
    const target = this.state.NLPIntents.find((i) => i.id === intentId);
    if (!target) return this.state;
    return this.persist({
      ...this.state,
      NLPIntents: this.state.NLPIntents.filter((i) => i.id !== intentId),
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'intent_updated' as const,
          actor: 'Administrateur NLP',
          summary: `Suppression de l'intention « ${target.name} ».`,
          modelVersion: this.state.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...this.state.NLPLearningHistory,
      ].slice(0, 250),
    });
  }

  upsertEntity(input: Omit<NlpEntityRecord, 'id'> & { id?: string }): NlpStoreState {
    const record: NlpEntityRecord = {
      id: input.id || uid('ent'),
      name: input.name.trim(),
      valueType: input.valueType || 'string',
      pattern: input.pattern.trim(),
      description: input.description.trim(),
      examples: Array.isArray(input.examples) ? input.examples : [],
    };
    const exists = this.state.NLPEntities.some((e) => e.id === record.id);
    const nextEntities = exists
      ? this.state.NLPEntities.map((e) => (e.id === record.id ? record : e))
      : [record, ...this.state.NLPEntities];

    return this.persist({
      ...this.state,
      NLPEntities: nextEntities,
    });
  }

  deleteEntity(entityId: string): NlpStoreState {
    return this.persist({
      ...this.state,
      NLPEntities: this.state.NLPEntities.filter((e) => e.id !== entityId),
    });
  }

  upsertSynonym(input: Omit<NlpSynonymRecord, 'id'> & { id?: string }): NlpStoreState {
    const record: NlpSynonymRecord = {
      id: input.id || uid('syn'),
      canonical: input.canonical.trim(),
      variants: Array.isArray(input.variants) ? input.variants : [],
      domain: input.domain || 'general',
    };
    const exists = this.state.NLPSynonyms.some((s) => s.id === record.id);
    const nextSyns = exists
      ? this.state.NLPSynonyms.map((s) => (s.id === record.id ? record : s))
      : [record, ...this.state.NLPSynonyms];

    return this.persist({
      ...this.state,
      NLPSynonyms: nextSyns,
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'synonym_updated' as const,
          actor: 'Administrateur NLP',
          summary: `${exists ? 'Mise à jour' : 'Ajout'} du groupe de synonymes « ${record.canonical} ».`,
          modelVersion: this.state.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...this.state.NLPLearningHistory,
      ].slice(0, 250),
    });
  }

  deleteSynonym(synonymId: string): NlpStoreState {
    return this.persist({
      ...this.state,
      NLPSynonyms: this.state.NLPSynonyms.filter((s) => s.id !== synonymId),
    });
  }

  upsertVocabulary(input: Omit<NlpVocabularyRecord, 'id'> & { id?: string }): NlpStoreState {
    const record: NlpVocabularyRecord = {
      id: input.id || uid('voc'),
      term: input.term.trim(),
      category: input.category.trim() || 'Général',
      definition: input.definition.trim(),
      mappedNodeType: input.mappedNodeType,
    };
    const exists = this.state.NLPVocabulary.some((v) => v.id === record.id);
    const nextVocab = exists
      ? this.state.NLPVocabulary.map((v) => (v.id === record.id ? record : v))
      : [record, ...this.state.NLPVocabulary];

    return this.persist({
      ...this.state,
      NLPVocabulary: nextVocab,
    });
  }

  deleteVocabulary(vocabId: string): NlpStoreState {
    return this.persist({
      ...this.state,
      NLPVocabulary: this.state.NLPVocabulary.filter((v) => v.id !== vocabId),
    });
  }

  recordFeedback(feedback: Omit<NlpFeedbackRecord, 'id' | 'status' | 'createdAt'>): NlpStoreState {
    const next = this.feedbackSvc.recordFeedback(this.state, feedback);
    return this.persist(next);
  }

  promoteFeedback(feedbackId: string): NlpStoreState {
    const next = this.feedbackSvc.promoteFeedbackToTraining(this.state, feedbackId);
    return this.persist(next);
  }

  dismissFeedback(feedbackId: string): NlpStoreState {
    const fb = this.state.NLPFeedback.find((f) => f.id === feedbackId);
    if (!fb) return this.state;
    return this.persist({
      ...this.state,
      NLPFeedback: this.state.NLPFeedback.map((f) =>
        f.id === feedbackId ? { ...f, status: 'dismissed' as const } : f
      ),
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'feedback_dismissed' as const,
          actor: 'Administrateur NLP',
          summary: `Feedback rejeté (« ${fb.utterance.slice(0, 48)} »).`,
          modelVersion: this.state.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...this.state.NLPLearningHistory,
      ].slice(0, 250),
    });
  }

  runEvaluation() {
    const { store, run } = this.evalSvc.runEvaluation(this.state);
    this.persist(store);
    return { state: store, run };
  }

  publishModelVersion(version: string, notes: string): { state: NlpStoreState; error?: string } {
    const { store, error } = this.modelSvc.publishVersion(this.state, version, notes);
    if (error) return { state: this.state, error };
    return { state: this.persist(store) };
  }

  rollbackModelVersion(versionId: string): NlpStoreState {
    const next = this.modelSvc.rollbackToVersion(this.state, versionId);
    return this.persist(next);
  }

  updateSettings(settings: NlpLearningSettings): NlpStoreState {
    const next = this.modelSvc.updateSettings(this.state, settings);
    return this.persist(next);
  }
}

export const nlpRepository = new NlpRepository();
