import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Grid,
  LayoutGrid,
  LocateFixed,
  Maximize2,
  PauseCircle,
  Plus,
  Search,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CATEGORY_META,
  getNodeDescriptor,
  WORKFLOW_NODE_DESCRIPTORS,
} from '../../workflow/nodeRegistry';
import type {
  NodeExecutionState,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeType,
} from '../../workflow/types';

const NODE_WIDTH = 264;
const NODE_MIN_HEIGHT = 112;

interface WorkflowGraphCanvasProps {
  workflow: WorkflowDefinition;
  selectedNodeId: string | null;
  nodeStates: Record<string, NodeExecutionState>;
  isRunning: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number, commit?: boolean) => void;
  onConnectPorts: (sourceId: string, sourcePort: 'out' | 'true' | 'false', targetId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onToggleDisableNode: (nodeId: string) => void;
  onAddNodeAt: (type: WorkflowNodeType, x: number, y: number) => void;
  onQuickChainNode: (
    sourceId: string,
    sourcePort: 'out' | 'true' | 'false',
    targetType: WorkflowNodeType
  ) => void;
  onAutoLayout: () => void;
  onToggleRoutingMode: () => void;
}

function getPortPosition(
  node: WorkflowNode,
  side: 'in' | 'out' | 'true' | 'false'
): { x: number; y: number } {
  if (side === 'in') {
    return { x: node.x, y: node.y + 52 };
  }
  const desc = getNodeDescriptor(node.type);
  if (desc.outputs.length <= 1) {
    return { x: node.x + NODE_WIDTH, y: node.y + 52 };
  }
  const idx = desc.outputs.findIndex((o) => o.id === side);
  return {
    x: node.x + NODE_WIDTH,
    y: node.y + (idx <= 0 ? 44 : 74),
  };
}

