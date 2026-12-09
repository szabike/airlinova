import { formatGameWeek } from '@/sim/engine';
import type { SaveSlotSummary } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import {
  MANUAL_SLOT_IDS,
  deleteSaveSlot,
  listSaveSlots,
  parseImportedSave,
  serializeSaveForExport,
} from '@/state/saveDb';
import { Button, Sheet } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { Download, Save, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

export function SaveLoadSheet() {
  const open = useGameStore((s) => s.saveLoadOpen);
  const setOpen = useGameStore((s) => s.setSaveLoadOpen);
  const game = useGameStore((s) => s.game);
  const saveToSlot = useGameStore((s) => s.saveToSlot);
  const loadFromSlot = useGameStore((s) => s.loadFromSlot);
  const importState = useGameStore((s) => s.importState);
  const showToast = useMapStore((s) => s.showToast);

  const [slots, setSlots] = useState<Map<string, SaveSlotSummary>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshSlots = useCallback(async () => {
    try {
      const list = await listSaveSlots();
      setSlots(new Map(list.map((s) => [s.slotId, s])));
    } catch {
      setSlots(new Map());
    }
  }, []);

  useEffect(() => {
    if (open) void refreshSlots();
  }, [open, refreshSlots]);

  const handleExport = () => {
    if (!game) return;
    const blob = new Blob([serializeSaveForExport(game)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airlinova-wk${game.week}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Save exported as JSON.');
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedSave(text);
      await importState(parsed);
      showToast(`Imported save (${formatGameWeek(parsed.week)}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import save.');
    } finally {
      e.target.value = '';
    }
  };

  const allSlots = [
    { id: 'autosave', label: 'Autosave (Local IndexedDB)', readOnlySave: true },
    ...MANUAL_SLOT_IDS.map((id, i) => ({
      id,
      label: `Manual Slot ${i + 1}`,
      readOnlySave: false,
    })),
  ];

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Save & Load"
      subtitle="Browser-local IndexedDB persistence · 3 manual slots + JSON export"
      detent="medium"
      cancelLabel="Close"
      doneLabel="Done"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {allSlots.map((slot) => {
          const meta = slots.get(slot.id);
          return (
            <div
              key={slot.id}
              className="content-card"
              style={{
                padding: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div className="t-headline">{slot.label}</div>
                {meta ? (
                  <div className="t-caption t-num">
                    {meta.airlineName} ({meta.homeAirportId}) · {formatGameWeek(meta.week)} ·{' '}
                    {formatMoneyCompact(meta.cash)} · {meta.routeCount} routes
                  </div>
                ) : (
                  <div className="t-caption">Empty slot</div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                {!slot.readOnlySave && (
                  <Button
                    size="sm"
                    roleVariant="primary"
                    leadingIcon={<Save size={13} strokeWidth={1.75} aria-hidden="true" />}
                    onClick={async () => {
                      await saveToSlot(slot.id);
                      await refreshSlots();
                      showToast(`Saved to ${slot.label}.`);
                    }}
                  >
                    Save
                  </Button>
                )}
                {meta && (
                  <Button
                    size="sm"
                    roleVariant="normal"
                    onClick={async () => {
                      const ok = await loadFromSlot(slot.id);
                      if (ok) showToast(`Loaded ${slot.label}.`);
                    }}
                  >
                    Load
                  </Button>
                )}
                {meta && !slot.readOnlySave && (
                  <Button
                    size="sm"
                    roleVariant="plain"
                    iconOnly
                    aria-label={`Delete ${slot.label}`}
                    onClick={async () => {
                      await deleteSaveSlot(slot.id);
                      await refreshSlots();
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        <div style={{ display: 'flex', gap: 8, paddingTop: 6 }}>
          <Button
            size="sm"
            roleVariant="normal"
            leadingIcon={<Download size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={handleExport}
          >
            Export JSON
          </Button>
          <Button
            size="sm"
            roleVariant="normal"
            leadingIcon={<Upload size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>
      </div>
    </Sheet>
  );
}
