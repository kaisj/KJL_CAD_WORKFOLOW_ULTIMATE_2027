import { getAutoCadEntityMeta, matchesAutoCadEntityType } from './autocadEntities';
import { SIMULATED_ENTITIES, SIMULATED_LAYERS } from './mockDrawingContext';
import { getNodeDescriptor } from './nodeRegistry';
import type {
  BridgeConfig,
  NodeExecutionState,
  WorkflowDefinition,
  WorkflowEntitySnapshot,
  WorkflowLogEntry,
  WorkflowNode,
  WorkflowPayload,
  WorkflowRevertRecord,
} from './types';

// Node types that require a round-trip to the real AutoCAD bridge (.NET plugin).
// Everything else (logic, scripts, exports, manual inputs) is evaluated locally
// even when the bridge is active.
const BRIDGE_NODE_TYPES = new Set([
  'source_query_entities',
  'source_select_cad',
  'source_scan_blocks',
  'source_fetch_layers',
  'geom_polyline_points',
  'action_distribute_polyline',
  'action_transform_handles',
  'action_batch_modify',
  'action_create_layer',
  'action_colorize_blocks',
  'action_highlight_blocks',
  'action_clear_highlights',
  'action_replace_blocks',
  'action_purge_blocks',
  'action_drawing_cleanup',
  'qa_audit_standards',
  'action_sync_takeoff_mleaders',
  'action_edit_attributes',
  'action_cad_command',
  'action_cad_script',
  'output_zoom_entities',
  'output_cad_table',
]);

function emptyPayload(): WorkflowPayload {
  return {
    handles: [],
    entities: [],
    blockNames: [],
    blocks: [],
    layers: [],
    cleanupReport: null,
    summaryRows: [],
    count: 0,
    meta: {},
  };
}

function clonePayload(p: WorkflowPayload): WorkflowPayload {
  return JSON.parse(JSON.stringify(p));
}

function interpolateTokens(text: string, payload: WorkflowPayload): string {
  const handlesList = payload.handles.join(' ');
  const activeLayer = String(payload.meta.loopItem ?? payload.entities[0]?.layer ?? '0');
  return String(text || '')
    .replace(/\{\{layer\}\}/g, activeLayer)
    .replace(/\{\{loopItem\}\}/g, String(payload.meta.loopItem ?? activeLayer))
    .replace(/\{\{index\}\}/g, String(payload.meta.loopIndex ?? 1))
    .replace(/\{\{count\}\}/g, String(payload.count ?? payload.entities.length))
    .replace(/\{\{handles\}\}/g, handlesList)
    .replace(/<SELECTION>/g, handlesList || '(ssget)');
}

function matchWildcard(value: string, pattern: string): boolean {
  const p = pattern.trim();
  if (!p || p === '*') return true;
  const parts = p
    .split(/\s+ou\s+|,/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.some((part) => {
    const regexStr = '^' + part.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$';
    return new RegExp(regexStr, 'i').test(value);
  });
}

export interface ExecutionCallbacks {
  dryRun: boolean;
  bridgeConfig: BridgeConfig;
  signal: AbortSignal;
  onNodeState: (nodeId: string, state: NodeExecutionState) => void;
  onLog: (entry: WorkflowLogEntry) => void;
  onRevertRecord: (rec: WorkflowRevertRecord) => void;
  onPauseForConfirmation: (node: WorkflowNode, payload: WorkflowPayload) => Promise<boolean>;
  onExcelReady: (exportData: {
    nodeId: string;
    fileName: string;
    format: 'xlsx' | 'csv';
    rows: Array<Record<string, any>>;
  }) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createLog(
  node: WorkflowNode,
  status: NodeExecutionState['status'],
  message: string,
  dryRun: boolean,
  durationMs?: number,
  count?: number,
  detail?: string
): WorkflowLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
    nodeId: node.id,
    nodeLabel: node.label,
    status,
    durationMs,
    count,
    message,
    detail,
    isDryRun: dryRun,
  };
}

