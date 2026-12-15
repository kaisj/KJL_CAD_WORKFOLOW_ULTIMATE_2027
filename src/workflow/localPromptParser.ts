import { detectAutoCadEntityTypeFromText } from './autocadEntities';
import { getNodeDescriptor } from './nodeRegistry';
import type { LearnedNlpRule, WorkflowNodeType } from './types';

export interface ParsedNlpStep {
  nodeType: WorkflowNodeType;
  label: string;
  sourcePort: 'out' | 'true' | 'false';
  connectFromStepIndex?: number;
  config: Record<string, any>;
}

export interface NlpParseResult {
  workflowName: string;
  summary: string;
  steps: ParsedNlpStep[];
  warnings: string[];
  engine: 'gemini' | 'local_deterministic' | 'learned_rule';
}

const RISKY_TYPES = new Set<WorkflowNodeType>([
  'action_drawing_cleanup',
  'action_purge_blocks',
  'action_replace_blocks',
]);

/**
 * Deterministic local parser for French/English AutoCAD workflow prompts.
 * Serves both as instant offline fallback and rule-based matcher.
 */
export function parsePromptDeterministically(
  prompt: string,
  options: {
    learnedRules?: LearnedNlpRule[];
    insertSafetyPause?: boolean;
  } = {}
): NlpParseResult {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();
  const warnings: string[] = [];

  // 1. Check learned user rules first
  for (const rule of options.learnedRules ?? []) {
    if (lower.includes(rule.pattern.toLowerCase())) {
      return {
        workflowName: `Règle : ${rule.pattern}`,
        summary: `Correspondance avec la règle mémorisée « ${rule.pattern} » (${rule.steps.length} briques).`,
        steps: rule.steps.map((s, idx) => ({
          ...s,
          connectFromStepIndex: idx > 0 ? idx - 1 : undefined,
        })),
        warnings: [],
        engine: 'learned_rule',
      };
    }
  }

  const steps: ParsedNlpStep[] = [];
  const pushStep = (
    nodeType: WorkflowNodeType,
    configOverride: Record<string, any> = {},
    customLabel?: string
  ) => {
    const desc = getNodeDescriptor(nodeType);
    const shouldInsertPause =
      options.insertSafetyPause &&
      (RISKY_TYPES.has(nodeType) ||
        (nodeType === 'action_transform_handles' && configOverride.transformMode === 'erase'));

    if (shouldInsertPause && steps.length > 0 && steps[steps.length - 1].nodeType !== 'logic_pause') {
      const pauseDesc = getNodeDescriptor('logic_pause');
      steps.push({
        nodeType: 'logic_pause',
        label: pauseDesc.label,
        sourcePort: 'out',
        connectFromStepIndex: steps.length - 1,
        config: {
          ...pauseDesc.defaultConfig,
          promptMessage: `Confirmer l’étape critique « ${customLabel || desc.label} » ?`,
        },
      });
    }

    steps.push({
      nodeType,
      label: customLabel || desc.label,
      sourcePort: 'out',
      connectFromStepIndex: steps.length > 0 ? steps.length - 1 : undefined,
      config: { ...JSON.parse(JSON.stringify(desc.defaultConfig)), ...configOverride },
    });
  };

  // Detect Source
  if (lower.includes('sélection') || lower.includes('selection')) {
    pushStep('source_select_cad', {
      source: lower.includes('tout') || lower.includes('all') ? 'all' : 'current_selection',
    });
  } else if (lower.includes('scanner') && lower.includes('bloc')) {
    pushStep('source_scan_blocks');
  } else if (lower.includes('calque') && (lower.includes('lire') || lower.includes('métré') || lower.includes('metre'))) {
    pushStep('source_fetch_layers', { includeTakeoff: true });
  } else {
    const layerMatch = /(?:calque|layer)\s+["']?([A-Za-z0-9_*-]+)["']?/i.exec(clean);
    const entityType = detectAutoCadEntityTypeFromText(clean) || 'ALL';
    pushStep('source_query_entities', {
      layer: layerMatch ? layerMatch[1] : '*',
      entityType,
    });
  }

  // Detect Filter
  const quotedBlock = /(?:bloc|block)s?\s+["']([^"']+)["']/i.exec(clean);
  const detectedType = detectAutoCadEntityTypeFromText(clean);
  if (quotedBlock || lower.includes('filtr') || (detectedType && detectedType !== 'ALL')) {
    pushStep(
      'logic_filter',
      {
        blockNameContains: quotedBlock ? quotedBlock[1] : lower.includes('pt') ? 'PT' : '',
        entityType: quotedBlock ? 'BLOCK' : detectedType || 'ALL',
      },
      quotedBlock ? `Filtrer "${quotedBlock[1]}"` : 'Filtrer Contexte'
    );
  }

  // Detect Loop
  if (lower.includes('boucle') || lower.includes('chaque calque') || lower.includes('for each')) {
    pushStep('logic_foreach', {
      iterateOver: lower.includes('bloc') ? 'blocks' : 'layers',
    });
  }

  // Detect Geometry / Calepinage
  if (lower.includes('calepin') || lower.includes('distrib') || lower.includes('implanter')) {
    const stepMatch = /(\d+(?:\.\d+)?)\s*m/i.exec(clean);
    pushStep('action_distribute_polyline', {
      step: stepMatch ? Number(stepMatch[1]) : 5,
      autoNumber: true,
    });
  }

  if (lower.includes('sommet') || lower.includes('vertices')) {
    pushStep('geom_polyline_points');
  }

  if (lower.includes('décal') || lower.includes('offset')) {
    const distMatch = /(\d+(?:\.\d+)?)\s*m?/i.exec(clean);
    pushStep('geom_offset_curve', { distance: distMatch ? Number(distMatch[1]) : 0.5 });
  }

  // Detect Transform
  if (lower.includes('copier') || lower.includes('déplacer') || lower.includes('miroir') || lower.includes('effacer')) {
    const mode = lower.includes('miroir')
      ? 'mirror'
      : lower.includes('déplacer')
      ? 'move'
      : lower.includes('effacer')
      ? 'erase'
      : 'copy';
    pushStep('action_transform_handles', { transformMode: mode });
  }

  // Detect Replace / Colorize / Attributes
  if (lower.includes('remplacer') && lower.includes('bloc')) {
    pushStep('action_replace_blocks');
  }
  if (lower.includes('color')) {
    pushStep('action_colorize_blocks');
  }
  if (lower.includes('attribut') || lower.includes('renumérot') || lower.includes('renumerot')) {
    pushStep('action_edit_attributes', { mode: 'renumber' });
  }

  // Detect Python / LISP / AutoCAD command
  if (lower.includes('python')) {
    pushStep('script_python_node');
  }
  if (lower.includes('lisp') || lower.includes('macro')) {
    pushStep('action_cad_script');
  }
  if (lower.includes('purge') || lower.includes('nettoy') || lower.includes('overkill')) {
    pushStep('action_drawing_cleanup', { runPurge: true, runOverkill: lower.includes('overkill') });
  }
  if (lower.includes('audit') || lower.includes('charte') || lower.includes('qa')) {
    pushStep('qa_audit_standards');
  }
  if (lower.includes('métré') || lower.includes('metre') || lower.includes('mleader')) {
    pushStep('action_sync_takeoff_mleaders');
  }

  // Detect Outputs
  if (lower.includes('tableau') && (lower.includes('cad') || lower.includes('dwg') || lower.includes('autocad'))) {
    pushStep('output_cad_table');
  }
  if (lower.includes('excel') || lower.includes('csv') || lower.includes('coordonnées') || lower.includes('coordonnees')) {
    const isCoords = lower.includes('coordonnée') || lower.includes('coordonnee') || lower.includes('xyz');
    pushStep('output_export_excel', {
      format: lower.includes('csv') ? 'csv' : 'xlsx',
      exportMode: isCoords ? 'coordinates' : 'auto',
    });
  }
  if (lower.includes('zoom')) {
    pushStep('output_zoom_entities');
  }

  if (steps.length <= 1) {
    warnings.push(
      'Peu d’actions explicites détectées par le parseur local ; ajoutez ou ajustez les briques directement sur le canevas.'
    );
    pushStep('output_summary_report');
  }

  return {
    workflowName: clean.length > 48 ? `${clean.slice(0, 48)}…` : clean || 'Workflow NLP',
    summary: `Pipeline généré localement (${steps.length} briques). Modifiez librement les paramètres et câblages.`,
    steps,
    warnings,
    engine: 'local_deterministic',
  };
}
