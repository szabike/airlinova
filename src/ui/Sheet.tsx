import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import type { PanInfo } from 'motion/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { InsideGlassContext } from './Glass';
import { FADE_REDUCED, SPRING_GESTURE, SPRING_UI, getTransition } from './motion';
import './Sheet.css';

export type SheetDetent = 'medium' | 'large';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  detent?: SheetDetent;
  /** Cancel sits top-leading (Apple HIG). */
  cancelLabel?: string;
  /** Primary completion button sits top-trailing (Apple HIG). */
  doneLabel?: string;
  onDone?: () => void;
  doneDisabled?: boolean;
  hasUnsavedChanges?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  detent = 'medium',
  cancelLabel = 'Cancel',
  doneLabel = 'Done',
  onDone,
  doneDisabled = false,
  hasUnsavedChanges = false,
  footer,
  children,
}: SheetProps) {
  const titleId = useId();
  const dragControls = useDragControls();
  const sheetRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  }, [hasUnsavedChanges, confirmDiscard, onClose]);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    document.documentElement.setAttribute('data-sheet-open', 'true');

    // Focus dialog container once on open (only if focus isn't already inside the sheet)
    const timer = window.setTimeout(() => {
      if (sheetRef.current && !sheetRef.current.contains(document.activeElement)) {
        sheetRef.current.focus();
      }
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        requestCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      document.documentElement.removeAttribute('data-sheet-open');
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 500) {
      requestClose();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? FADE_REDUCED : { duration: 0.2 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`glass glass--sheet sheet-shell sheet-shell--${detent}`}
            drag={reducedMotion ? false : 'y'}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.06, bottom: 0.5 }}
            onDragEnd={handleDragEnd}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.96 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
            transition={getTransition(reducedMotion, SPRING_UI)}
          >
            <InsideGlassContext.Provider value={true}>
              <div
                className="sheet-grabber-wrap"
                onPointerDown={(e) => {
                  if (!reducedMotion) dragControls.start(e);
                }}
                aria-hidden="true"
              >
                <span className="sheet-grabber" />
              </div>

              <div className="sheet-header">
                <div className="sheet-header__leading">
                  <Button roleVariant="cancel" size="sm" onClick={requestClose}>
                    {cancelLabel}
                  </Button>
                </div>
                <div className="sheet-header__center">
                  <h2 id={titleId} className="t-title-2" style={{ margin: 0 }}>
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="t-caption" style={{ margin: '2px 0 0' }}>
                      {subtitle}
                    </p>
                  )}
                </div>
                <div className="sheet-header__trailing">
                  {onDone ? (
                    <Button
                      roleVariant="primary"
                      size="sm"
                      onClick={onDone}
                      disabled={doneDisabled}
                    >
                      {doneLabel}
                    </Button>
                  ) : (
                    <Button roleVariant="primary" size="sm" onClick={requestClose}>
                      {doneLabel}
                    </Button>
                  )}
                </div>
              </div>

              {confirmDiscard && (
                <div className="sheet-unsaved-bar" role="alert">
                  <span className="t-callout">Discard unsaved changes?</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button roleVariant="normal" size="sm" onClick={() => setConfirmDiscard(false)}>
                      Keep editing
                    </Button>
                    <Button
                      roleVariant="destructive-solid"
                      size="sm"
                      onClick={() => {
                        setConfirmDiscard(false);
                        onClose();
                      }}
                    >
                      Discard
                    </Button>
                  </div>
                </div>
              )}

              <div className="sheet-body scroll-edge-mask">{children}</div>

              {footer && <div className="sheet-footer">{footer}</div>}
            </InsideGlassContext.Provider>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export { SPRING_GESTURE };