export async function runWorkflowPipeline(
  workflow: WorkflowDefinition,
  callbacks: ExecutionCallbacks
): Promise<void> {
  const { dryRun, bridgeConfig, signal } = callbacks;
  const nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));
  const incomingEdges = new Map<string, typeof workflow.edges>();
  const outgoingEdges = new Map<string, typeof workflow.edges>();

  workflow.nodes.forEach((n) => {
    incomingEdges.set(n.id, []);
    outgoingEdges.set(n.id, []);
  });
  workflow.edges.forEach((e) => {
    incomingEdges.get(e.target)?.push(e);
    outgoingEdges.get(e.source)?.push(e);
  });

  // Topological order (Kahn's algorithm)
  const inDegree = new Map<string, number>();
  workflow.nodes.forEach((n) => inDegree.set(n.id, incomingEdges.get(n.id)?.length ?? 0));
  const queue: string[] = workflow.nodes
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .map((n) => n.id);
  const orderedIds: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    orderedIds.push(curr);
    for (const edge of outgoingEdges.get(curr) ?? []) {
      const deg = (inDegree.get(edge.target) ?? 1) - 1;
      inDegree.set(edge.target, deg);
      if (deg === 0) queue.push(edge.target);
    }
  }
  workflow.nodes.forEach((n) => {
    if (!orderedIds.includes(n.id)) orderedIds.push(n.id);
  });

  // Reset all to queued
  orderedIds.forEach((id) => {
    callbacks.onNodeState(id, { nodeId: id, status: 'queued' });
  });

  const activeEdges = new Set<string>();
  const nodeOutputs = new Map<string, WorkflowPayload>();
  const skippedNodes = new Set<string>();
  const simEntities: WorkflowEntitySnapshot[] = JSON.parse(JSON.stringify(SIMULATED_ENTITIES));

  for (const nodeId of orderedIds) {
    if (signal.aborted) break;
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    // Check if all incoming edges are inactive (e.g., conditional branch not taken)
    const inEdges = incomingEdges.get(nodeId) ?? [];
    if (inEdges.length > 0 && inEdges.every((e) => !activeEdges.has(e.id))) {
      skippedNodes.add(nodeId);
      callbacks.onNodeState(nodeId, {
        nodeId,
        status: 'skipped',
        message: 'Branche non empruntée',
      });
      continue;
    }

    // Merge upstream payloads from active incoming edges
    let inputPayload = emptyPayload();
    for (const edge of inEdges) {
      if (!activeEdges.has(edge.id)) continue;
      const srcOut = nodeOutputs.get(edge.source);
      if (srcOut) {
        inputPayload = {
          ...inputPayload,
          handles: Array.from(new Set([...inputPayload.handles, ...srcOut.handles])),
          entities:
            inputPayload.entities.length === 0
              ? [...srcOut.entities]
              : [
                  ...inputPayload.entities,
                  ...srcOut.entities.filter(
                    (e) => !inputPayload.entities.some((x) => x.handle === e.handle)
                  ),
                ],
          blockNames: Array.from(new Set([...inputPayload.blockNames, ...srcOut.blockNames])),
          blocks: srcOut.blocks.length ? srcOut.blocks : inputPayload.blocks,
          layers: srcOut.layers.length ? srcOut.layers : inputPayload.layers,
          summaryRows: [...inputPayload.summaryRows, ...srcOut.summaryRows],
          cleanupReport: srcOut.cleanupReport ?? inputPayload.cleanupReport,
          meta: { ...inputPayload.meta, ...srcOut.meta },
        };
      }
    }
    inputPayload.count = inputPayload.entities.length || inputPayload.handles.length || inputPayload.summaryRows.length;

    // Bypass disabled nodes
    if (node.disabled) {
      nodeOutputs.set(nodeId, clonePayload(inputPayload));
      (outgoingEdges.get(nodeId) ?? []).forEach((e) => activeEdges.add(e.id));
      callbacks.onNodeState(nodeId, {
        nodeId,
        status: 'skipped',
        message: 'Nœud désactivé (bypass)',
        output: inputPayload,
      });
      callbacks.onLog(createLog(node, 'skipped', 'Nœud désactivé — flux relayé.', dryRun));
      continue;
    }

    const startedAt = performance.now();
    callbacks.onNodeState(nodeId, { nodeId, status: 'running', startedAt });
    await sleep(dryRun ? 190 : 120);
    if (signal.aborted) break;

    try {
      // Manual Pause Gate
      if (node.type === 'logic_pause') {
        const shouldWait = !dryRun || Boolean(node.config.requireConfirmationInDryRun);
        if (shouldWait) {
          callbacks.onNodeState(nodeId, {
            nodeId,
            status: 'waiting_confirm',
            message: node.config.promptMessage || 'Validation manuelle requise',
          });
          callbacks.onLog(
            createLog(
              node,
              'waiting_confirm',
              node.config.promptMessage || 'En attente de validation opérateur…',
              dryRun
            )
          );
          const approved = await callbacks.onPauseForConfirmation(node, inputPayload);
          if (!approved) {
            callbacks.onNodeState(nodeId, {
              nodeId,
              status: 'error',
              error: 'Interrompu par l’opérateur lors de la validation.',
            });
            callbacks.onLog(createLog(node, 'error', 'Pipeline arrêté par l’opérateur.', dryRun));
            return;
          }
        }
      }

      let outPayload = clonePayload(inputPayload);
      let branchTaken: 'out' | 'true' | 'false' = 'out';
      let message = 'Exécuté';

      // Execute against real AutoCAD Bridge if not dryRun and node is CAD-bound
      if (!dryRun && BRIDGE_NODE_TYPES.has(node.type)) {
        const entityMeta = node.config?.entityType
          ? getAutoCadEntityMeta(String(node.config.entityType))
          : null;
        const enrichedNode = entityMeta
          ? {
              ...node,
              config: {
                ...node.config,
                nativeDxfNames: entityMeta.dxfNames,
                nativeAcdbClass: entityMeta.acdbClass,
              },
            }
          : node;

        const resp = await fetch('/api/bridge/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            hostUrl: bridgeConfig.hostUrl,
            authToken: bridgeConfig.authToken,
            node: enrichedNode,
            inputPayload,
          }),
        });
        const bridgeData = await resp.json().catch(() => ({}));
        if (!resp.ok || !bridgeData.ok) {
          const faultErr: any = new Error(
            bridgeData.error || `Bridge AutoCAD inaccessible (${resp.status})`
          );
          faultErr.errorCode = bridgeData.errorCode;
          faultErr.stackTrace = bridgeData.stackTrace;
          faultErr.framework = bridgeData.framework;
          throw faultErr;
        }
        outPayload = bridgeData.output ?? outPayload;
        branchTaken = bridgeData.branchTaken ?? 'out';
        message = bridgeData.message || 'Exécuté sur AutoCAD Réel';
      } else {
        // Simulation execution per node type
        const result = executeNodeInSimulation(node, outPayload, simEntities);
        outPayload = result.payload;
        branchTaken = result.branchTaken ?? 'out';
        message = result.message;
        if (result.revertRecord) {
          callbacks.onRevertRecord(result.revertRecord);
        }
        if (node.type === 'output_export_excel') {
          callbacks.onExcelReady({
            nodeId: node.id,
            fileName: String(node.config.fileName || 'kjl_export'),
            format: node.config.format === 'csv' ? 'csv' : 'xlsx',
            rows: outPayload.summaryRows,
          });
        }
      }

      const durationMs = Math.round(performance.now() - startedAt);
      nodeOutputs.set(nodeId, outPayload);

      // Activate matching outgoing edges
      const desc = getNodeDescriptor(node.type);
      const hasMultiPorts = desc.outputs.length > 1;
      for (const edge of outgoingEdges.get(nodeId) ?? []) {
        if (!hasMultiPorts || edge.sourcePort === branchTaken) {
          activeEdges.add(edge.id);
        }
      }

      callbacks.onNodeState(nodeId, {
        nodeId,
        status: 'success',
        durationMs,
        processedCount: outPayload.count,
        message,
        output: outPayload,
        branchTaken,
      });
      callbacks.onLog(
        createLog(node, 'success', message, dryRun, durationMs, outPayload.count)
      );
    } catch (err: any) {
      const durationMs = Math.round(performance.now() - startedAt);
      const errMsg = err?.message || 'Erreur d’exécution du nœud';
      const detailParts = [
        err?.errorCode ? `Code: ${err.errorCode}` : '',
        err?.framework ? `Runtime: ${err.framework}` : '',
        err?.stackTrace || err?.stack || '',
      ]
        .filter(Boolean)
        .join('\n');

      console.error(`[KJL-WORKFLOW][ERROR][${node.label}] ${errMsg}`, detailParts);

      callbacks.onNodeState(nodeId, {
        nodeId,
        status: 'error',
        durationMs,
        error: errMsg,
      });
      callbacks.onLog(
        createLog(node, 'error', errMsg, dryRun, durationMs, undefined, detailParts || undefined)
      );

      if (node.onError === 'continue') {
        nodeOutputs.set(nodeId, inputPayload);
        (outgoingEdges.get(nodeId) ?? []).forEach((e) => activeEdges.add(e.id));
      } else {
        return;
      }
    }
  }
}

