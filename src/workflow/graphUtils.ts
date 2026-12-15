import * as XLSX from 'xlsx';
import { getNodeDescriptor } from './nodeRegistry';
import type { PgpAliasEntry, WorkflowDefinition, WorkflowEdge, WorkflowNode } from './types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36).slice(-4)}`;
}

/**
 * Organizes workflow nodes into clean topological columns (left-to-right Dynamo style).
 */
export function autoLayoutWorkflow(workflow: WorkflowDefinition): WorkflowDefinition {
  if (workflow.nodes.length === 0) return workflow;

  const incomingCount = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  workflow.nodes.forEach((n) => {
    incomingCount.set(n.id, 0);
    outgoing.set(n.id, []);
  });
  workflow.edges.forEach((e) => {
    if (incomingCount.has(e.target) && outgoing.has(e.source)) {
      incomingCount.set(e.target, (incomingCount.get(e.target) ?? 0) + 1);
      outgoing.get(e.source)!.push(e.target);
    }
  });

  const depth = new Map<string, number>();
  const queue: string[] = [];
  workflow.nodes.forEach((n) => {
    if ((incomingCount.get(n.id) ?? 0) === 0) {
      depth.set(n.id, 0);
      queue.push(n.id);
    }
  });

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currDepth = depth.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      const nextDepth = Math.max(depth.get(next) ?? 0, currDepth + 1);
      depth.set(next, nextDepth);
      if (!queue.includes(next)) {
        queue.push(next);
      }
    }
  }

  // Fallback for disconnected cycles
  workflow.nodes.forEach((n) => {
    if (!depth.has(n.id)) depth.set(n.id, 0);
  });

  const columns = new Map<number, WorkflowNode[]>();
  workflow.nodes.forEach((n) => {
    const col = depth.get(n.id) ?? 0;
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col)!.push(n);
  });

  const positioned = new Map<string, { x: number; y: number }>();
  Array.from(columns.keys())
    .sort((a, b) => a - b)
    .forEach((colIdx) => {
      const colNodes = columns.get(colIdx)!;
      colNodes.sort((a, b) => a.y - b.y);
      colNodes.forEach((node, rowIdx) => {
        positioned.set(node.id, {
          x: 60 + colIdx * 320,
          y: 80 + rowIdx * 185,
        });
      });
    });

  return {
    ...workflow,
    nodes: workflow.nodes.map((n) => ({
      ...n,
      ...(positioned.get(n.id) ?? { x: n.x, y: n.y }),
    })),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Merges a template/snippet cleanly into an existing workflow canvas without ID collisions.
 */
export function mergeSnippetIntoWorkflow(
  current: WorkflowDefinition,
  snippet: WorkflowDefinition
): { updated: WorkflowDefinition; addedNodes: WorkflowNode[] } {
  const idMap = new Map<string, string>();
  const maxY = current.nodes.reduce((max, n) => Math.max(max, n.y), 40);
  const minSnippetY = snippet.nodes.reduce((min, n) => Math.min(min, n.y), Infinity);
  const yOffset = current.nodes.length > 0 ? maxY + 210 - (Number.isFinite(minSnippetY) ? minSnippetY : 0) : 0;

  const addedNodes: WorkflowNode[] = snippet.nodes.map((n) => {
    const newId = uid('n');
    idMap.set(n.id, newId);
    return {
      ...JSON.parse(JSON.stringify(n)),
      id: newId,
      x: n.x,
      y: Math.max(60, n.y + yOffset),
    };
  });

  const addedEdges: WorkflowEdge[] = snippet.edges
    .filter((e) => idMap.has(e.source) && idMap.has(e.target))
    .map((e) => ({
      id: uid('e'),
      source: idMap.get(e.source)!,
      sourcePort: e.sourcePort,
      target: idMap.get(e.target)!,
      targetPort: 'in',
    }));

  return {
    updated: {
      ...current,
      nodes: [...current.nodes, ...addedNodes],
      edges: [...current.edges, ...addedEdges],
      updatedAt: new Date().toISOString(),
    },
    addedNodes,
  };
}

/**
 * Parses an Autodesk acad.pgp file into alias -> command entries.
 */
export function parsePgpFileContent(content: string): PgpAliasEntry[] {
  const entries: PgpAliasEntry[] = [];
  const seen = new Set<string>();

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    const match = /^([A-Za-z0-9_-]+)\s*,\s*\*([^\s;]+)/.exec(line);
    if (!match) continue;
    const alias = match[1].toUpperCase();
    const rawCmd = match[2].trim();
    const command = rawCmd.startsWith('_') ? rawCmd : `_.${rawCmd.toUpperCase()}`;
    if (!seen.has(alias)) {
      seen.add(alias);
      entries.push({ alias, command, description: 'Importé depuis .pgp' });
    }
  }
  return entries;
}

/**
 * Generates and downloads an actual .xlsx or .csv file using SheetJS (xlsx).
 */
export function downloadRowsAsSpreadsheet(
  rows: Array<Record<string, any>>,
  fileName: string,
  format: 'xlsx' | 'csv' = 'xlsx'
): void {
  const safeName = (fileName || 'kjl_export_autocad').replace(/[^a-zA-Z0-9_-]/g, '_');
  const data = rows.length > 0 ? rows : [{ Message: 'Aucune donnée exportée' }];
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'KJL_AutoCAD');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(worksheet, { FS: ';' });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  } else {
    XLSX.writeFile(workbook, `${safeName}.xlsx`);
  }
}

export function createNodeFromType(
  type: WorkflowNode['type'],
  x: number,
  y: number,
  customLabel?: string,
  configOverride?: Record<string, any>
): WorkflowNode {
  const desc = getNodeDescriptor(type);
  return {
    id: uid('n'),
    type,
    label: customLabel || desc.label,
    x: Math.round(x / 20) * 20,
    y: Math.round(y / 20) * 20,
    config: {
      ...JSON.parse(JSON.stringify(desc.defaultConfig)),
      ...(configOverride ?? {}),
    },
  };
}
