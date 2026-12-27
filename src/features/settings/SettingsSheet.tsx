import worldMetadata from '@/data/metadata.json';
import {
  clearCustomAircraftMods,
  getCustomAircraftMods,
  importCustomAircraftPack,
} from '@/data/mods';
import { useMapStore } from '@/state/mapStore';
import type { DistanceUnit } from '@/state/mapStore';
import { useThemeStore } from '@/state/themeStore';
import type { AppearanceMode } from '@/state/themeStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import type { InspectorSide } from '@/ui';
import { isSoundEnabled, playCabinChime, setSoundEnabled } from '@/ui/sound';
import { Keyboard, PackagePlus, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

const APPEARANCE_OPTIONS = [
  { value: 'system' as const, label: 'System' },
  { value: 'light' as const, label: 'Light' },
  { value: 'dark' as const, label: 'Dark' },
];

const SIDE_OPTIONS = [
  { value: 'trailing' as const, label: 'Trailing' },
  { value: 'leading' as const, label: 'Leading' },
];

const UNIT_OPTIONS = [
  { value: 'km' as const, label: 'Kilometers (km)' },
  { value: 'mi' as const, label: 'Miles (mi)' },
];

export function SettingsSheet() {
  const open = useMapStore((s) => s.settingsOpen);
  const setOpen = useMapStore((s) => s.setSettingsOpen);
  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const setInspectorSide = useMapStore((s) => s.setInspectorSide);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const setDistanceUnit = useMapStore((s) => s.setDistanceUnit);
  const perfHud = useMapStore((s) => s.interfaceLayers.perfHud);
  const toggleInterfaceLayer = useMapStore((s) => s.toggleInterfaceLayer);
  const showToast = useMapStore((s) => s.showToast);

  const appearance = useThemeStore((s) => s.appearance);
  const setAppearance = useThemeStore((s) => s.setAppearance);
  const reduceMotion = useThemeStore((s) => s.reduceMotion);
  const setReduceMotion = useThemeStore((s) => s.setReduceMotion);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);
  const increaseContrast = useThemeStore((s) => s.increaseContrast);
  const setIncreaseContrast = useThemeStore((s) => s.setIncreaseContrast);
  const resetPreferences = useThemeStore((s) => s.resetPreferences);

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [modCount, setModCount] = useState<number>(() => getCustomAircraftMods().length);
  const modInputRef = useRef<HTMLInputElement>(null);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playCabinChime(true);
    showToast(next ? 'Aviation soundscape enabled.' : 'Aviation soundscape muted.');
  };

  const handleImportMod = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importCustomAircraftPack(text);
      setModCount(res.total);
      showToast(`Installed ${res.added} custom aircraft mod(s) - reload page to load into market.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid mod pack JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Settings"
      subtitle="Appearance, soundscape, accessibility, mods, and map preferences"
      detent="medium"
      cancelLabel="Close"
      doneLabel="Done"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            Appearance (Follows OS by default)
          </div>
          <SegmentedControl<AppearanceMode>
            label="Theme appearance"
            options={APPEARANCE_OPTIONS}
            value={appearance}
            onChange={setAppearance}
            fullWidth
          />
        </div>

        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            Accessibility, Audio &amp; Performance
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={soundOn}
              leadingIcon={
                soundOn ? (
                  <Volume2 size={13} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <VolumeX size={13} strokeWidth={1.75} aria-hidden="true" />
                )
              }
              onClick={handleToggleSound}
            >
              Aviation Sound: {soundOn ? 'On' : 'Off'}
            </Button>
            <Button
              size="sm"
              roleVariant="plain"
              onClick={() => playCabinChime(true)}
            >
              Test Chime
            </Button>
            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={reduceMotion === 'on'}
              onClick={() => setReduceMotion(reduceMotion === 'on' ? 'off' : 'on')}
            >
              Reduce Motion
            </Button>
            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={reduceTransparency === 'on'}
              onClick={() => setReduceTransparency(reduceTransparency === 'on' ? 'off' : 'on')}
            >
              Reduce Glass
            </Button>
            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={increaseContrast === 'on'}
              onClick={() => setIncreaseContrast(increaseContrast === 'on' ? 'off' : 'on')}
            >
              High Contrast
            </Button>
            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={perfHud}
              onClick={() => toggleInterfaceLayer('perfHud')}
            >
              Performance HUD
            </Button>
            <Button size="sm" roleVariant="plain" onClick={resetPreferences}>
              Reset to OS defaults
            </Button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <div>
            <div className="t-headline" style={{ marginBottom: 6 }}>
              Inspector Edge
            </div>
            <SegmentedControl<InspectorSide>
              label="Inspector side"
              options={SIDE_OPTIONS}
              value={inspectorSide}
              onChange={setInspectorSide}
              fullWidth
            />
          </div>
          <div>
            <div className="t-headline" style={{ marginBottom: 6 }}>
              Distance Units
            </div>
            <SegmentedControl<DistanceUnit>
              label="Distance units"
              options={UNIT_OPTIONS}
              value={distanceUnit}
              onChange={setDistanceUnit}
              fullWidth
            />
          </div>
        </div>

        {/* Custom Aircraft Mod Pack Importer */}
        <div
          className="content-card"
          style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PackagePlus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span className="t-headline">Custom Aircraft Mod Packs</span>
            </div>
            <span className="t-micro t-num">{modCount} custom model{modCount === 1 ? '' : 's'} installed</span>
          </div>
          <p className="t-caption" style={{ margin: 0 }}>
            Import a local JSON aircraft pack (concept jets, custom turboprops, or community
            fleets). Stored privately in your browser.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              ref={modInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImportMod(e)}
            />
            <Button
              size="sm"
              roleVariant="normal"
              onClick={() => modInputRef.current?.click()}
            >
              Import JSON Pack
            </Button>
            {modCount > 0 && (
              <Button
                size="sm"
                roleVariant="destructive"
                leadingIcon={<Trash2 size={12} aria-hidden="true" />}
                onClick={() => {
                  clearCustomAircraftMods();
                  setModCount(0);
                  showToast('Cleared custom aircraft mods - reload to refresh catalog.');
                }}
              >
                Clear Mods
              </Button>
            )}
          </div>
        </div>

        {/* Keyboard Shortcuts Summary */}
        <div
          className="content-card"
          style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Keyboard size={15} strokeWidth={1.75} aria-hidden="true" />
            <span className="t-headline">Keyboard Shortcuts (Press ? anytime)</span>
          </div>
          <p className="t-caption t-mono" style={{ margin: 0, lineHeight: 1.6 }}>
            N: Next Week · O: Overview · M: Market · F: Finance · ⌘K / /: Search · 1-6: Lenses · H:
            Hide UI · R: Reset Globe · Esc: Close
          </p>
        </div>

        <div
          className="content-card"
          style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}
        >
          <div className="t-headline">About &amp; Open Data Credits</div>
          <p className="t-caption" style={{ margin: 0 }}>
            Airlinova Ruleset {worldMetadata.ruleset} ·{' '}
            {worldMetadata.counts.airports.toLocaleString()} airports ·{' '}
            {worldMetadata.counts.metros.toLocaleString()} metros ·{' '}
            {worldMetadata.counts.aircraftTypes + modCount} aircraft types.
          </p>
          <p className="t-caption" style={{ margin: 0 }}>
            {worldMetadata.sources.map((s) => `${s.name} (${s.license})`).join(' · ')}.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