function executeNodeInSimulation(
  node: WorkflowNode,
  payload: WorkflowPayload,
  simEntities: WorkflowEntitySnapshot[]
): {
  payload: WorkflowPayload;
  branchTaken?: 'out' | 'true' | 'false';
  message: string;
  revertRecord?: WorkflowRevertRecord;
} {
  const cfg = node.config || {};

  switch (node.type) {
    case 'source_query_entities': {
      const layerFilter = String(cfg.layer || '*');
      const typeFilter = String(cfg.entityType || 'ALL').toUpperCase();
      const blockFilter = String(cfg.blockName || '');
      const maxResults = Number(cfg.maxResults || 500);

      const matched = simEntities
        .filter((e) => matchWildcard(e.layer || '', layerFilter))
        .filter((e) => matchesAutoCadEntityType(e.entityType, typeFilter))
        .filter((e) => !blockFilter || matchWildcard(e.blockName || '', blockFilter))
        .slice(0, maxResults);

      payload.entities = matched;
      payload.handles = matched.map((e) => e.handle);
      payload.blockNames = Array.from(
        new Set(matched.map((e) => e.blockName).filter((x): x is string => Boolean(x)))
      );
      payload.count = matched.length;
      return { payload, message: `${matched.length} entité(s) DWG capturée(s)` };
    }

    case 'source_select_cad': {
      const maxResults = Number(cfg.filters?.maxResults || 500);
      const sourceMode = String(cfg.source || 'current_selection');
      let matched = [...simEntities];
      if (sourceMode === 'current_selection') {
        matched = matched.slice(0, 6);
      } else if (sourceMode === 'current_view') {
        matched = matched.slice(0, 10);
      }
      if (Array.isArray(cfg.filters?.entityTypes) && cfg.filters.entityTypes.length > 0) {
        matched = matched.filter((e) =>
          cfg.filters.entityTypes.some((ft: string) => matchesAutoCadEntityType(e.entityType, ft))
        );
      }
      matched = matched.slice(0, maxResults);
      payload.entities = matched;
      payload.handles = matched.map((e) => e.handle);
      payload.count = matched.length;
      return { payload, message: `Sélection (${sourceMode}) : ${matched.length} objet(s)` };
    }

    case 'source_scan_blocks': {
      const blocksOnly = simEntities.filter((e) => e.entityType === 'BLOCK' && e.blockName);
      const counts = new Map<string, number>();
      blocksOnly.forEach((b) => {
        const name = b.blockName!;
        counts.set(name, (counts.get(name) ?? 0) + 1);
      });
      payload.entities = blocksOnly;
      payload.handles = blocksOnly.map((b) => b.handle);
      payload.blockNames = Array.from(counts.keys());
      payload.blocks = Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
      payload.summaryRows = payload.blocks.map((b) => ({ Bloc: b.name, Occurrences: b.count }));
      payload.count = blocksOnly.length;
      return { payload, message: `${counts.size} définition(s), ${blocksOnly.length} occurrence(s)` };
    }

    case 'source_fetch_layers': {
      const scale = Number(cfg.unitScale || 1);
      payload.layers = SIMULATED_LAYERS.map((l) => ({
        ...l,
        scaledLength: Number((l.totalLength * scale).toFixed(2)),
        scaledArea: Number((l.totalArea * scale * scale).toFixed(2)),
      }));
      payload.summaryRows = payload.layers.map((l) => ({
        Calque: l.name,
        Couleur: l.color,
        Epaisseur: l.lineweight,
        Longueur: l.scaledLength,
        Surface: l.scaledArea,
      }));
      payload.count = payload.layers.length;
      return { payload, message: `${payload.layers.length} calque(s) chargé(s)` };
    }

    case 'source_manual_handles': {
      const handles = String(cfg.handlesText || '')
        .split(/[\s,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const matched = simEntities.filter((e) => handles.includes(e.handle.toUpperCase()));
      payload.handles = handles;
      payload.entities =
        matched.length > 0
          ? matched
          : handles.map((h) => ({ handle: h, entityType: 'ENTITY', layer: '0', x: 0, y: 0, z: 0 }));
      payload.count = payload.handles.length;
      return { payload, message: `${payload.handles.length} handle(s) injecté(s)` };
    }

    case 'geom_polyline_points': {
      const polys = payload.entities.filter((e) => e.entityType === 'POLYLINE');
      const precision = Number(cfg.precision ?? 3);
      const rows: Array<Record<string, any>> = [];
      (polys.length > 0 ? polys : payload.entities).forEach((ent, i) => {
        const bx = ent.x ?? 0;
        const by = ent.y ?? 0;
        const bz = ent.z ?? 0;
        [0, 1, 2].forEach((vertexIdx) => {
          rows.push({
            Handle: ent.handle,
            Calque: ent.layer || '0',
            Sommet: vertexIdx + 1,
            X: Number((bx + vertexIdx * 12.5).toFixed(precision)),
            Y: Number((by + (vertexIdx % 2) * 4.2).toFixed(precision)),
            Z: Number(bz.toFixed(precision)),
            DistCumul: Number((vertexIdx * 13.18).toFixed(2)),
            EntiteIdx: i + 1,
          });
        });
      });
      payload.summaryRows = rows;
      payload.count = rows.length;
      return { payload, message: `${rows.length} sommet(s) XYZ extraits` };
    }

    case 'geom_offset_curve': {
      const dist = Number(cfg.distance || 0.5);
      const mult = cfg.side === 'both' ? 2 : 1;
      const created: WorkflowEntitySnapshot[] = [];
      payload.entities.forEach((e, idx) => {
        for (let s = 0; s < mult; s++) {
          const sign = s === 0 ? 1 : -1;
          created.push({
            ...e,
            handle: `OF${(0x2b00 + idx * 2 + s).toString(16).toUpperCase()}`,
            layer: cfg.targetLayer || e.layer,
            x: Number(((e.x ?? 0) + dist * sign).toFixed(3)),
            y: Number(((e.y ?? 0) + dist * sign).toFixed(3)),
          });
        }
      });
      payload.entities = created;
      payload.handles = created.map((c) => c.handle);
      payload.count = created.length;
      return {
        payload,
        message: `${created.length} courbe(s) décalée(s) (±${dist}m)`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots: [],
          createdHandles: created.map((c) => c.handle),
        },
      };
    }

    case 'action_distribute_polyline': {
      const step = Math.max(0.5, Number(cfg.step || 5));
      const mode = String(cfg.mode || 'fixed_step');
      const countTarget = mode === 'equal_division' ? Number(cfg.count || 10) : Math.max(3, Math.round(32 / step));
      const basePoly = payload.entities.find((e) => e.entityType === 'POLYLINE') ?? payload.entities[0];
      const baseX = basePoly?.x ?? 10;
      const baseY = basePoly?.y ?? 12;
      const prefix = String(cfg.numberPrefix || '');
      const pad = Number(cfg.padding || 2);
      const startNum = Number(cfg.startNumber || 1);

      const created: WorkflowEntitySnapshot[] = [];
      for (let i = 0; i < countTarget; i++) {
        const numVal = `${prefix}${String(startNum + i).padStart(pad, '0')}`;
        created.push({
          handle: `CAL${(0x3100 + i).toString(16).toUpperCase()}`,
          entityType: 'BLOCK',
          layer: String(cfg.layer || 'KJL_CALEPINAGE'),
          blockName: String(cfg.blockName || 'PT'),
          color: 'ByLayer',
          attributes: { [String(cfg.attrTag || 'NUM')]: numVal },
          x: Number((baseX + i * step).toFixed(3)),
          y: Number((baseY + Math.sin(i * 0.4) * 2.5).toFixed(3)),
          z: 0,
        });
      }
      payload.entities = created;
      payload.handles = created.map((c) => c.handle);
      payload.count = created.length;
      return {
        payload,
        message: `${created.length} bloc(s) "${cfg.blockName || 'PT'}" implanté(s)`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots: [],
          createdHandles: payload.handles,
        },
      };
    }

    case 'action_transform_handles': {
      const mode = String(cfg.transformMode || 'copy');
      const dx = Number(cfg.dx || 0);
      const dy = Number(cfg.dy || 0);
      const dz = Number(cfg.dz || 0);
      const copies = Math.max(1, Number(cfg.copyCount || 1));

      if (mode === 'erase') {
        const before = [...payload.entities];
        payload.entities = [];
        payload.handles = [];
        payload.count = 0;
        return {
          payload,
          message: `${before.length} entité(s) effacée(s)`,
          revertRecord: {
            nodeId: node.id,
            nodeLabel: node.label,
            timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
            snapshots: before,
          },
        };
      }

      if (mode === 'copy') {
        const created: WorkflowEntitySnapshot[] = [];
        for (let c = 1; c <= copies; c++) {
          payload.entities.forEach((e, idx) => {
            created.push({
              ...e,
              handle: `CP${(0x4100 + c * 100 + idx).toString(16).toUpperCase()}`,
              x: Number(((e.x ?? 0) + dx * c).toFixed(3)),
              y: Number(((e.y ?? 0) + dy * c).toFixed(3)),
              z: Number(((e.z ?? 0) + dz * c).toFixed(3)),
            });
          });
        }
        payload.entities = created;
        payload.handles = created.map((c) => c.handle);
        payload.count = created.length;
        return {
          payload,
          message: `${created.length} copie(s) créée(s) (Δ ${dx}, ${dy}, ${dz})`,
          revertRecord: {
            nodeId: node.id,
            nodeLabel: node.label,
            timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
            snapshots: [],
            createdHandles: payload.handles,
          },
        };
      }

      const before = JSON.parse(JSON.stringify(payload.entities));
      payload.entities = payload.entities.map((e) => ({
        ...e,
        x: mode === 'mirror' ? Number((-(e.x ?? 0) + 2 * Number(cfg.axisP1X || 0)).toFixed(3)) : Number(((e.x ?? 0) + dx).toFixed(3)),
        y: Number(((e.y ?? 0) + dy).toFixed(3)),
        z: Number(((e.z ?? 0) + dz).toFixed(3)),
      }));
      payload.count = payload.entities.length;
      return {
        payload,
        message: `${payload.count} entité(s) transformée(s) (${mode})`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots: before,
        },
      };
    }

    case 'action_batch_modify': {
      const snapshots = JSON.parse(JSON.stringify(payload.entities));
      payload.entities = payload.entities.map((e) => ({
        ...e,
        layer: cfg.targetLayer || e.layer,
        color: cfg.colorIndex ? String(cfg.colorIndex) : e.color,
        linetype: cfg.linetype || e.linetype,
        lineweight: cfg.lineweight || e.lineweight,
        linetypeScale: cfg.linetypeScale ?? e.linetypeScale,
      }));
      payload.count = payload.entities.length;
      return {
        payload,
        message: `${payload.count} entité(s) mise(s) à jour -> ${cfg.targetLayer || 'inchangé'}`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots,
        },
      };
    }

    case 'action_create_layer': {
      const layerName = interpolateTokens(String(cfg.layerName || 'KJL_STANDARD'), payload);
      payload.meta.createdLayer = layerName;
      return { payload, message: `Calque "${layerName}" standardisé (ACI ${cfg.colorIndex ?? 4})` };
    }

    case 'action_colorize_blocks': {
      const filter = String(cfg.blockFilter || '*');
      let updated = 0;
      payload.entities = payload.entities.map((e) => {
        if (e.entityType === 'BLOCK' && matchWildcard(e.blockName || '', filter)) {
          updated++;
          return { ...e, color: String(cfg.colorIndex ?? 1) };
        }
        return e;
      });
      return { payload, message: `${updated} bloc(s) colorisé(s) (ACI ${cfg.colorIndex ?? 1})` };
    }

    case 'action_highlight_blocks':
      return { payload, message: `${payload.entities.length} entité(s) en surbrillance (${cfg.haloColor || '#F59E0B'})` };

    case 'action_clear_highlights':
      return { payload, message: 'Surbrillances graphiques effacées' };

    case 'action_replace_blocks': {
      const sources = String(cfg.sourceBlockNamesText || '')
        .split(/[,;\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const target = String(cfg.targetBlockName || 'LAMPE_LED');
      const snapshots = JSON.parse(JSON.stringify(payload.entities));
      let replaced = 0;
      payload.entities = payload.entities.map((e) => {
        if (e.entityType === 'BLOCK' && (sources.length === 0 || sources.includes((e.blockName || '').toLowerCase()))) {
          replaced++;
          return { ...e, blockName: target };
        }
        return e;
      });
      payload.count = replaced;
      return {
        payload,
        message: `${replaced} bloc(s) remplacé(s) par "${target}"`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots,
        },
      };
    }

    case 'action_purge_blocks':
      payload.summaryRows = [
        { Bloc: 'OLD_CARTOUCHE_2022', Statut: cfg.previewOnly ? 'À purger' : 'Purgé' },
        { Bloc: 'TEMP_AXE_01', Statut: cfg.previewOnly ? 'À purger' : 'Purgé' },
      ];
      return {
        payload,
        message: cfg.previewOnly
          ? 'Aperçu purge : 2 définitions inutilisées détectées'
          : '2 définitions de blocs purgées',
      };

    case 'action_drawing_cleanup':
      payload.cleanupReport = {
        auditFixed: cfg.runAudit ? 3 : 0,
        overkillRemoved: cfg.runOverkill ? 14 : 0,
        purgedItems: cfg.runPurge ? 9 : 0,
        zeroLengthRemoved: cfg.removeZeroLength ? 2 : 0,
        emptyTextsRemoved: cfg.removeEmptyTexts ? 1 : 0,
      };
      return {
        payload,
        message: `Nettoyage DWG : ${payload.cleanupReport.overkillRemoved} doublons, ${payload.cleanupReport.purgedItems} purgés`,
      };

    case 'qa_audit_standards': {
      const prefix = String(cfg.requiredPrefix || 'KJL_');
      const forbidden = String(cfg.forbiddenLayers || '')
        .split(/[,;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const enforceByLayer = Boolean(cfg.enforceByLayerColor);

      const conforming: WorkflowEntitySnapshot[] = [];
      const issues: WorkflowEntitySnapshot[] = [];
      payload.entities.forEach((e) => {
        const layer = e.layer || '0';
        const isForbidden = forbidden.includes(layer.toLowerCase());
        const badColor = enforceByLayer && e.color && e.color !== 'ByLayer' && e.color !== '256';
        const badPrefix = prefix && !layer.startsWith(prefix) && !layer.startsWith('ELEC_') && !layer.startsWith('TOPO_');
        if (isForbidden || badColor || badPrefix) {
          issues.push(e);
        } else {
          conforming.push(e);
        }
      });

      const hasIssues = issues.length > Number(cfg.maxUnplacedIssues || 0);
      payload.entities = hasIssues ? issues : conforming;
      payload.handles = payload.entities.map((e) => e.handle);
      payload.summaryRows = issues.map((i) => ({
        Handle: i.handle,
        Calque: i.layer,
        Couleur: i.color,
        Anomalie: forbidden.includes((i.layer || '').toLowerCase())
          ? 'Calque interdit'
          : 'Couleur forcée (non ByLayer)',
      }));
      payload.count = payload.entities.length;
      return {
        payload,
        branchTaken: hasIssues ? 'false' : 'true',
        message: hasIssues
          ? `${issues.length} non-conformité(s) détectée(s) -> branche Non-conformes`
          : `100% conforme (${conforming.length} objets) -> branche Conformes`,
      };
    }

    case 'action_sync_takeoff_mleaders': {
      const scale = Number(cfg.unitScale || 1);
      const rows = SIMULATED_LAYERS.map((l) => ({
        Calque: l.name,
        Longueur_m: Number((l.totalLength * scale).toFixed(2)),
        Surface_m2: Number((l.totalArea * scale * scale).toFixed(2)),
        MLeaderSync: cfg.syncMLeaders ? 'OK' : 'Ignoré',
      }));
      payload.summaryRows = rows;
      payload.count = rows.length;
      return { payload, message: `Métré calculé sur ${rows.length} calques (MLeaders synchronisés)` };
    }

    case 'action_edit_attributes': {
      const tag = String(cfg.attributeTag || 'NUM');
      const mode = String(cfg.mode || 'renumber');
      const prefix = String(cfg.prefix || '');
      const suffix = String(cfg.suffix || '');
      const pad = Number(cfg.padding || 3);
      const startNum = Number(cfg.startNumber || 1);
      const snapshots = JSON.parse(JSON.stringify(payload.entities));
      let idx = 0;
      payload.entities = payload.entities.map((e) => {
        if (e.entityType !== 'BLOCK') return e;
        const currentVal = e.attributes?.[tag] ?? '';
        const nextVal =
          mode === 'renumber'
            ? `${prefix}${String(startNum + idx).padStart(pad, '0')}${suffix}`
            : mode === 'set_value'
            ? String(cfg.value || '')
            : `${prefix}${currentVal}${suffix}`;
        idx++;
        return {
          ...e,
          attributes: { ...(e.attributes || {}), [tag]: nextVal },
        };
      });
      payload.summaryRows = payload.entities
        .filter((e) => e.entityType === 'BLOCK')
        .map((e) => ({
          Handle: e.handle,
          Bloc: e.blockName,
          Tag: tag,
          Valeur: e.attributes?.[tag] ?? '',
        }));
      payload.count = idx;
      return {
        payload,
        message: `${idx} attribut(s) "${tag}" mis à jour`,
        revertRecord: {
          nodeId: node.id,
          nodeLabel: node.label,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
          snapshots,
        },
      };
    }

    case 'action_cad_command': {
      const resolvedArgs = interpolateTokens(String(cfg.argsText || ''), payload);
      payload.meta.lastCommand = `${cfg.command} ${resolvedArgs.replace(/\n/g, ' ')}`.trim();
      return {
        payload,
        message: `Commande ${cfg.command} exécutée (${cfg.outputCaptureMode || 'created'})`,
      };
    }

    case 'action_cad_script': {
      const resolvedScript = interpolateTokens(String(cfg.scriptText || ''), payload);
      payload.meta.lastScript = resolvedScript;
      const lineCount = resolvedScript.split('\n').filter((l) => l.trim()).length;
      return {
        payload,
        message: `Script ${cfg.scriptMode === 'scr_macro' ? '.SCR' : 'AutoLISP'} évalué (${lineCount} lignes)`,
      };
    }

    case 'script_python_node': {
      const code = String(cfg.pythonCode || '');
      const rows = payload.entities.map((e, idx) => ({
        Index: idx + 1,
        Handle: e.handle,
        Type: e.entityType,
        Calque: e.layer,
        X: Number((e.x ?? 0).toFixed(3)),
        Y: Number((e.y ?? 0).toFixed(3)),
        PythonTag: `PY-${String(idx + 1).padStart(3, '0')}`,
      }));
      payload.summaryRows = rows;
      payload.meta.pythonRuntime = cfg.runtime || 'pyautocad_com';
      payload.meta.pythonLines = code.split('\n').length;
      payload.count = rows.length;
      return {
        payload,
        message: `Python (${cfg.runtime || 'pyautocad_com'}) : OUT = ${rows.length} objet(s)`,
      };
    }

    case 'script_dotnet_dto': {
      payload.meta.dotnetEndpoint = cfg.endpoint;
      payload.meta.csharpHandler = cfg.csharpHandler;
      return {
        payload,
        message: `DTO envoyé à ${cfg.csharpHandler || 'KJLCadBridge'} (${payload.handles.length} handles)`,
      };
    }

    case 'logic_filter': {
      const blockSub = String(cfg.blockNameContains || '').toLowerCase();
      const layerSub = String(cfg.layerContains || '').toLowerCase();
      const typeFilter = String(cfg.entityType || 'ALL').toUpperCase();
      const filtered = payload.entities
        .filter((e) => !blockSub || (e.blockName || '').toLowerCase().includes(blockSub))
        .filter((e) => !layerSub || (e.layer || '').toLowerCase().includes(layerSub))
        .filter((e) => matchesAutoCadEntityType(e.entityType, typeFilter))
        .slice(0, Number(cfg.maxResults || 500));
      payload.entities = filtered;
      payload.handles = filtered.map((e) => e.handle);
      payload.count = filtered.length;
      return { payload, message: `Filtre conservé : ${filtered.length} objet(s)` };
    }

    case 'logic_condition': {
      const metric = String(cfg.metric || 'count');
      const op = String(cfg.operator || '>');
      const threshold = Number(cfg.threshold ?? 0);
      const val =
        metric === 'layers_count'
          ? payload.layers.length
          : metric === 'blocks_count'
          ? payload.blocks.length
          : payload.count;
      let passed = false;
      if (op === '>') passed = val > threshold;
      else if (op === '>=') passed = val >= threshold;
      else if (op === '==') passed = val === threshold;
      else if (op === '!=') passed = val !== threshold;
      else if (op === '<') passed = val < threshold;
      else if (op === '<=') passed = val <= threshold;

      return {
        payload,
        branchTaken: passed ? 'true' : 'false',
        message: `Condition (${val} ${op} ${threshold}) -> ${passed ? 'Oui (True)' : 'Non (False)'}`,
      };
    }

    case 'logic_foreach': {
      const iterateOver = String(cfg.iterateOver || 'layers');
      const items =
        iterateOver === 'blocks'
          ? payload.blockNames.length
            ? payload.blockNames
            : ['PT', 'LAMPE_LED']
          : iterateOver === 'entities'
          ? payload.handles
          : payload.layers.length
          ? payload.layers.map((l) => l.name)
          : SIMULATED_LAYERS.map((l) => l.name);
      const maxIter = Math.min(items.length, Number(cfg.maxIterations || 25));
      payload.meta.loopItem = items[0] ?? '0';
      payload.meta.loopIndex = maxIter;
      payload.meta.loopItems = items.slice(0, maxIter);
      return {
        payload,
        message: `Boucle ${iterateOver} : ${maxIter} itération(s) ({{loopItem}} prêt)`,
      };
    }

    case 'logic_pause':
      return { payload, message: 'Validation opérateur confirmée' };

    case 'output_zoom_entities':
      return { payload, message: `Zoom AutoCAD cadré sur ${payload.handles.length} entité(s)` };

    case 'output_cad_table':
      return {
        payload,
        message: `Tableau "${cfg.title || 'NOMENCLATURE'}" inséré (${payload.summaryRows.length} lignes)`,
      };

    case 'output_export_excel': {
      const mode = String(cfg.exportMode || 'auto');
      let rows: Array<Record<string, any>> = [];
      if (mode === 'coordinates' || (mode === 'auto' && payload.entities.length > 0 && payload.summaryRows.length === 0)) {
        rows = payload.entities.map((e, i) => ({
          Index: i + 1,
          Handle: e.handle,
          Type: e.entityType || 'ENTITY',
          Bloc: e.blockName || '',
          Calque: e.layer || '0',
          X: Number((e.x ?? 0).toFixed(3)),
          Y: Number((e.y ?? 0).toFixed(3)),
          Z: Number((e.z ?? 0).toFixed(3)),
        }));
      } else if (payload.summaryRows.length > 0) {
        rows = payload.summaryRows;
      } else {
        rows = payload.entities.map((e, i) => ({
          Index: i + 1,
          Handle: e.handle,
          Type: e.entityType || '',
          Calque: e.layer || '',
          Bloc: e.blockName || '',
        }));
      }
      payload.summaryRows = rows;
      payload.count = rows.length;
      return {
        payload,
        message: `Export ${String(cfg.format || 'xlsx').toUpperCase()} prêt (${rows.length} ligne(s))`,
      };
    }

    case 'output_summary_report':
    default:
      return {
        payload,
        message: `Synthèse "${cfg.reportTitle || 'Bilan'}" : ${payload.count} élément(s) consolidé(s)`,
      };
  }
}
