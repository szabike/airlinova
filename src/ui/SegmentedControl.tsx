import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import './SegmentedControl.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'md' | 'lg';
  fullWidth?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  fullWidth = false,
  className = '',
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const [animateThumb, setAnimateThumb] = useState(false);
  const hasMeasuredRef = useRef(false);

  const selectedIndex = options.findIndex((o) => o.value === value);

  const measure = useCallback(
    (allowAnimate: boolean) => {
      const btn = buttonRefs.current[selectedIndex];
      if (!btn) return;
      const nextLeft = btn.offsetLeft;
      const nextWidth = btn.offsetWidth;
      if (nextWidth <= 0) return;
      setAnimateThumb(allowAnimate && !reducedMotion);
      hasMeasuredRef.current = true;
      setThumb({ left: nextLeft, width: nextWidth, ready: true });
    },
    [selectedIndex, reducedMotion],
  );

  // Measure synchronously before paint whenever value or option count changes
  useLayoutEffect(() => {
    measure(hasMeasuredRef.current);
  }, [measure]);

  // Keep thumb aligned if the segmented track resizes (window resize, drawer width change)
  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = options
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length <= 1) return;

    const currentPos = enabledIndices.indexOf(index);
    let nextPos = currentPos;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextPos = (currentPos + 1) % enabledIndices.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      nextPos = (currentPos - 1 + enabledIndices.length) % enabledIndices.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextPos = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextPos = enabledIndices.length - 1;
    } else {
      return;
    }

    const targetIndex = enabledIndices[nextPos];
    if (targetIndex === undefined) return;
    const targetOpt = options[targetIndex];
    if (!targetOpt) return;
    onChange(targetOpt.value);
    buttonRefs.current[targetIndex]?.focus();
  };

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={label}
      className={[
        'segmented',
        size === 'lg' ? 'segmented--lg' : '',
        fullWidth ? 'segmented--full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {thumb.ready && (
        <span
          className={['segmented__thumb', animateThumb ? 'segmented__thumb--animated' : '']
            .filter(Boolean)
            .join(' ')}
          style={{
            width: thumb.width,
            transform: `translate3d(${thumb.left}px, 0, 0)`,
          }}
          aria-hidden="true"
        />
      )}
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={opt.disabled}
            className="segmented__option"
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
