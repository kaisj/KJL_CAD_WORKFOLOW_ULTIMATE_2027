import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GripVertical, Plus, Search } from 'lucide-react';
import { CATEGORY_META, WORKFLOW_NODE_DESCRIPTORS } from '../../workflow/nodeRegistry';
import type { WorkflowNodeCategory, WorkflowNodeType } from '../../workflow/types';

interface WorkflowNodePaletteProps {
  onAddNode: (type: WorkflowNodeType) => void;
}

const CATEGORY_ORDER: WorkflowNodeCategory[] = [
  'source',
  'geometry',
  'action',
  'script',
  'logic',
  'output',
];

export const WorkflowNodePalette: React.FC<WorkflowNodePaletteProps> = ({ onAddNode }) => {
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CATEGORY_ORDER.map((cat) => {
      const items = WORKFLOW_NODE_DESCRIPTORS.filter(
        (d) =>
          d.category === cat &&
          (!q ||
            d.label.toLowerCase().includes(q) ||
            d.shortDesc.toLowerCase().includes(q) ||
            d.studioTag.toLowerCase().includes(q) ||
            d.type.toLowerCase().includes(q))
      );
      return { category: cat, meta: CATEGORY_META[cat], items };
    }).filter((g) => g.items.length > 0);
  }, [search]);

  return (
    <aside className="w-68 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161F] flex flex-col min-h-0">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Catalogue des briques
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {WORKFLOW_NODE_DESCRIPTORS.length} nœuds
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer (LISP, Python, PGP, Bloc…)"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto cad-scroll p-2 space-y-2">
        {grouped.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucune brique ne correspond à « {search} ».
          </div>
        ) : (
          grouped.map(({ category, meta, items }) => {
            const isClosed = Boolean(collapsed[category]) && !search.trim();
            return (
              <div key={category} className="space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }))
                  }
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: meta.accentHex }}
                    />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-slate-400 tabular-nums shrink-0">
                    {items.length}
                    {isClosed ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>

                {!isClosed && (
                  <div className="space-y-1 pl-1">
                    {items.map((desc) => (
                      <div
                        key={desc.type}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/kjl-node-type', desc.type);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => onAddNode(desc.type)}
                        className="group flex items-start gap-2 p-2 rounded-md border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161B22] hover:border-blue-500/60 hover:bg-white dark:hover:bg-[#1B222C] cursor-grab active:cursor-grabbing transition-colors"
                      >
                        <GripVertical className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0 opacity-50 group-hover:opacity-100" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {desc.label}
                            </span>
                            <Plus className="w-3.5 h-3.5 text-blue-500 opacity-0 group-hover:opacity-100 shrink-0" />
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                            {desc.shortDesc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
