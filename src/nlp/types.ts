import type { WorkflowNodeType } from '../workflow/types';

export type NlpTargetModule =
  | 'workflow_studio'
  | 'autocad_automation'
  | 'python_studio'
  | 'csharp_studio'
  | 'excel_automation'
  | 'cad_bim_manager';

export interface NlpIntentRecord {
  id: string;
  name: string;
  targetModule: NlpTargetModule;
  description: string;
  keywords: string[];
  compatibleNodes: WorkflowNodeType[];
  enabled: boolean;
  updatedAt: string;
}

export interface NlpEntityRecord {
  id: string;
  name: string;
  valueType: 'string' | 'number' | 'enum' | 'handle' | 'command';
  pattern: string;
  description: string;
  examples: string[];
}

export interface NlpSynonymRecord {
  id: string;
  canonical: string;
  variants: string[];
  domain: 'autocad' | 'civil3d' | 'python' | 'excel' | 'qaqc' | 'general';
}

export interface NlpVocabularyRecord {
  id: string;
  term: string;
  category: string;
  definition: string;
  mappedNodeType?: WorkflowNodeType;
}

export interface NlpTrainingExampleRecord {
  id: string;
  utterance: string;
  intentId: string;
  targetModule: NlpTargetModule;
  expectedEntities: Record<string, string | number>;
  expectedNodes: WorkflowNodeType[];
  validatedBy: string;
  validatedAt: string;
}

export interface NlpFeedbackRecord {
  id: string;
  utterance: string;
  predictedIntentId: string;
  predictedModule: NlpTargetModule;
  rating: 'positive' | 'negative';
  correctedIntentId?: string;
  correctionNote?: string;
  status: 'pending' | 'promoted' | 'dismissed';
  createdAt: string;
}

export interface NlpEvaluationCaseResult {
  exampleId: string;
  utterance: string;
  expectedIntentId: string;
  predictedIntentId: string;
  passed: boolean;
  confidence: number;
}

export interface NlpEvaluationRunRecord {
  id: string;
  modelVersion: string;
  totalCases: number;
  passedCases: number;
  intentAccuracy: number;
  entityCoverage: number;
  avgLatencyMs: number;
  createdAt: string;
  cases: NlpEvaluationCaseResult[];
}

export interface NlpModelVersionRecord {
  id: string;
  version: string;
  notes: string;
  status: 'active' | 'archived' | 'candidate';
  evaluationRunId?: string;
  intentCount: number;
  synonymCount: number;
  trainingExampleCount: number;
  createdAt: string;
  snapshot: {
    intents: NlpIntentRecord[];
    synonyms: NlpSynonymRecord[];
    trainingExamples: NlpTrainingExampleRecord[];
  };
}

export interface NlpLearningHistoryRecord {
  id: string;
  action:
    | 'feedback_recorded'
    | 'feedback_promoted'
    | 'feedback_dismissed'
    | 'intent_updated'
    | 'synonym_updated'
    | 'evaluation_run'
    | 'model_promoted'
    | 'model_rollback'
    | 'settings_updated';
  actor: string;
  summary: string;
  modelVersion: string;
  timestamp: string;
}

export interface NlpLearningSettings {
  captureExecutionFeedback: boolean;
  requireEvaluationBeforePromotion: boolean;
  allowSynonymExpansion: boolean;
  minConfidenceThreshold: number;
  preferGeminiWhenAvailable: boolean;
}

export interface NlpStoreState {
  activeModelVersion: string;
  settings: NlpLearningSettings;
  NLPIntents: NlpIntentRecord[];
  NLPEntities: NlpEntityRecord[];
  NLPSynonyms: NlpSynonymRecord[];
  NLPVocabulary: NlpVocabularyRecord[];
  NLPTrainingExamples: NlpTrainingExampleRecord[];
  NLPFeedback: NlpFeedbackRecord[];
  NLPEvaluationRuns: NlpEvaluationRunRecord[];
  NLPModelVersions: NlpModelVersionRecord[];
  NLPLearningHistory: NlpLearningHistoryRecord[];
}

export interface NlpContextPayload {
  activeTab: string;
  activeDrawingName?: string;
  selectedNodeType?: WorkflowNodeType;
  nodeCount?: number;
}

export interface NlpInterpretStep {
  nodeType: WorkflowNodeType;
  label: string;
  sourcePort: 'out' | 'true' | 'false';
  connectFromStepIndex?: number;
  config: Record<string, any>;
}

export interface NlpInterpretProposal {
  id: string;
  rawUtterance: string;
  normalizedUtterance: string;
  targetModule: NlpTargetModule;
  intentId: string;
  intentName: string;
  confidence: number;
  extractedEntities: Record<string, string | number>;
  compatibleNodes: WorkflowNodeType[];
  steps: NlpInterpretStep[];
  summary: string;
  warnings: string[];
  validationErrors: string[];
  requiresConfirmation: boolean;
  engine: 'gemini' | 'nlp_core_deterministic';
  modelVersion: string;
}
