export type WorkflowNodeCategory =
  | 'source'
  | 'geometry'
  | 'action'
  | 'script'
  | 'logic'
  | 'output';

export type WorkflowNodeType =
  // Sources & Selection
  | 'source_query_entities'
  | 'source_select_cad'
  | 'source_scan_blocks'
  | 'source_fetch_layers'
  | 'source_manual_handles'
  // Geometry & Parametric
  | 'geom_polyline_points'
  | 'geom_offset_curve'
  | 'action_distribute_polyline'
  | 'action_transform_handles'
  // Layers, Blocks & Standards Actions
  | 'action_batch_modify'
  | 'action_create_layer'
  | 'action_colorize_blocks'
  | 'action_highlight_blocks'
  | 'action_clear_highlights'
  | 'action_drawing_cleanup'
  | 'action_purge_blocks'
  | 'action_replace_blocks'
  | 'action_sync_takeoff_mleaders'
  | 'action_edit_attributes'
  | 'qa_audit_standards'
  // Manual Scripting, Commands & Bridge
  | 'action_cad_command'
  | 'action_cad_script'
  | 'script_python_node'
  | 'script_dotnet_dto'
  // Logic & Control Flow
  | 'logic_filter'
  | 'logic_condition'
  | 'logic_foreach'
  | 'logic_pause'
  // Outputs & Deliverables
  | 'output_zoom_entities'
  | 'output_cad_table'
  | 'output_export_excel'
  | 'output_summary_report';

export type WorkflowPortId = 'in' | 'out' | 'true' | 'false';

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  label: string;
  x: number;
  y: number;
  disabled?: boolean;
  onError?: 'stop' | 'continue';
  notes?: string;
  config: Record<string, any>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  sourcePort: 'out' | 'true' | 'false';
  target: string;
  targetPort: 'in';
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  category?: string;
  routingMode?: 'bezier' | 'orthogonal';
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  updatedAt: string;
  isTemplate?: boolean;
  isPinned?: boolean;
  generatedFromPrompt?: string;
  generatedAt?: string;
}

export type NodeRunStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'waiting_confirm'
  | 'success'
  | 'skipped'
  | 'error';

export interface WorkflowEntitySnapshot {
  handle: string;
  entityType?: string;
  layer?: string;
  color?: string;
  linetype?: string;
  lineweight?: string;
  linetypeScale?: number;
  blockName?: string | null;
  length?: number;
  area?: number;
  attributes?: Record<string, string>;
  x?: number;
  y?: number;
  z?: number;
}

export interface WorkflowPayload {
  handles: string[];
  entities: WorkflowEntitySnapshot[];
  blockNames: string[];
  blocks: Array<Record<string, any>>;
  layers: Array<Record<string, any>>;
  cleanupReport?: Record<string, any> | null;
  summaryRows: Array<Record<string, any>>;
  count: number;
  meta: Record<string, any>;
}

export interface WorkflowRevertRecord {
  nodeId: string;
  nodeLabel: string;
  timestamp: string;
  snapshots: WorkflowEntitySnapshot[];
  createdHandles?: string[];
}

export interface NodeExecutionState {
  nodeId: string;
  status: NodeRunStatus;
  startedAt?: number;
  durationMs?: number;
  processedCount?: number;
  message?: string;
  error?: string;
  output?: WorkflowPayload;
  branchTaken?: 'out' | 'true' | 'false';
}

export interface WorkflowLogEntry {
  id: string;
  timestamp: string;
  nodeId: string;
  nodeLabel: string;
  status: NodeRunStatus;
  durationMs?: number;
  count?: number;
  message: string;
  detail?: string;
  isDryRun?: boolean;
}

export interface WorkflowPortSpec {
  id: 'out' | 'true' | 'false';
  label: string;
  dataType?: string;
}

export interface WorkflowNodeDescriptor {
  type: WorkflowNodeType;
  category: WorkflowNodeCategory;
  label: string;
  shortDesc: string;
  studioTag: string;
  hasInput: boolean;
  inputLabel?: string;
  outputs: WorkflowPortSpec[];
  defaultConfig: Record<string, any>;
  flowContract: {
    inputs: string;
    operation: string;
    outputs: string;
    tip: string;
    recommendedNext: WorkflowNodeType[];
  };
  aiConfigHint: string;
}

export interface PgpAliasEntry {
  alias: string;
  command: string;
  description?: string;
}

export interface CadCommandPreset {
  id: string;
  name: string;
  command: string;
  argsText: string;
  selectionMode: 'pickfirst' | 'none';
  outputCaptureMode: 'created' | 'modified' | 'merged' | 'upstream';
  description: string;
}

export interface LearnedNlpRule {
  id: string;
  pattern: string;
  description: string;
  steps: Array<{
    nodeType: WorkflowNodeType;
    label: string;
    sourcePort: 'out' | 'true' | 'false';
    config: Record<string, any>;
  }>;
  createdAt: string;
}

export type AutoCadTargetRange =
  | '2015'
  | '2016-2020'
  | '2021-2024'
  | '2025-2026'
  | '2027';

export interface BridgeConfig {
  hostUrl: string;
  targetAutoCadVersion: AutoCadTargetRange;
  authToken?: string;
}

export interface BridgeTerminalEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  source: string;
  message: string;
  detail?: string;
  errorCode?: string;
  framework?: string;
}

export interface BridgeProbeResult {
  connected: boolean;
  hostUrl: string;
  activeDocument?: string;
  acadVersion?: string;
  targetFramework?: string;
  isCivil3D?: boolean;
  latencyMs?: number;
  error?: string;
  checkedAt: string;
}
