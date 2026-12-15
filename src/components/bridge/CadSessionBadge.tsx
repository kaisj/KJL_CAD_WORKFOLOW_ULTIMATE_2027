import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, FileText, RefreshCw } from 'lucide-react';

interface OpenDrawing {
  name: string;
  path: string;
  is_active: boolean;
}

interface CadInstance {
  baseUrl?: string;
  port?: number;
  process_id?: number;
  pid?: number;
  exe_path?: string;
  autocad_version?: string;
  cad_state?: string;
  active_document?: string;
  document_path?: string;
  active_layer?: string;
  selection_count?: number;
  is_saving?: boolean;
  open_documents?: OpenDrawing[];
}

interface BridgeStatus {
  connected: boolean;
  instances: CadInstance[];
  active: CadInstance | null;
  checkedAt: string;
  latencyMs?: number;
}

const POLL_MS = 2000;

export const CadSessionBadge = () => {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activating, setActivating] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const resp = await fetch('/api/bridge/status');
      if (resp.ok) {
        const data = await resp.json();
        setStatus(data);
      }
    } catch {
      setStatus((prev) => prev ?? { connected: false, instances: [], active: null, checkedAt: '' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(true);
    const id = setInterval(() => void refresh(true), POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const active = status?.active ?? null;
  const connected = Boolean(status?.connected && active);
  const hasDocument = Boolean(active?.active_document);
  const state: 'offline' | 'no_document' | 'ready' = !connected
    ? 'offline'
    : !hasDocument
    ? 'no_document'
    : 'ready';

  const stateLabel =
    state === 'offline'
      ? 'AUTOCAD HORS LIGNE'
      : state === 'no_document'
      ? 'ABSENCE DE DOCUMENT'
      : 'AUTOCAD PRÊT';

  const stateColor =
    state === 'offline'
      ? 'border-red-500/40 bg-red-500/10 text-red-500'
      : state === 'no_document'
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500';

  const dotColor =
    state === 'offline'
      ? 'bg-red-500 animate-pulse'
      : state === 'no_document'
      ? 'bg-amber-500'
      : 'bg-emerald-500 animate-pulse';

  const activateDocument = async (inst: CadInstance, doc: OpenDrawing) => {
    if (!inst.baseUrl) return;
    const key = `${inst.baseUrl}|${doc.path || doc.name}`;
    setActivating(key);
    try {
      await fetch('/api/bridge/activate-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostUrl: inst.baseUrl, file: doc.path || doc.name }),
      });
      await refresh(true);
    } finally {
      setActivating(null);
    }
  };

  const instances = status?.instances ?? [];
  const totalDocs = instances.reduce((n, i) => n + (i.open_documents?.length ?? 0), 0);

  return (
    <div className="relative flex items-center gap-2 shrink-0" ref={dropdownRef}>
      {/* Active document selector */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="hidden sm:flex items-center gap-2 pl-2.5 pr-2.5 py-1.5 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] hover:border-violet-500/50 transition-colors max-w-[230px] overflow-hidden"
        title={active?.document_path || 'Aucun document AutoCAD'}
      >
        <span className="grid place-items-center w-7 h-7 rounded-lg bg-violet-500/10 text-violet-500 shrink-0">
          <FileText className="w-4 h-4" />
        </span>
        <span className="flex flex-col items-start min-w-0 flex-1">
          <span className="text-[9px] font-bold uppercase tracking-widest text-[color:var(--text-muted)] leading-none">
            {connected ? 'Document actif' : 'Sessions AutoCAD'}
          </span>
          <span className="text-xs font-semibold text-[color:var(--text-primary)] truncate max-w-full">
            {hasDocument ? active?.active_document : connected ? 'Aucun dessin ouvert' : 'Bridge hors ligne'}
          </span>
        </span>
        {instances.length > 1 && (
          <span className="shrink-0 px-1 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-[9px] font-mono font-bold border border-cyan-500/25">
            {instances.length}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-[color:var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Status badge */}
      <div
        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border transition-colors ${stateColor}`}
        title={
          active?.autocad_version
            ? `AutoCAD ${active.autocad_version} • PID ${active.process_id ?? '?'} • port ${active.port ?? '?'}`
            : undefined
        }
      >
        <span className={`w-2 h-2 rounded-full ${dotColor}`} />
        <div className="hidden lg:block leading-none">
          <p className="text-[8px] font-extrabold uppercase tracking-widest opacity-70">Status</p>
          <p className="text-[10px] font-black uppercase tracking-wider">{stateLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          title="Re-scanner les sessions AutoCAD"
          className="p-1 rounded-lg hover:bg-white/10 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Sessions dropdown */}
      {open && (
        <div className="absolute right-0 top-full mt-2 w-96 max-h-[420px] overflow-y-auto cad-scroll rounded-2xl border border-[color:var(--panel-border)] bg-[color:var(--panel-bg-solid)] shadow-2xl shadow-black/30 backdrop-blur-xl z-[100] anim-pop">
          <div className="px-4 py-3 border-b border-[color:var(--panel-border)] flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-primary)]">
              Sessions AutoCAD
            </span>
            <span className="text-[10px] font-mono text-[color:var(--text-muted)]">
              {instances.length} instance{instances.length > 1 ? 's' : ''} • {totalDocs} dessin{totalDocs > 1 ? 's' : ''}
            </span>
          </div>

          {instances.length === 0 && (
            <div className="p-5 text-center">
              <p className="text-xs font-semibold text-[color:var(--text-secondary)]">
                Aucune session AutoCAD détectée
              </p>
              <p className="mt-1 text-[11px] text-[color:var(--text-muted)] leading-relaxed">
                Lancez AutoCAD avec le plugin KJLProToolsBridge chargé (NETLOAD).
                Ports scannés : 5055–5070.
              </p>
            </div>
          )}

          {instances.map((inst, idx) => {
            const docs = inst.open_documents ?? [];
            const instLabel = `AutoCAD ${inst.autocad_version || ''}`.trim();
            return (
              <div key={inst.baseUrl || idx} className="border-b border-[color:var(--panel-border)] last:border-b-0">
                <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-[color:var(--field-bg)]/60">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-1.5 h-1.5 rounded-full ${inst.baseUrl === active?.baseUrl ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <span className="text-[11px] font-bold text-[color:var(--text-primary)] truncate">
                      {instLabel || `Instance :${inst.port ?? '?'}`}
                    </span>
                    <span className="text-[9px] font-mono text-[color:var(--text-muted)]">
                      :{inst.port ?? '?'}{inst.process_id ? ` • PID ${inst.process_id}` : ''}
                    </span>
                    {inst.is_saving && (
                      <span className="chip !border-amber-500/40 !text-amber-500 !text-[9px]">Sauvegarde…</span>
                    )}
                  </div>
                  {inst.cad_state && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[color:var(--text-muted)]">
                      {inst.cad_state}
                    </span>
                  )}
                </div>

                {inst.active_document && (
                  <div className="px-4 py-1.5 text-[10px] text-[color:var(--text-muted)] truncate">
                    Actif : <span className="font-semibold text-[color:var(--text-secondary)]">{inst.active_document}</span>
                  </div>
                )}

                <div className="pb-1.5">
                  {docs.length === 0 ? (
                    <p className="px-4 py-2 text-[11px] text-[color:var(--text-muted)] italic">
                      Aucun dessin ouvert dans cette session.
                    </p>
                  ) : (
                    docs.map((doc, dIdx) => {
                      const key = `${inst.baseUrl}|${doc.path || doc.name}`;
                      const isActiveDoc = Boolean(doc.is_active) || inst.active_document === doc.name;
                      return (
                        <button
                          key={dIdx}
                          type="button"
                          disabled={activating === key || isActiveDoc}
                          onClick={() => void activateDocument(inst, doc)}
                          className={`w-full flex items-center gap-2.5 px-4 py-2 text-left transition-colors ${
                            isActiveDoc
                              ? 'bg-emerald-500/[0.07]'
                              : 'hover:bg-[color:var(--field-bg)]'
                          }`}
                        >
                          <FileText className={`w-3.5 h-3.5 shrink-0 ${isActiveDoc ? 'text-emerald-500' : 'text-[color:var(--text-muted)]'}`} />
                          <span className="flex-1 min-w-0">
                            <span className={`block text-xs font-semibold truncate ${isActiveDoc ? 'text-emerald-600 dark:text-emerald-400' : 'text-[color:var(--text-primary)]'}`}>
                              {doc.name}
                            </span>
                            {doc.path && doc.path !== doc.name && (
                              <span className="block text-[10px] font-mono text-[color:var(--text-muted)] truncate">
                                {doc.path}
                              </span>
                            )}
                          </span>
                          {isActiveDoc ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-emerald-500">
                              <Check className="w-3 h-3" /> Actif
                            </span>
                          ) : activating === key ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[color:var(--text-muted)]" />
                          ) : (
                            <span className="text-[9px] font-bold uppercase tracking-wider text-[color:var(--text-muted)] opacity-0 group-hover:opacity-100">
                              Basculer
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
