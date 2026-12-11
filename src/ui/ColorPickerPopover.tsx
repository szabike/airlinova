import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Popover } from './Popover';
import './ColorPickerPopover.css';

const QUICK_SWATCHES = [
  '#0EA5E9',
  '#1D4ED8',
  '#BE123C',
  '#EA580C',
  '#EAB308',
  '#0D9488',
  '#7C3AED',
  '#94A3B8',
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) / 255;
  const g = Number.parseInt(full.slice(2, 4), 16) / 255;
  const b = Number.parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export interface ColorPickerPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onChange: (hex: string) => void;
  trigger: ReactNode;
  ariaLabel?: string;
}

export function ColorPickerPopover({
  open,
  onOpenChange,
  value,
  onChange,
  trigger,
  ariaLabel = 'Custom brand color picker',
}: ColorPickerPopoverProps) {
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const normalized = value.toUpperCase();
    setHexDraft(normalized);
    setHsv((prev) => {
      const next = hexToHsv(normalized);
      // Preserve hue when picking pure white/black/grey so slider doesn't jump to 0
      return next.s === 0 ? { ...next, h: prev.h } : next;
    });
  }, [value]);

  const updateSvFromPointer = useCallback(
    (clientX: number, clientY: number, currentHue: number) => {
      const rect = svRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const s = clamp((clientX - rect.left) / rect.width, 0, 1);
      const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      const next = { h: currentHue, s, v };
      setHsv(next);
      onChange(hsvToHex(next.h, next.s, next.v));
    },
    [onChange],
  );

  const updateHueFromPointer = useCallback(
    (clientX: number, currentS: number, currentV: number) => {
      const rect = hueRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 359.9);
      const next = { h, s: currentS, v: currentV };
      setHsv(next);
      onChange(hsvToHex(next.h, next.s, next.v));
    },
    [onChange],
  );

  const onSvPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const h = hsv.h;
    updateSvFromPointer(e.clientX, e.clientY, h);

    const onMove = (ev: PointerEvent) => updateSvFromPointer(ev.clientX, ev.clientY, h);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onHuePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { s, v } = hsv;
    updateHueFromPointer(e.clientX, s, v);

    const onMove = (ev: PointerEvent) => updateHueFromPointer(ev.clientX, s, v);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  return (
    <Popover
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel={ariaLabel}
      align="start"
      trigger={trigger}
    >
      <div className="cp-panel">
        <div
          ref={svRef}
          className="cp-sv-pad"
          style={{ background: pureHueHex }}
          onPointerDown={onSvPointerDown}
          aria-label="Color saturation and brightness"
        >
          <div className="cp-sv-pad__white" />
          <div className="cp-sv-pad__black" />
          <div
            className="cp-sv-thumb"
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
              background: value,
            }}
          />
        </div>

        <div
          ref={hueRef}
          className="cp-hue-track"
          onPointerDown={onHuePointerDown}
          aria-label="Color hue"
        >
          <div
            className="cp-hue-thumb"
            style={{
              left: `${(hsv.h / 360) * 100}%`,
              background: pureHueHex,
            }}
          />
        </div>

        <div className="cp-hex-row">
          <span className="cp-preview-dot" style={{ background: value }} aria-hidden="true" />
          <input
            type="text"
            aria-label="Hex color code"
            className="cp-hex-input"
            maxLength={7}
            value={hexDraft}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase();
              setHexDraft(raw);
              if (/^#[0-9A-F]{6}$/.test(raw)) {
                onChange(raw);
              }
            }}
          />
        </div>

        <div className="cp-swatches" role="group" aria-label="Quick color swatches">
          {QUICK_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className="cp-swatch"
              style={{ background: hex }}
              aria-label={`Select color ${hex}`}
              aria-pressed={value.toLowerCase() === hex.toLowerCase()}
              onClick={() => onChange(hex)}
            />
          ))}
        </div>
      </div>
    </Popover>
  );
}
