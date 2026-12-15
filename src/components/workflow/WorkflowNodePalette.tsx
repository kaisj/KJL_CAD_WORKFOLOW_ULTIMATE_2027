import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, GripVertical, Plus, Search } from 'lucide-react';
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
    <aside className="w-68 shrink-0 border-r border-[color:var(--panel-border)] bg-[color:var(--panel-bg)] backdrop-blur-xl flex flex-col min-h-0">
      <div className="p-3.5 border-b border-[color:var(--panel-border)] space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[color:var(--text-primary)]">
            Catalogue des briques
          </h2>
          <span className="chip tabular-nums !bg-violet-500/10 !border-violet-500/30 !text-violet-600 dark:!text-violet-300">
            {WORKFLOW_NODE_DESCRIPTORS.length} nœuds
          </span>
        </div>

        <div className="relative group">
          <Search className="w-3.5 h-3.5 text-[color:var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-violet-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer (LISP, Python, PGP, Bloc…)"
            className="field w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto cad-scroll p-2.5 space-y-2.5">
        {grouped.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-6 text-center text-xs text-[color:var(--text-muted)]"
          >
            Aucune brique ne correspond à « {search} ».
          </motion.div>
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
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] hover:bg-[color:var(--field-bg)] transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0 shadow-sm"
                      style={{ backgroundColor: meta.accentHex, boxShadow: `0 0 8px ${meta.accentHex}88` }}
                    />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-[color:var(--text-muted)] tabular-nums shrink-0">
                    {items.length}
                    <motion.span animate={{ rotate: isClosed ? 0 : 180 }} transition={{ duration: 0.2 }}>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </motion.span>
                  </span>
                </button>

                {!isClosed && (
                  <div className="space-y-1.5 pl-1">
                    {items.map((desc, idx) => (
                      <motion.div
                        key={desc.type}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: Math.min(idx * 0.02, 0.3), duration: 0.25 }}
                        draggable
                        onDragStart={(e) => {
                          const dataTransfer = (e as unknown as { dataTransfer: DataTransfer }).dataTransfer;
                          dataTransfer.setData('application/kjl-node-type', desc.type);
                          dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => onAddNode(desc.type)}
                        className="group flex items-start gap-2 p-2.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--panel-bg-solid)] hover:border-violet-500/50 hover:shadow-lg hover:shadow-violet-500/10 cursor-grab active:cursor-grabbing transition-all duration-200 hover:-translate-y-0.5"
                      >
                        <GripVertical className="w-3.5 h-3.5 text-[color:var(--text-muted)] mt-0.5 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[color:var(--text-primary)] truncate">
                              {desc.label}
                            </span>
                            <motion.span
                              className="grid place-items-center w-4 h-4 rounded-full bg-violet-600 text-white opacity-0 group-hover:opacity-100 shrink-0"
                              whileHover={{ scale: 1.2 }}
                            >
                              <Plus className="w-3 h-3" />
                            </motion.span>
                          </div>
                          <p className="text-[11px] text-[color:var(--text-muted)] line-clamp-2 mt-0.5 leading-snug">
                            {desc.shortDesc}
                          </p>
                        </div>
                      </motion.div>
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
