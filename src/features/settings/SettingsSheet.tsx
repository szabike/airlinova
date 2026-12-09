import worldMetadata from '@/data/metadata.json';
import { useMapStore } from '@/state/mapStore';
import type { DistanceUnit } from '@/state/mapStore';
import { useThemeStore } from '@/state/themeStore';
import type { AppearanceMode } from '@/state/themeStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import type { InspectorSide } from '@/ui';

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

  const appearance = useThemeStore((s) => s.appearance);
  const setAppearance = useThemeStore((s) => s.setAppearance);
  const reduceMotion = useThemeStore((s) => s.reduceMotion);
  const setReduceMotion = useThemeStore((s) => s.setReduceMotion);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);
  const increaseContrast = useThemeStore((s) => s.increaseContrast);
  const setIncreaseContrast = useThemeStore((s) => s.setIncreaseContrast);
  const resetPreferences = useThemeStore((s) => s.resetPreferences);

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Settings"
      subtitle="Appearance, accessibility, and map preferences"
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
            Accessibility &amp; Performance
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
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

        <div
          className="content-card"
          style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}
        >
          <div className="t-headline">About &amp; Open Data Credits</div>
          <p className="t-caption" style={{ margin: 0 }}>
            Airlinova Ruleset {worldMetadata.ruleset} ·{' '}
            {worldMetadata.counts.airports.toLocaleString()} airports ·{' '}
            {worldMetadata.counts.metros.toLocaleString()} metros ·{' '}
            {worldMetadata.counts.aircraftTypes} aircraft types.
          </p>
          <p className="t-caption" style={{ margin: 0 }}>
            {worldMetadata.sources.map((s) => `${s.name} (${s.license})`).join(' · ')}.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
