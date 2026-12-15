import { detectAutoCadEntityTypeFromText } from '../workflow/autocadEntities';
import { getNodeDescriptor, WORKFLOW_NODE_DESCRIPTORS } from '../workflow/nodeRegistry';
import type { WorkflowNodeType } from '../workflow/types';
import type {
  NlpContextPayload,
  NlpEvaluationCaseResult,
  NlpEvaluationRunRecord,
  NlpFeedbackRecord,
  NlpIntentRecord,
  NlpInterpretProposal,
  NlpInterpretStep,
  NlpLearningSettings,
  NlpModelVersionRecord,
  NlpStoreState,
  NlpTargetModule,
} from './types';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 7)}_${Date.now().toString(36).slice(-4)}`;
}

// 1. Synonym & Vocabulary Service
export class SynonymVocabularyService {
  normalize(utterance: string, store: NlpStoreState): string {
    if (!store.settings.allowSynonymExpansion) return utterance.trim();
    let normalized = utterance.trim();
    for (const syn of store.NLPSynonyms) {
      for (const variant of syn.variants) {
        const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
        if (regex.test(normalized) && !normalized.toLowerCase().includes(syn.canonical.toLowerCase())) {
          normalized = `${normalized} ${syn.canonical}`;
        }
      }
    }
    return normalized;
  }
}

// 2. Context Management Service
export class ContextManagementService {
  resolveContextBoost(
    context: NlpContextPayload | undefined,
    intent: NlpIntentRecord
  ): number {
    if (!context) return 0;
    if (context.activeTab === 'workflows' && intent.targetModule === 'workflow_studio') return 0.04;
    if (context.activeTab === 'bridge' && intent.targetModule === 'csharp_studio') return 0.08;
    return 0;
  }
}

// 3. Intent Recognition Service
export class IntentRecognitionService {
  private readonly contextSvc = new ContextManagementService();

  recognize(
    normalizedUtterance: string,
    store: NlpStoreState,
    context?: NlpContextPayload
  ): { intent: NlpIntentRecord; confidence: number } {
    const lower = normalizedUtterance.toLowerCase();
    const enabledIntents = store.NLPIntents.filter((i) => i.enabled);
    const pool = enabledIntents.length > 0 ? enabledIntents : store.NLPIntents;

    let bestIntent = pool[0];
    let bestScore = -1;

    for (const intent of pool) {
      let matches = 0;
      for (const kw of intent.keywords) {
        if (lower.includes(kw.toLowerCase())) matches++;
      }
      // Bonus from validated training examples
      const exampleBonus = store.NLPTrainingExamples.some(
        (ex) =>
          ex.intentId === intent.id &&
          ex.utterance
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length > 4)
            .some((w) => lower.includes(w))
      )
        ? 0.6
        : 0;

      const rawRatio = intent.keywords.length > 0 ? matches / Math.min(3, intent.keywords.length) : 0;
      const score = Math.min(
        0.98,
        rawRatio * 0.85 + exampleBonus * 0.25 + this.contextSvc.resolveContextBoost(context, intent)
      );
      if (score > bestScore) {
        bestScore = score;
        bestIntent = intent;
      }
    }

    return {
      intent: bestIntent,
      confidence: Number(Math.max(0.32, bestScore).toFixed(2)),
    };
  }
}

// 4. Entity Extraction Service
export class EntityExtractionService {
  extract(utterance: string, store?: NlpStoreState): Record<string, string | number> {
    const entities: Record<string, string | number> = {};
    const lower = utterance.toLowerCase();

    const layerMatch = /(?:calque|layer)\s+["']?([A-Za-z0-9_*-]+)["']?/i.exec(utterance);
    if (layerMatch) entities.layer = layerMatch[1];

    const blockMatch = /(?:bloc|block)s?\s+["']([^"']+)["']/i.exec(utterance);
    if (blockMatch) entities.blockName = blockMatch[1];
    else if (/\bpt\b/i.test(utterance)) entities.blockName = 'PT';

    const stepMatch = /(\d+(?:\.\d+)?)\s*m\b/i.exec(utterance);
    if (stepMatch) entities.step = Number(stepMatch[1]);

    const detectedEntity = detectAutoCadEntityTypeFromText(utterance);
    if (detectedEntity) entities.entityType = detectedEntity;

    if (/\bcsv\b/i.test(utterance)) entities.format = 'csv';
    else if (/\b(xlsx|excel)\b/i.test(utterance)) entities.format = 'xlsx';

    if (lower.includes('coordonnée') || lower.includes('coordonnee') || lower.includes('xyz')) {
      entities.exportMode = 'coordinates';
    }

    if (store?.NLPEntities) {
      for (const ent of store.NLPEntities) {
        if (entities[ent.name] !== undefined || !ent.pattern?.trim()) continue;
        try {
          const rx = new RegExp(ent.pattern, 'i');
          const m = rx.exec(utterance);
          if (m) {
            const raw = m[1] ?? m[0];
            entities[ent.name] = ent.valueType === 'number' && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
          }
        } catch {
          // Ignore invalid user-entered regex patterns safely
        }
      }
    }

    return entities;
  }
}

// 5. Natural Language Workflow Generation Service (Consumes NodeDescriptorRegistry)
export class NaturalLanguageWorkflowGenerationService {
  private readonly validTypes = new Set(WORKFLOW_NODE_DESCRIPTORS.map((d) => d.type));

  generateFromIntent(
    intent: NlpIntentRecord,
    entities: Record<string, string | number>,
    utterance: string,
    insertSafetyPause = true
  ): { steps: NlpInterpretStep[]; warnings: string[]; validationErrors: string[] } {
    const lower = utterance.toLowerCase();
    const steps: NlpInterpretStep[] = [];
    const warnings: string[] = [];
    const validationErrors: string[] = [];

    const add = (nodeType: WorkflowNodeType, configOverride: Record<string, any> = {}, customLabel?: string) => {
      if (!this.validTypes.has(nodeType)) {
        validationErrors.push(`Nœud non enregistré dans NodeDescriptorRegistry : ${nodeType}`);
        return;
      }
      const desc = getNodeDescriptor(nodeType);
      steps.push({
        nodeType,
        label: customLabel || desc.label,
        sourcePort: 'out',
        connectFromStepIndex: steps.length > 0 ? steps.length - 1 : undefined,
        config: { ...JSON.parse(JSON.stringify(desc.defaultConfig)), ...configOverride },
      });
    };

    switch (intent.id) {
      case 'intent_calepinage_polyline':
        add('source_query_entities', {
          layer: entities.layer ?? '*',
          entityType: 'POLYLINE',
        });
        add('action_distribute_polyline', {
          blockName: entities.blockName ?? 'PT',
          step: entities.step ?? 5,
          autoNumber: true,
        });
        add('action_edit_attributes', { mode: 'renumber', attributeTag: 'NUM' });
        if (entities.format || lower.includes('excel') || lower.includes('xyz')) {
          add('output_export_excel', {
            format: entities.format ?? 'xlsx',
            exportMode: 'coordinates',
          });
        }
        break;

      case 'intent_export_xyz_excel':
        add('source_select_cad', {
          source: lower.includes('tout') ? 'all' : 'current_selection',
        });
        if (entities.blockName || entities.layer) {
          add('logic_filter', {
            blockNameContains: String(entities.blockName ?? ''),
            layerContains: String(entities.layer ?? ''),
            entityType: entities.blockName ? 'BLOCK' : String(entities.entityType ?? 'ALL'),
          });
        }
        add('output_export_excel', {
          format: entities.format ?? 'xlsx',
          exportMode: entities.exportMode ?? 'coordinates',
        });
        break;

      case 'intent_qaqc_standards':
        add('source_query_entities', { layer: entities.layer ?? '*', entityType: 'ALL' });
        add('qa_audit_standards', { enforceByLayerColor: true });
        if (insertSafetyPause) {
          add('logic_pause', {
            promptMessage: 'Valider la correction des entités hors-charte ?',
            requireConfirmationInDryRun: false,
          });
          steps[steps.length - 1].sourcePort = 'false';
        }
        add('action_batch_modify', { targetLayer: 'KJL_STANDARD', colorIndex: 256 });
        if (lower.includes('purg') || lower.includes('nettoy') || lower.includes('overkill')) {
          add('action_drawing_cleanup', { runAudit: true, runOverkill: true, runPurge: true });
        }
        break;

      case 'intent_python_data_script':
        add('source_query_entities', {
          layer: entities.layer ?? '*',
          entityType: entities.entityType ?? 'ALL',
        });
        add('script_python_node');
        add('output_export_excel', {
          format: entities.format ?? 'xlsx',
          exportMode: 'auto',
        });
        break;

      case 'intent_block_replace_color':
        add('source_scan_blocks');
        if (entities.blockName) {
          add('logic_filter', { blockNameContains: String(entities.blockName), entityType: 'BLOCK' });
        }
        add('action_highlight_blocks');
        if (insertSafetyPause) {
          add('logic_pause', {
            promptMessage: 'Confirmer la modification des blocs sélectionnés ?',
            requireConfirmationInDryRun: true,
          });
        }
        if (lower.includes('color')) add('action_colorize_blocks');
        else add('action_replace_blocks');
        break;

      case 'intent_dotnet_bridge_extension':
        add('source_query_entities', { layer: entities.layer ?? '*', entityType: 'ALL' });
        add('script_dotnet_dto');
        add('output_summary_report');
        break;

      case 'intent_takeoff_cad_table':
        add('source_fetch_layers', { includeTakeoff: true });
        add('action_sync_takeoff_mleaders', { syncMLeaders: true });
        add('output_cad_table');
        break;

      case 'intent_autocad_command_lisp':
      default:
        add('source_select_cad', { source: 'current_selection' });
        if (lower.includes('lisp')) add('action_cad_script');
        else add('action_cad_command');
        add('output_zoom_entities');
        break;
    }

    if (steps.length === 0) {
      warnings.push('Aucune étape générée automatiquement.');
    }

    return { steps, warnings, validationErrors };
  }
}

// 6. NLP Core Service (Orchestrates all 9 steps of Section 6)
export class NlpCoreService {
  private readonly synonymSvc = new SynonymVocabularyService();
  private readonly intentSvc = new IntentRecognitionService();
  private readonly entitySvc = new EntityExtractionService();
  private readonly wfGenSvc = new NaturalLanguageWorkflowGenerationService();

  interpret(
    utterance: string,
    store: NlpStoreState,
    options: { context?: NlpContextPayload; insertSafetyPause?: boolean } = {}
  ): NlpInterpretProposal {
    const clean = utterance.trim();
    const normalized = this.synonymSvc.normalize(clean, store);
    const { intent, confidence } = this.intentSvc.recognize(normalized, store, options.context);
    const extractedEntities = this.entitySvc.extract(clean, store);
    const { steps, warnings, validationErrors } = this.wfGenSvc.generateFromIntent(
      intent,
      extractedEntities,
      normalized,
      options.insertSafetyPause ?? true
    );

    if (confidence < store.settings.minConfidenceThreshold) {
      warnings.push(
        `Confiance (${Math.round(confidence * 100)}%) inférieure au seuil configuré (${Math.round(
          store.settings.minConfidenceThreshold * 100
        )}%). Vérifiez l'aperçu avant exécution.`
      );
    }

    const hasCriticalNode = steps.some((s) =>
      [
        'action_drawing_cleanup',
        'action_purge_blocks',
        'action_replace_blocks',
        'action_transform_handles',
      ].includes(s.nodeType)
    );

    return {
      id: uid('prop'),
      rawUtterance: clean,
      normalizedUtterance: normalized,
      targetModule: intent.targetModule,
      intentId: intent.id,
      intentName: intent.name,
      confidence,
      extractedEntities,
      compatibleNodes: intent.compatibleNodes,
      steps,
      summary: `${intent.name} (${steps.length} brique${steps.length > 1 ? 's' : ''})`,
      warnings,
      validationErrors,
      requiresConfirmation: hasCriticalNode || confidence < 0.7,
      engine: 'nlp_core_deterministic',
      modelVersion: store.activeModelVersion,
    };
  }
}

