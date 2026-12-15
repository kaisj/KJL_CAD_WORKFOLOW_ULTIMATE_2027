import React, { useEffect, useState } from 'react';
import {
  ACI_GRAY_INDICES,
  ACI_HEX,
  ACI_MATRIX_BOTTOM_OFFSETS,
  ACI_MATRIX_TOP_OFFSETS,
  ACI_STANDARD_INDICES,
  aciHex,
  aciToRgbTuple,
  formatCadColorLabel,
  getCadColorRgbDescription,
  isHexColor,
  parseAciIndex,
} from '../../utils/cadColors';

export interface CadColorPreviewProps {
  value: string;
  previousValue?: string;
}

export const CadColorPreview: React.FC<CadColorPreviewProps> = ({ value, previousValue }) => {
  const rgbText = getCadColorRgbDescription(value);
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex items-center">
        <span
          className="w-9 h-9 rounded-lg border border-[color:var(--panel-border-strong)] shadow-inner"
          style={{ backgroundColor: aciHex(value) }}
        />
        {previousValue && previousValue !== value && (
          <span
            className="w-4 h-4 rounded border border-[color:var(--panel-border-strong)] -ml-2 mt-4 shadow"
            style={{ backgroundColor: aciHex(previousValue) }}
            title={`Couleur précédente : ${formatCadColorLabel(previousValue)}`}
          />
        )}
      </div>
      <div>
        <div className="text-xs font-bold text-[color:var(--text-primary)]">
          {formatCadColorLabel(value)}
        </div>
        {rgbText && (
          <div className="text-[11px] font-mono text-[color:var(--text-muted)]">
            RGB : {rgbText}
          </div>
        )}
      </div>
    </div>
  );
};

interface CadColorPaletteProps {
  value: string;
  onChange: (nextColor: string) => void;
  onQuickConfirm?: (nextColor: string) => void;
  allowByLayerByBlock?: boolean;
  allowRgb?: boolean;
  showInlinePreview?: boolean;
  previousValue?: string;
  className?: string;
}

