import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';
import { aciHex, formatCadColorLabel, getCadColorRgbDescription } from '../../utils/cadColors';
import { CadColorPalette } from './CadColorPalette';

interface CadColorControlProps {
  value: string;
  onChange: (nextColor: string) => void;
  label?: string;
  allowByLayerByBlock?: boolean;
  allowRgb?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Central AutoCAD color selector — drop-in anywhere a DWG color is edited
 * (layers, entities, blocks…). Opens a popover with the official ACI palette.
 */
export const CadColorControl: React.FC<CadColorControlProps> = ({
  value,
  onChange,
  label,
  allowByLayerByBlock = true,
  allowRgb = true,
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  const normalized = (value || (allowByLayerByBlock ? 'ByLayer' : '1')).trim();
  const swatch = aciHex(normalized);
  const rgbText = getCadColorRgbDescription(normalized);

  return (
    <div className={`relative inline-block ${className}`} ref={ref}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="lift flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] hover:border-violet-500/50 transition-colors disabled:opacity-50"
        title={rgbText ? `${formatCadColorLabel(normalized)} — RGB ${rgbText}` : formatCadColorLabel(normalized)}
      >
        <span
          className="w-6 h-6 rounded-md border border-black/20 dark:border-white/20 shadow-inner shrink-0"
          style={{ backgroundColor: swatch }}
        />
        <span className="flex flex-col items-start min-w-0">
          {label && (
            <span className="text-[9px] font-bold uppercase tracking-widest text-[color:var(--text-muted)] leading-none">
              {label}
            </span>
          )}
          <span className="text-xs font-semibold text-[color:var(--text-primary)] truncate max-w-[140px]">
            {formatCadColorLabel(normalized)}
          </span>
        </span>
        <Pipette className="w-3.5 h-3.5 text-[color:var(--text-muted)] shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-[120] w-[430px] max-w-[92vw] max-h-[70vh] overflow-y-auto cad-scroll rounded-2xl border border-[color:var(--panel-border)] bg-[color:var(--panel-bg-solid)] shadow-2xl shadow-black/40 backdrop-blur-xl p-4 anim-pop">
          <CadColorPalette
            value={normalized}
            onChange={onChange}
            onQuickConfirm={() => setOpen(false)}
            allowByLayerByBlock={allowByLayerByBlock}
            allowRgb={allowRgb}
            showInlinePreview
          />
        </div>
      )}
    </div>
  );
};

export default CadColorControl;
