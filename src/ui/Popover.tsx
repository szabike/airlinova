import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { InsideGlassContext } from './Glass';
import { FADE_REDUCED, SPRING_SNAPPY, getTransition } from './motion';
import './Popover.css';

/* Apple HIG: only one popover open at a time across the window. */
const popoverChannel = new EventTarget();
const POPOVER_OPEN_EVENT = 'meridian-popover-open';

export type PopoverAlign = 'start' | 'center' | 'end';
export type PopoverSide = 'bottom' | 'top';

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  ariaLabel: string;
  align?: PopoverAlign;
  side?: PopoverSide;
  children: ReactNode;
}

export function Popover({
  open,
  onOpenChange,
  trigger,
  ariaLabel,
  align = 'start',
  side = 'bottom',
  children,
}: PopoverProps) {
  const id = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    origin: string;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    origin: 'top left',
    ready: false,
  });

  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  useEffect(() => {
    const onOtherOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== id && open) {
        onOpenChange(false);
      }
    };
    popoverChannel.addEventListener(POPOVER_OPEN_EVENT, onOtherOpen);
    return () => popoverChannel.removeEventListener(POPOVER_OPEN_EVENT, onOtherOpen);
  }, [id, open, onOpenChange]);

  useEffect(() => {
    if (open) {
      popoverChannel.dispatchEvent(new CustomEvent(POPOVER_OPEN_EVENT, { detail: id }));
    }
  }, [id, open]);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) {
      setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      return;
    }

    const update = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const panelWidth = panelRef.current?.offsetWidth ?? 280;
      const panelHeight = panelRef.current?.offsetHeight ?? 180;
      const gap = 8;

      let left = rect.left;
      let originX = 'left';
      if (align === 'center') {
        left = rect.left + rect.width / 2 - panelWidth / 2;
        originX = 'center';
      } else if (align === 'end') {
        left = rect.right - panelWidth;
        originX = 'right';
      }
      left = Math.max(12, Math.min(window.innerWidth - panelWidth - 12, left));

      let top = side === 'bottom' ? rect.bottom + gap : rect.top - panelHeight - gap;
      let originY = side === 'bottom' ? 'top' : 'bottom';
      if (side === 'bottom' && top + panelHeight > window.innerHeight - 12) {
        top = Math.max(12, rect.top - panelHeight - gap);
        originY = 'bottom';
      } else if (side === 'top' && top < 12) {
        top = rect.bottom + gap;
        originY = 'top';
      }

      setCoords({ top, left, origin: `${originY} ${originX}`, ready: true });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, align, side]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      onOpenChange(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onOpenChange(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={anchorRef} className="popover-anchor">
      {trigger}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-label={ariaLabel}
                className="glass glass--popover popover-panel popover-content"
                style={{
                  top: coords.top,
                  left: coords.left,
                  visibility: coords.ready ? 'visible' : 'hidden',
                  borderRadius: 'var(--radius-card)',
                  transformOrigin: coords.origin,
                }}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={
                  reducedMotion
                    ? { opacity: 0, transition: { duration: 0.1 } }
                    : { opacity: 0, scale: 0.96, transition: { duration: 0.14, ease: 'easeIn' } }
                }
                transition={reducedMotion ? FADE_REDUCED : getTransition(false, SPRING_SNAPPY)}
              >
                <InsideGlassContext.Provider value={true}>{children}</InsideGlassContext.Provider>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