// Compact RGB/TrueColor panel: native color input + hex + R/G/B fields.
const RgbPanel: React.FC<{ value: string; onPick: (hex: string) => void }> = ({ value, onPick }) => {
  const initial = isHexColor(value) ? value.toLowerCase() : '#FFFFFF';
  const [hex, setHex] = useState(initial);
  const [rgb, setRgb] = useState(() => {
    const h = isHexColor(initial) ? initial : '#FFFFFF';
    return {
      r: parseInt(h.slice(1, 3), 16),
      g: parseInt(h.slice(3, 5), 16),
      b: parseInt(h.slice(5, 7), 16),
    };
  });

  useEffect(() => {
    if (isHexColor(value)) {
      const h = value.toLowerCase();
      setHex(h);
      setRgb({
        r: parseInt(h.slice(1, 3), 16),
        g: parseInt(h.slice(3, 5), 16),
        b: parseInt(h.slice(5, 7), 16),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const toHex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

  const commitHex = (raw: string) => {
    setHex(raw);
    if (isHexColor(raw)) onPick(raw.toUpperCase());
  };

  const commitRgb = (channel: 'r' | 'g' | 'b', raw: string) => {
    const num = Math.max(0, Math.min(255, parseInt(raw, 10) || 0));
    const next = { ...rgb, [channel]: num };
    setRgb(next);
    onPick(toHex(next.r, next.g, next.b));
  };

  return (
    <div className="rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] p-3 space-y-3">
      <div className="flex items-center gap-3">
        <label className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[color:var(--panel-border-strong)] bg-white p-1.5 shadow-inner">
          <input
            type="color"
            value={isHexColor(hex) ? hex : '#FFFFFF'}
            onChange={(e) => commitHex(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span className="block h-full w-full rounded-lg" style={{ backgroundColor: isHexColor(hex) ? hex : '#fff' }} />
        </label>
        <input
          type="text"
          value={hex}
          maxLength={7}
          onChange={(e) => commitHex(e.target.value)}
          placeholder="#RRGGBB"
          className="field flex-1 px-3 py-2 text-xs font-mono uppercase text-center"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(['r', 'g', 'b'] as const).map((ch) => (
          <label key={ch} className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-bold uppercase text-[color:var(--text-muted)]">{ch}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={rgb[ch]}
              onChange={(e) => commitRgb(ch, e.target.value)}
              className="field w-full px-2 py-1.5 text-center text-xs font-mono tabular-nums"
            />
          </label>
        ))}
      </div>
    </div>
  );
};

const AciSwatch: React.FC<{
  aci: number;
  selected: boolean;
  title?: string;
  size?: 'sm' | 'lg';
  ring?: 'white' | 'emerald';
  onPick: (aci: number, dbl: boolean) => void;
}> = ({ aci, selected, title, size = 'sm', ring = 'white', onPick }) => {
  const hex = ACI_HEX[aci];
  const [r, g, b] = aciToRgbTuple(aci);
  const cls =
    size === 'lg'
      ? `h-6 w-6 rounded transition-transform border ${
          selected
            ? ring === 'emerald'
              ? 'ring-2 ring-violet-500 scale-110 border-white'
              : 'ring-2 ring-white scale-110 border-slate-950'
            : 'border-[color:var(--panel-border-strong)] hover:scale-110'
        }`
      : `h-4 w-full rounded-[2px] transition-transform ${
          selected
            ? 'ring-2 ring-white outline outline-2 outline-slate-950 scale-125 z-10'
            : 'hover:scale-125 hover:z-10'
        }`;
  return (
    <button
      type="button"
      onClick={() => onPick(aci, false)}
      onDoubleClick={() => onPick(aci, true)}
      title={title || `ACI #${aci} · RGB(${r}, ${g}, ${b})`}
      aria-label={`ACI ${aci}`}
      className={cls}
      style={{ backgroundColor: hex }}
    />
  );
};

export const CadColorPalette: React.FC<CadColorPaletteProps> = ({
  value,
  onChange,
  onQuickConfirm,
  allowByLayerByBlock = true,
  allowRgb = true,
  showInlinePreview = false,
  previousValue,
  className = '',
}) => {
  const normalizedValue = (value || (allowByLayerByBlock ? 'ByLayer' : '1')).trim();
  const selectedAci = parseAciIndex(normalizedValue);

  const [tab, setTab] = useState<'aci' | 'rgb'>(() =>
    allowRgb && isHexColor(normalizedValue) ? 'rgb' : 'aci'
  );
  const [aciInput, setAciInput] = useState<string>(() =>
    selectedAci !== null ? String(selectedAci) : ''
  );

  useEffect(() => {
    if (allowRgb && isHexColor(normalizedValue)) {
      setTab('rgb');
      setAciInput('');
      return;
    }
    if (selectedAci !== null) {
      setTab('aci');
      setAciInput((current) =>
        parseAciIndex(current) === selectedAci ? current : String(selectedAci)
      );
      return;
    }
    setTab('aci');
    if (normalizedValue.toLowerCase() === 'bylayer' || normalizedValue.toLowerCase() === 'byblock') {
      setAciInput('');
    }
  }, [allowRgb, normalizedValue, selectedAci]);

  const handlePickAci = (aci: number, confirmImmediately = false) => {
    const str = String(aci);
    setAciInput(str);
    onChange(str);
    if (confirmImmediately && onQuickConfirm) onQuickConfirm(str);
  };

  const handleAciInputChange = (raw: string) => {
    setAciInput(raw);
    const parsed = parseAciIndex(raw);
    if (parsed !== null) onChange(String(parsed));
  };

  const handleSwitchToRgb = () => {
    setTab('rgb');
    if (!isHexColor(normalizedValue) && selectedAci !== null && ACI_HEX[selectedAci]) {
      onChange(ACI_HEX[selectedAci].toUpperCase());
    }
  };

  const matrixRow = (offsets: readonly number[], keyPrefix: string) =>
    offsets.map((offset) => (
      <div key={`${keyPrefix}_${offset}`} className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5">
        {Array.from({ length: 24 }, (_, col) => {
          const aci = (col + 1) * 10 + offset;
          return (
            <AciSwatch
              key={aci}
              aci={aci}
              selected={selectedAci === aci}
              onPick={handlePickAci}
            />
          );
        })}
      </div>
    ));

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Mode switch + inherited presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] p-1">
          <button
            type="button"
            onClick={() => setTab('aci')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
              tab === 'aci'
                ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
            }`}
          >
            Palette ACI
          </button>
          {allowRgb && (
            <button
              type="button"
              onClick={handleSwitchToRgb}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors ${
                tab === 'rgb'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                  : 'text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
              }`}
            >
              Couleur RGB
            </button>
          )}
        </div>

        {allowByLayerByBlock && (
          <div className="flex items-center gap-2">
            {(['ByLayer', 'ByBlock'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onChange(preset);
                  setAciInput('');
                  setTab('aci');
                }}
                onDoubleClick={() => onQuickConfirm?.(preset)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  normalizedValue === preset
                    ? 'bg-violet-500/15 border-violet-500 text-violet-600 dark:text-violet-300'
                    : 'bg-[color:var(--field-bg)] border-[color:var(--panel-border)] text-[color:var(--text-secondary)] hover:border-violet-500/50'
                }`}
              >
                {preset === 'ByLayer' ? 'DuCalque' : 'DuBloc'}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'aci' ? (
        <div className="space-y-3.5">
          {/* Official AutoCAD 24 x 10 ACI matrix (10..249) */}
          <div className="rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] p-2.5 space-y-1.5">
            <div className="space-y-0.5">{matrixRow(ACI_MATRIX_TOP_OFFSETS, 'top')}</div>
            <div className="h-1" />
            <div className="space-y-0.5">{matrixRow(ACI_MATRIX_BOTTOM_OFFSETS, 'bot')}</div>
          </div>

          {/* Standard 1..9 & Grays 250..255 + manual index */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] p-1.5">
              {ACI_STANDARD_INDICES.map((aci) => (
                <AciSwatch key={aci} aci={aci} selected={selectedAci === aci} size="lg" ring="emerald" title={`Standard ACI #${aci}`} onPick={handlePickAci} />
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[color:var(--panel-border)] bg-[color:var(--field-bg)] p-1.5">
              {ACI_GRAY_INDICES.map((aci) => (
                <AciSwatch key={aci} aci={aci} selected={selectedAci === aci} size="lg" ring="emerald" title={`Gris ACI #${aci}`} onPick={handlePickAci} />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[color:var(--text-secondary)]">Index ACI :</span>
              <input
                type="number"
                min={1}
                max={255}
                value={aciInput}
                onChange={(e) => handleAciInputChange(e.target.value)}
                placeholder="1-255"
                className="field w-20 px-2.5 py-1.5 text-center text-xs font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
      ) : (
        <RgbPanel
          value={isHexColor(normalizedValue) ? normalizedValue : aciHex(selectedAci ?? 7)}
          onPick={(hex) => onChange(hex)}
        />
      )}

      {showInlinePreview && (
        <div className="pt-2 border-t border-[color:var(--panel-border)]">
          <CadColorPreview value={normalizedValue} previousValue={previousValue} />
        </div>
      )}
    </div>
  );
};

export default CadColorPalette;
