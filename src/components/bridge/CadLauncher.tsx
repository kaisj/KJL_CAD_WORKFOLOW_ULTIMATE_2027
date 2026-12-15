import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MonitorPlay, Play, RefreshCw } from 'lucide-react';

interface AutoCadVersion {
  id: string;
  name: string;
  year: number | null;
  exePath: string;
  installDir: string;
  isLT: boolean;
  isRunning: boolean;
  bridgeConnected: boolean;
  source: string;
}

interface LaunchResult {
  success: boolean;
  action?: 'launched' | 'focused';
  bridgeConnected?: boolean;
  pid?: number;
  error?: string;
}

export const CadLauncher = () => {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<AutoCadVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/autocad/versions');
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.versions)) setVersions(data.versions);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, refresh]);

  const launch = async (v: AutoCadVersion) => {
    setBusyId(v.id);
    setLastAction(null);
    try {
      const resp = await fetch('/api/launch_autocad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId: v.id }),
      });
      const data: LaunchResult = await resp.json().catch(() => ({ success: false }));
      if (data.success) {
        setLastAction(
          data.action === 'launched'
            ? `${v.name} lancé (PID ${data.pid ?? '?'}) — le bridge se connectera à l'ouverture du plugin.`
            : `${v.name} mis au premier plan.`
        );
      } else {
        setLastAction(data.error || 'Échec du lancement.');
      }
      setTimeout(() => void refresh(), 1500);
      setTimeout(() => void refresh(), 5000);
    } catch {
      setLastAction('Serveur injoignable.');
    } finally {
      setBusyId(null);
    }
  };

  const runningCount = versions.filter((v) => v.isRunning).length;
  const connectedCount = versions.filter((v) => v.bridgeConnected).length;

  const statusBadge = (v: AutoCadVersion) => {
    if (v.bridgeConnected) {
      return <span className="chip !border-emerald-500/40 !text-emerald-600 dark:!text-emerald-400 !text-[9px]">connectée</span>;
    }
    if (v.isRunning) {
      return <span className="chip !border-amber-500/40 !text-amber-500 !text-[9px]">ouverte sans bridge</span>;
    }
    return <span className="chip !text-[9px]">non lancée</span>;
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn btn-ghost !px-3.5 !py-2 !text-xs"
        title="Détecter et lancer les versions AutoCAD installées"
      >
        <MonitorPlay className="w-4 h-4 text-violet-500" />
        <span className="hidden lg:inline">AutoCAD</span>
        {connectedCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-mono font-bold border border-emerald-500/30">
            {connectedCount}
          </span>
        )}
        {connectedCount === 0 && runningCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500 text-[10px] font-mono font-bold border border-amber-500/30">
            {runningCount}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[400px] max-w-[92vw] max-h-[480px] overflow-y-auto cad-scroll rounded-2xl border border-[color:var(--panel-border)] bg-[color:var(--panel-bg-solid)] shadow-2xl shadow-black/40 backdrop-blur-xl z-[110] anim-pop">
          <div className="px-4 py-3 border-b border-[color:var(--panel-border)] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--text-primary)]">
                Versions AutoCAD détectées
              </p>
              <p className="text-[10px] text-[color:var(--text-muted)] mt-0.5">
                {versions.length} installée{versions.length > 1 ? 's' : ''} • {connectedCount} bridge • {runningCount} ouverte{runningCount > 1 ? 's' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              className="icon-btn !w-7 !h-7"
              title="Re-scanner les installations"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {lastAction && (
            <div className="mx-4 mt-3 px-3 py-2 rounded-xl border border-violet-500/30 bg-violet-500/10 text-[11px] font-medium text-violet-600 dark:text-violet-300">
              {lastAction}
            </div>
          )}

          <div className="p-2">
            {versions.length === 0 && !loading && (
              <p className="p-4 text-center text-xs text-[color:var(--text-muted)]">
                Aucune installation AutoCAD détectée (registre + Program Files).
              </p>
            )}
            {versions.map((v) => {
              const busy = busyId === v.id;
              const actionable = !v.bridgeConnected;
              return (
                <div
                  key={v.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)]/50 hover:border-violet-500/40 transition-colors"
                >
                  <span
                    className={`grid place-items-center w-9 h-9 rounded-xl shrink-0 ${
                      v.bridgeConnected
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : v.isRunning
                        ? 'bg-amber-500/15 text-amber-500'
                        : 'bg-violet-500/10 text-violet-500'
                    }`}
                  >
                    <Play className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-[color:var(--text-primary)] truncate">
                        {v.name}
                        {v.isLT ? ' LT' : ''}
                      </p>
                      {v.year && (
                        <span className="text-[9px] font-mono text-[color:var(--text-muted)]">{v.year}</span>
                      )}
                    </div>
                    <p className="text-[10px] font-mono text-[color:var(--text-muted)] truncate" title={v.exePath}>
                      {v.exePath}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {statusBadge(v)}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void launch(v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-colors ${
                        v.bridgeConnected
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                          : 'bg-violet-600 text-white hover:brightness-110 shadow-md shadow-violet-600/30'
                      } disabled:opacity-50`}
                    >
                      {busy ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : v.bridgeConnected ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      {v.bridgeConnected ? 'Focus' : v.isRunning ? 'Focus' : 'Ouvrir'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-4 py-2.5 border-t border-[color:var(--panel-border)] text-[10px] text-[color:var(--text-muted)] leading-relaxed">
            Le bridge .NET se connecte automatiquement au lancement d'AutoCAD (ports 5055–5070).
            « Focus » met la session existante au premier plan.
          </div>
        </div>
      )}
    </div>
  );
};

export default CadLauncher;