function buildWirePath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  mode: 'bezier' | 'orthogonal'
): string {
  if (mode === 'orthogonal') {
    const mx = sx + (tx - sx) * 0.5;
    if (tx >= sx + 24) {
      return `M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ty} L ${tx} ${ty}`;
    }
    const offset = 36;
    const midY = (sy + ty) / 2;
    return `M ${sx} ${sy} L ${sx + offset} ${sy} L ${sx + offset} ${midY} L ${tx - offset} ${midY} L ${tx - offset} ${ty} L ${tx} ${ty}`;
  }
  const dx = Math.max(52, Math.abs(tx - sx) * 0.45);
  return `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
}

function summarizeNodeConfig(node: WorkflowNode): string {
  const c = node.config || {};
  switch (node.type) {
    case 'source_query_entities':
      return `Calque: ${c.layer || '*'} · Type: ${c.entityType || 'ALL'}`;
    case 'source_select_cad':
      return `Source: ${c.source || 'current_selection'}`;
    case 'action_batch_modify':
      return `Calque -> ${c.targetLayer || 'inchangé'} · ACI ${c.colorIndex ?? 'ByLayer'}`;
    case 'action_transform_handles':
      return `${String(c.transformMode || 'copy').toUpperCase()} · Δ(${c.dx ?? 0}, ${c.dy ?? 0}, ${c.dz ?? 0})`;
    case 'action_distribute_polyline':
      return `Bloc ${c.blockName || 'PT'} · Pas ${c.step ?? 5}m · ${c.mode || 'fixed_step'}`;
    case 'action_cad_command':
      return `CMD: ${c.command || '_.LINE'} (${c.selectionMode || 'pickfirst'})`;
    case 'action_cad_script':
      return String(c.scriptText || '').split('\n').slice(0, 2).join(' ').slice(0, 48);
    case 'script_python_node': {
      const lines = String(c.pythonCode || '').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
      return lines[0]?.slice(0, 44) || 'Python IN[0] -> OUT';
    }
    case 'script_dotnet_dto':
      return String(c.csharpHandler || 'KJLCadBridge');
    case 'logic_filter':
      return `Bloc: ${c.blockNameContains || '*'} · Calque: ${c.layerContains || '*'}`;
    case 'logic_condition':
      return `${c.metric || 'count'} ${c.operator || '>'} ${c.threshold ?? 0}`;
    case 'logic_foreach':
      return `Itérer sur ${c.iterateOver || 'layers'} (max ${c.maxIterations ?? 25})`;
    case 'output_export_excel':
      return `${String(c.format || 'xlsx').toUpperCase()} · Mode ${c.exportMode || 'auto'}`;
    case 'qa_audit_standards':
      return `Préfixe ${c.requiredPrefix || 'KJL_'} · ByLayer ${c.enforceByLayerColor ? 'Oui' : 'Non'}`;
    default:
      return getNodeDescriptor(node.type).studioTag;
  }
}

export const WorkflowGraphCanvas: React.FC<WorkflowGraphCanvasProps> = ({
  workflow,
  selectedNodeId,
  nodeStates,
  isRunning,
  onSelectNode,
  onMoveNode,
  onConnectPorts,
  onDeleteEdge,
  onDeleteNode,
  onDuplicateNode,
  onToggleDisableNode,
  onAddNodeAt,
  onQuickChainNode,
  onAutoLayout,
  onToggleRoutingMode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [expandedWatchNodes, setExpandedWatchNodes] = useState<Record<string, boolean>>({});

  // Dragging state
  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [connecting, setConnecting] = useState<{
    sourceId: string;
    sourcePort: 'out' | 'true' | 'false';
    mouseX: number;
    mouseY: number;
  } | null>(null);

  const [quickChainMenu, setQuickChainMenu] = useState<{
    sourceId: string;
    sourcePort: 'out' | 'true' | 'false';
    x: number;
    y: number;
  } | null>(null);
  const [quickChainSearch, setQuickChainSearch] = useState('');

  const screenToGraph = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const handleFitView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || workflow.nodes.length === 0) {
      setPan({ x: 40, y: 40 });
      setZoom(1);
      return;
    }
    const minX = Math.min(...workflow.nodes.map((n) => n.x));
    const minY = Math.min(...workflow.nodes.map((n) => n.y));
    const maxX = Math.max(...workflow.nodes.map((n) => n.x + NODE_WIDTH));
    const maxY = Math.max(...workflow.nodes.map((n) => n.y + NODE_MIN_HEIGHT + 30));
    const spanW = Math.max(300, maxX - minX + 120);
    const spanH = Math.max(240, maxY - minY + 120);
    const nextZoom = Math.min(1.15, Math.max(0.35, Math.min(rect.width / spanW, rect.height / spanH)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((rect.width - (maxX + minX) * nextZoom) / 2),
      y: Math.round((rect.height - (maxY + minY) * nextZoom) / 2),
    });
  }, [workflow.nodes]);

  const effectiveSelectedNodes = useMemo(() => {
    const idSet = new Set<string>(multiSelectedIds);
    if (selectedNodeId) idSet.add(selectedNodeId);
    return workflow.nodes.filter((n) => idSet.has(n.id));
  }, [workflow.nodes, multiSelectedIds, selectedNodeId]);

  const handleCenterSelection = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || effectiveSelectedNodes.length === 0) return;
    const minX = Math.min(...effectiveSelectedNodes.map((n) => n.x));
    const minY = Math.min(...effectiveSelectedNodes.map((n) => n.y));
    const maxX = Math.max(...effectiveSelectedNodes.map((n) => n.x + NODE_WIDTH));
    const maxY = Math.max(...effectiveSelectedNodes.map((n) => n.y + NODE_MIN_HEIGHT + 30));

    let nextZoom = zoom;
    if (effectiveSelectedNodes.length === 1) {
      nextZoom = Math.max(0.85, Math.min(1.1, zoom));
    } else {
      const spanW = Math.max(300, maxX - minX + 140);
      const spanH = Math.max(240, maxY - minY + 140);
      nextZoom = Math.min(1.15, Math.max(0.4, Math.min(rect.width / spanW, rect.height / spanH)));
    }
    const roundedZoom = Number(nextZoom.toFixed(2));
    setZoom(roundedZoom);
    setPan({
      x: Math.round((rect.width - (maxX + minX) * roundedZoom) / 2),
      y: Math.round((rect.height - (maxY + minY) * roundedZoom) / 2),
    });
  }, [effectiveSelectedNodes, zoom]);

  // Global mouse move / up listeners for dragging nodes, panning, and wire connection
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startClientX) / zoom;
        const dy = (e.clientY - draggingNode.startClientY) / zoom;
        let nx = draggingNode.origX + dx;
        let ny = draggingNode.origY + dy;
        if (snapToGrid) {
          nx = Math.round(nx / 20) * 20;
          ny = Math.round(ny / 20) * 20;
        }
        onMoveNode(draggingNode.id, nx, ny, false);
      } else if (panning) {
        setPan({
          x: panning.origPanX + (e.clientX - panning.startClientX),
          y: panning.origPanY + (e.clientY - panning.startClientY),
        });
      } else if (connecting) {
        const pt = screenToGraph(e.clientX, e.clientY);
        setConnecting((prev) => (prev ? { ...prev, mouseX: pt.x, mouseY: pt.y } : null));
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (draggingNode) {
        const dx = (e.clientX - draggingNode.startClientX) / zoom;
        const dy = (e.clientY - draggingNode.startClientY) / zoom;
        let nx = draggingNode.origX + dx;
        let ny = draggingNode.origY + dy;
        if (snapToGrid) {
          nx = Math.round(nx / 20) * 20;
          ny = Math.round(ny / 20) * 20;
        }
        onMoveNode(draggingNode.id, nx, ny, true);
        setDraggingNode(null);
      }
      if (panning) {
        setPanning(null);
      }
      if (connecting) {
        const targetEl = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest('[data-port-in]') as HTMLElement | null;
        const targetNodeId = targetEl?.dataset.portIn;
        if (targetNodeId && targetNodeId !== connecting.sourceId) {
          onConnectPorts(connecting.sourceId, connecting.sourcePort, targetNodeId);
        }
        setConnecting(null);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [draggingNode, panning, connecting, zoom, snapToGrid, onMoveNode, onConnectPorts, screenToGraph]);

  // Keyboard Delete for selected edge or node
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId) {
          onDeleteEdge(selectedEdgeId);
          setSelectedEdgeId(null);
        } else if (selectedNodeId) {
          onDeleteNode(selectedNodeId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEdgeId, selectedNodeId, onDeleteEdge, onDeleteNode]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-quick-chain-menu]')) {
      return;
    }
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.min(2, Math.max(0.3, Number((zoom * factor).toFixed(3))));
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const ratio = nextZoom / zoom;
    setPan({
      x: cx - (cx - pan.x) * ratio,
      y: cy - (cy - pan.y) * ratio,
    });
    setZoom(nextZoom);
  };

  const nodeMap = useMemo(
    () => new Map(workflow.nodes.map((n) => [n.id, n])),
    [workflow.nodes]
  );

  const routingMode = workflow.routingMode || 'bezier';

  const quickChainItems = useMemo(() => {
    if (!quickChainMenu) return [];
    const srcNode = nodeMap.get(quickChainMenu.sourceId);
    const recommended = srcNode ? getNodeDescriptor(srcNode.type).flowContract.recommendedNext : [];
    const q = quickChainSearch.trim().toLowerCase();
    const candidates = WORKFLOW_NODE_DESCRIPTORS.filter(
      (d) =>
        d.hasInput &&
        (!q ||
          d.label.toLowerCase().includes(q) ||
          d.shortDesc.toLowerCase().includes(q) ||
          d.studioTag.toLowerCase().includes(q))
    );
    return [...candidates].sort((a, b) => {
      const ar = recommended.includes(a.type) ? 0 : 1;
      const br = recommended.includes(b.type) ? 0 : 1;
      return ar - br;
    });
  }, [quickChainMenu, quickChainSearch, nodeMap]);

  // Mini-map bounds
  const miniMapBounds = useMemo(() => {
    if (workflow.nodes.length === 0) {
      return { minX: 0, minY: 0, width: 1200, height: 600 };
    }
    const minX = Math.min(0, ...workflow.nodes.map((n) => n.x - 60));
    const minY = Math.min(0, ...workflow.nodes.map((n) => n.y - 60));
    const maxX = Math.max(1100, ...workflow.nodes.map((n) => n.x + NODE_WIDTH + 80));
    const maxY = Math.max(600, ...workflow.nodes.map((n) => n.y + NODE_MIN_HEIGHT + 80));
    return {
      minX,
      minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }, [workflow.nodes]);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={(e) => {
        if (
          e.target === containerRef.current ||
          (e.target as HTMLElement).dataset.canvasSurface === 'true'
        ) {
          onSelectNode(null);
          setMultiSelectedIds([]);
          setSelectedEdgeId(null);
          setQuickChainMenu(null);
          setPanning({
            startClientX: e.clientX,
            startClientY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          });
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        e.preventDefault();
        const nodeType = e.dataTransfer.getData('application/kjl-node-type') as WorkflowNodeType;
        if (!nodeType) return;
        const pt = screenToGraph(e.clientX, e.clientY);
        onAddNodeAt(nodeType, pt.x - NODE_WIDTH / 2, pt.y - 40);
      }}
      data-canvas-surface="true"
      className="relative flex-1 overflow-hidden cad-grid-bg select-none cursor-grab active:cursor-grabbing"
    >
      {/* Transformed Graph Layer */}
      <div
        data-canvas-surface="true"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {/* SVG Edges Layer */}
        <svg className="overflow-visible absolute inset-0 w-full h-full pointer-events-auto">
          {workflow.edges.map((edge: WorkflowEdge) => {
            const src = nodeMap.get(edge.source);
            const tgt = nodeMap.get(edge.target);
            if (!src || !tgt) return null;
            const sPos = getPortPosition(src, edge.sourcePort);
            const tPos = getPortPosition(tgt, 'in');
            const d = buildWirePath(sPos.x, sPos.y, tPos.x, tPos.y, routingMode);
            const isSelected = selectedEdgeId === edge.id;
            const srcState = nodeStates[src.id];
            const tgtState = nodeStates[tgt.id];
            const isEdgeActive =
              (isRunning && (srcState?.status === 'running' || tgtState?.status === 'running')) ||
              (srcState?.status === 'success' && srcState.branchTaken === edge.sourcePort);
            const strokeColor = isSelected
              ? '#EF4444'
              : edge.sourcePort === 'true'
              ? '#10B981'
              : edge.sourcePort === 'false'
              ? '#F59E0B'
              : isEdgeActive
              ? '#3B82F6'
              : '#64748B';

            const midX = (sPos.x + tPos.x) / 2;
            const midY = (sPos.y + tPos.y) / 2;

            return (
              <g key={edge.id} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelectedEdgeId(edge.id); }}>
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 3 : 2}
                  className={isRunning && isEdgeActive ? 'wire-animated' : ''}
                  opacity={srcState?.status === 'skipped' ? 0.35 : 0.9}
                />
                {isSelected && (
                  <g
                    transform={`translate(${midX}, ${midY})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteEdge(edge.id);
                      setSelectedEdgeId(null);
                    }}
                  >
                    <circle r={10} fill="#EF4444" />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      fontSize="12"
                      fontWeight="bold"
                    >
                      ×
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {connecting && (() => {
            const src = nodeMap.get(connecting.sourceId);
            if (!src) return null;
            const sPos = getPortPosition(src, connecting.sourcePort);
            const d = buildWirePath(sPos.x, sPos.y, connecting.mouseX, connecting.mouseY, routingMode);
            return (
              <path
                d={d}
                fill="none"
                stroke="#3B82F6"
                strokeWidth={2.5}
                strokeDasharray="5 5"
              />
            );
          })()}
        </svg>

        {/* Nodes Layer */}
        {workflow.nodes.map((node) => {
          const desc = getNodeDescriptor(node.type);
          const catMeta = CATEGORY_META[desc.category];
          const isSelected = selectedNodeId === node.id || multiSelectedIds.includes(node.id);
          const runState = nodeStates[node.id];
          const status = runState?.status ?? 'idle';
          const isWatchExpanded = Boolean(expandedWatchNodes[node.id]);

          const statusBorderClass =
            status === 'running'
              ? 'border-blue-500 ring-2 ring-blue-500/30'
              : status === 'waiting_confirm'
              ? 'border-amber-500 ring-2 ring-amber-500/30'
              : status === 'error'
              ? 'border-red-500 ring-2 ring-red-500/25'
              : isSelected
              ? 'border-blue-500 ring-2 ring-blue-500/20'
              : 'border-slate-300 dark:border-slate-700/90 hover:border-slate-400 dark:hover:border-slate-500';

          return (
            <div
              key={node.id}
              style={{
                left: node.x,
                top: node.y,
                width: NODE_WIDTH,
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (e.shiftKey || e.ctrlKey || e.metaKey) {
                  setMultiSelectedIds((prev) => {
                    const base = new Set(prev);
                    if (selectedNodeId) base.add(selectedNodeId);
                    if (base.has(node.id)) base.delete(node.id);
                    else base.add(node.id);
                    return Array.from(base);
                  });
                } else {
                  setMultiSelectedIds([node.id]);
                }
                onSelectNode(node.id);
                setSelectedEdgeId(null);
                setQuickChainMenu(null);
                setDraggingNode({
                  id: node.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: node.x,
                  origY: node.y,
                });
              }}
              className={`pointer-events-auto absolute rounded-lg border bg-white dark:bg-[#151B24] shadow-md transition-shadow ${statusBorderClass} ${
                node.disabled || status === 'skipped' ? 'opacity-55' : ''
              }`}
            >
              {/* Category Header Strip */}
              <div
                className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-t-[7px] border-b border-slate-200 dark:border-slate-800 ${catMeta.headerBgClass}`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: catMeta.accentHex }}
                  />
                  <span className="text-xs font-semibold truncate">{node.label}</span>
                </div>

                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onToggleDisableNode(node.id)}
                    title={node.disabled ? 'Activer le nœud' : 'Désactiver (bypass)'}
                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    {node.disabled ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateNode(node.id)}
                    title="Dupliquer"
                    className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNode(node.id)}
                    title="Supprimer"
                    className="p-1 rounded hover:bg-red-500/20 hover:text-red-500"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Input Port */}
              {desc.hasInput && (
                <div
                  data-port-in={node.id}
                  title={`Entrée : ${desc.inputLabel || 'Flux'}`}
                  className="absolute -left-2.5 top-[44px] w-5 h-5 flex items-center justify-center cursor-crosshair group"
                >
                  <span className="w-3 h-3 rounded-full border-2 border-slate-400 dark:border-slate-500 bg-white dark:bg-[#0B0F14] group-hover:border-blue-500 group-hover:scale-125 transition-transform" />
                </div>
              )}

              {/* Output Port(s) */}
              {desc.outputs.map((outSpec, idx) => {
                const topPx = desc.outputs.length <= 1 ? 44 : idx === 0 ? 36 : 66;
                const portColor =
                  outSpec.id === 'true'
                    ? 'border-emerald-500'
                    : outSpec.id === 'false'
                    ? 'border-amber-500'
                    : 'border-blue-500';
                return (
                  <div
                    key={outSpec.id}
                    style={{ top: topPx }}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      const pt = screenToGraph(e.clientX, e.clientY);
                      setConnecting({
                        sourceId: node.id,
                        sourcePort: outSpec.id,
                        mouseX: pt.x,
                        mouseY: pt.y,
                      });
                    }}
                    title={`Sortie ${outSpec.label} (${outSpec.dataType || 'Flux'}) — glisser pour connecter`}
                    className="absolute -right-2.5 w-11 h-5 flex items-center justify-end pr-1 cursor-crosshair group"
                  >
                    {/* Quick-chain + button integrated to the left of the output port */}
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setQuickChainSearch('');
                        setQuickChainMenu({
                          sourceId: node.id,
                          sourcePort: outSpec.id,
                          x: node.x + NODE_WIDTH + 18,
                          y: node.y + topPx - 12,
                        });
                      }}
                      title={`Chaîner une étape depuis « ${outSpec.label} »`}
                      className="opacity-0 group-hover:opacity-100 mr-1.5 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow hover:bg-blue-500 transition-opacity z-10"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <span
                      className={`w-3 h-3 rounded-full border-2 ${portColor} bg-white dark:bg-[#0B0F14] group-hover:scale-125 transition-transform shrink-0`}
                    />
                  </div>
                );
              })}

              {/* Node Body */}
              <div className="px-3 py-2.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{desc.studioTag}</span>
                  {desc.outputs.length > 1 && (
                    <span className="font-mono text-[10px]">
                      Oui / Non
                    </span>
                  )}
                </div>

                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0D1117] px-2 py-1.5 rounded border border-slate-200/80 dark:border-slate-800 truncate">
                  {summarizeNodeConfig(node)}
                </div>

                {/* Live Execution Status Row */}
                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] tabular-nums">
                  {status === 'idle' && (
                    <span className="text-slate-400 dark:text-slate-500">Prêt</span>
                  )}
                  {status === 'queued' && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock className="w-3 h-3" /> En file
                    </span>
                  )}
                  {status === 'running' && (
                    <span className="inline-flex items-center gap-1 text-blue-500 font-medium">
                      <Clock className="w-3 h-3 animate-spin" /> Exécution…
                    </span>
                  )}
                  {status === 'waiting_confirm' && (
                    <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                      <PauseCircle className="w-3.5 h-3.5" /> Validation requise
                    </span>
                  )}
                  {status === 'success' && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Succès · {runState.processedCount ?? 0} · {runState.durationMs ?? 0} ms
                    </span>
                  )}
                  {status === 'skipped' && (
                    <span className="text-slate-400 dark:text-slate-500">Ignoré</span>
                  )}
                  {status === 'error' && (
                    <span className="inline-flex items-center gap-1 text-red-500 font-medium truncate">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{runState.error || 'Erreur'}</span>
                    </span>
                  )}

                  {runState?.output && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedWatchNodes((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                      }}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      {isWatchExpanded ? 'Masquer' : 'Watch'}
                    </button>
                  )}
                </div>

                {/* Dynamo-style Watch Preview Bubble */}
                {isWatchExpanded && runState?.output && (
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    className="mt-1 p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] font-mono text-[10px] text-slate-700 dark:text-slate-300 space-y-1 max-h-28 overflow-y-auto cad-scroll"
                  >
                    <div>
                      Handles: {runState.output.handles.slice(0, 6).join(', ') || 'Aucun'}
                      {runState.output.handles.length > 6 ? ` (+${runState.output.handles.length - 6})` : ''}
                    </div>
                    {runState.output.summaryRows.slice(0, 3).map((row, idx) => (
                      <div key={idx} className="truncate text-slate-500 dark:text-slate-400">
                        [{idx + 1}] {JSON.stringify(row)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Wheel-safe Quick-Chain + Popover */}
        {quickChainMenu && (
          <div
            data-quick-chain-menu="true"
            onMouseDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            style={{ left: quickChainMenu.x, top: quickChainMenu.y }}
            className="pointer-events-auto absolute z-50 w-72 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] shadow-2xl overflow-hidden"
          >
            <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={quickChainSearch}
                onChange={(e) => setQuickChainSearch(e.target.value)}
                placeholder="Chaîner une brique…"
                className="w-full text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </div>
            <div className="max-h-64 overflow-y-auto cad-scroll p-1">
              {quickChainItems.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    onQuickChainNode(quickChainMenu.sourceId, quickChainMenu.sourcePort, item.type);
                    setQuickChainMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {item.studioTag} · {item.shortDesc}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Empty Canvas Prompt */}
      {workflow.nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="max-w-md text-center p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#151B24]/90 backdrop-blur-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Canevas vierge prêt pour vos briques
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Glissez ou cliquez sur une brique dans le catalogue de gauche, chargez un modèle de pipeline, ou utilisez l’outil NLP intégré pour amorcer un graphe.
            </p>
          </div>
        </div>
      )}

      {/* Floating Bottom-Left Canvas Controls */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-4 left-4 flex flex-wrap items-center gap-1 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#161B22]/95 shadow-lg backdrop-blur-xs"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))}
          title="Dézoomer"
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
          title="Zoomer"
          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
        <button
          type="button"
          onClick={handleFitView}
          title="Ajuster la vue à tout le graphe"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Maximize2 className="w-3 h-3" />
          Ajuster
        </button>
        <button
          type="button"
          disabled={effectiveSelectedNodes.length === 0}
          onClick={handleCenterSelection}
          title={
            effectiveSelectedNodes.length > 0
              ? `Centrer sur la sélection (${effectiveSelectedNodes.length} brique${effectiveSelectedNodes.length > 1 ? 's' : ''}) — Maj+Clic pour multi-sélection`
              : 'Sélectionnez une ou plusieurs briques pour centrer la vue'
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap shrink-0"
        >
          <LocateFixed className="w-3 h-3" />
          Centrer sélection
        </button>
        <button
          type="button"
          onClick={onAutoLayout}
          title="Organiser automatiquement les nœuds"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <LayoutGrid className="w-3 h-3" />
          Organiser
        </button>
        <button
          type="button"
          onClick={onToggleRoutingMode}
          title="Basculer style des fils (Courbe / Orthogonal)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <GitBranch className="w-3 h-3" />
          {routingMode === 'bezier' ? 'Courbe' : 'Ortho'}
        </button>
        <button
          type="button"
          onClick={() => setSnapToGrid((s) => !s)}
          title="Grille magnétique 20px"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
            snapToGrid
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Grid className="w-3 h-3" />
          Grille
        </button>
      </div>

      {/* Bottom-Right Interactive Mini-Map */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="hidden md:block absolute bottom-4 right-4 w-44 h-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-[#121720]/90 shadow-lg overflow-hidden p-1.5"
      >
        <svg
          viewBox={`${miniMapBounds.minX} ${miniMapBounds.minY} ${miniMapBounds.width} ${miniMapBounds.height}`}
          className="w-full h-full"
        >
          {workflow.edges.map((e) => {
            const s = nodeMap.get(e.source);
            const t = nodeMap.get(e.target);
            if (!s || !t) return null;
            return (
              <line
                key={e.id}
                x1={s.x + NODE_WIDTH / 2}
                y1={s.y + 45}
                x2={t.x + NODE_WIDTH / 2}
                y2={t.y + 45}
                stroke="#64748B"
                strokeWidth={14}
                opacity={0.45}
              />
            );
          })}
          {workflow.nodes.map((n) => {
            const desc = getNodeDescriptor(n.type);
            const color = CATEGORY_META[desc.category].accentHex;
            return (
              <rect
                key={n.id}
                x={n.x}
                y={n.y}
                width={NODE_WIDTH}
                height={95}
                rx={18}
                fill={color}
                opacity={selectedNodeId === n.id || multiSelectedIds.includes(n.id) ? 1 : 0.72}
                className="cursor-pointer"
                onClick={() => {
                  setMultiSelectedIds([n.id]);
                  onSelectNode(n.id);
                }}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};