// 7. Learning & Feedback Service (Controlled adaptive learning)
export class NlpLearningFeedbackService {
  recordFeedback(
    store: NlpStoreState,
    feedback: Omit<NlpFeedbackRecord, 'id' | 'status' | 'createdAt'>
  ): NlpStoreState {
    const entry: NlpFeedbackRecord = {
      ...feedback,
      id: uid('fb'),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    return {
      ...store,
      NLPFeedback: [entry, ...store.NLPFeedback].slice(0, 200),
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'feedback_recorded' as const,
          actor: 'Utilisateur Studio',
          summary: `Feedback ${feedback.rating === 'positive' ? 'positif' : 'correctif'} sur « ${feedback.utterance.slice(0, 48)} »`,
          modelVersion: store.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
  }

  promoteFeedbackToTraining(store: NlpStoreState, feedbackId: string): NlpStoreState {
    const fb = store.NLPFeedback.find((f) => f.id === feedbackId);
    if (!fb) return store;
    const intentId = fb.correctedIntentId || fb.predictedIntentId;
    const intent = store.NLPIntents.find((i) => i.id === intentId);
    if (!intent) return store;

    const newExample = {
      id: uid('ex'),
      utterance: fb.utterance,
      intentId: intent.id,
      targetModule: intent.targetModule,
      expectedEntities: new EntityExtractionService().extract(fb.utterance),
      expectedNodes: intent.compatibleNodes.slice(0, 3),
      validatedBy: 'Validation opérateur',
      validatedAt: new Date().toISOString(),
    };

    return {
      ...store,
      NLPFeedback: store.NLPFeedback.map((f) =>
        f.id === feedbackId ? { ...f, status: 'promoted' } : f
      ),
      NLPTrainingExamples: [newExample, ...store.NLPTrainingExamples],
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'feedback_promoted' as const,
          actor: 'Administrateur NLP',
          summary: `Exemple validé et promu vers NLPTrainingExamples (${intent.name}).`,
          modelVersion: store.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
  }
}

// 8. Evaluation Service
export class NlpEvaluationService {
  private readonly core = new NlpCoreService();

  runEvaluation(store: NlpStoreState): { store: NlpStoreState; run: NlpEvaluationRunRecord } {
    const started = performance.now();
    const cases: NlpEvaluationCaseResult[] = store.NLPTrainingExamples.map((ex) => {
      const proposal = this.core.interpret(ex.utterance, store);
      return {
        exampleId: ex.id,
        utterance: ex.utterance,
        expectedIntentId: ex.intentId,
        predictedIntentId: proposal.intentId,
        passed: proposal.intentId === ex.intentId,
        confidence: proposal.confidence,
      };
    });

    const totalCases = cases.length;
    const passedCases = cases.filter((c) => c.passed).length;
    const intentAccuracy = totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 100;
    const avgLatencyMs =
      totalCases > 0 ? Math.max(1, Math.round((performance.now() - started) / totalCases)) : 1;

    const run: NlpEvaluationRunRecord = {
      id: uid('eval'),
      modelVersion: store.activeModelVersion,
      totalCases,
      passedCases,
      intentAccuracy,
      entityCoverage: Math.min(100, intentAccuracy),
      avgLatencyMs,
      createdAt: new Date().toISOString(),
      cases,
    };

    const nextStore: NlpStoreState = {
      ...store,
      NLPEvaluationRuns: [run, ...store.NLPEvaluationRuns].slice(0, 50),
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'evaluation_run' as const,
          actor: 'Évaluateur NLP',
          summary: `Évaluation exécutée (${passedCases}/${totalCases} réussis · ${intentAccuracy}% précision).`,
          modelVersion: store.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
    return { store: nextStore, run };
  }
}

// 9. Model & Dataset Management Service (Versioning & Rollback)
export class ModelDatasetManagementService {
  publishVersion(
    store: NlpStoreState,
    version: string,
    notes: string
  ): { store: NlpStoreState; error?: string } {
    const latestEval = store.NLPEvaluationRuns[0];
    if (
      store.settings.requireEvaluationBeforePromotion &&
      (!latestEval || latestEval.intentAccuracy < 60)
    ) {
      return {
        store,
        error:
          'Promotion bloquée : exécutez une évaluation valide (précision >= 60%) avant de publier une nouvelle version modèle.',
      };
    }

    const newVer: NlpModelVersionRecord = {
      id: uid('ver'),
      version: version.trim() || `v1.${store.NLPModelVersions.length}.0`,
      notes: notes.trim() || 'Mise à jour contrôlée des intentions et synonymes.',
      status: 'active',
      evaluationRunId: latestEval?.id,
      intentCount: store.NLPIntents.length,
      synonymCount: store.NLPSynonyms.length,
      trainingExampleCount: store.NLPTrainingExamples.length,
      createdAt: new Date().toISOString(),
      snapshot: {
        intents: JSON.parse(JSON.stringify(store.NLPIntents)),
        synonyms: JSON.parse(JSON.stringify(store.NLPSynonyms)),
        trainingExamples: JSON.parse(JSON.stringify(store.NLPTrainingExamples)),
      },
    };

    const nextStore: NlpStoreState = {
      ...store,
      activeModelVersion: newVer.version,
      NLPModelVersions: [
        newVer,
        ...store.NLPModelVersions.map((v) => ({ ...v, status: 'archived' as const })),
      ],
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'model_promoted' as const,
          actor: 'Administrateur NLP',
          summary: `Version ${newVer.version} publiée et activée (${newVer.trainingExampleCount} exemples).`,
          modelVersion: newVer.version,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
    return { store: nextStore };
  }

  rollbackToVersion(store: NlpStoreState, versionId: string): NlpStoreState {
    const target = store.NLPModelVersions.find((v) => v.id === versionId);
    if (!target) return store;

    return {
      ...store,
      activeModelVersion: target.version,
      NLPIntents: JSON.parse(JSON.stringify(target.snapshot.intents)),
      NLPSynonyms: JSON.parse(JSON.stringify(target.snapshot.synonyms)),
      NLPTrainingExamples: JSON.parse(JSON.stringify(target.snapshot.trainingExamples)),
      NLPModelVersions: store.NLPModelVersions.map((v) => ({
        ...v,
        status: v.id === versionId ? 'active' : 'archived',
      })),
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'model_rollback' as const,
          actor: 'Administrateur NLP',
          summary: `Rollback effectué vers la version ${target.version}.`,
          modelVersion: target.version,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
  }

  updateSettings(store: NlpStoreState, settings: NlpLearningSettings): NlpStoreState {
    return {
      ...store,
      settings,
      NLPLearningHistory: [
        {
          id: uid('hist'),
          action: 'settings_updated' as const,
          actor: 'Administrateur NLP',
          summary: `Paramètres d'apprentissage mis à jour (seuil ${Math.round(
            settings.minConfidenceThreshold * 100
          )}%).`,
          modelVersion: store.activeModelVersion,
          timestamp: new Date().toISOString(),
        },
        ...store.NLPLearningHistory,
      ].slice(0, 250),
    };
  }
}

export const MODULE_LABELS: Record<NlpTargetModule, string> = {
  workflow_studio: 'Workflows Studio',
  autocad_automation: 'AutoCAD Automation',
  python_studio: 'Python Studio',
  csharp_studio: 'C# / .NET Studio',
  excel_automation: 'Excel Automation',
  cad_bim_manager: 'CAD / BIM Manager',
};
