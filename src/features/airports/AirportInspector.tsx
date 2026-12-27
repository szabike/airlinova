import { AIRPORTS, FLEET } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { getAirportMarketShare } from '@/sim/competition';
import { getUsedSlotsAtAirport } from '@/sim/economics';
import { computeHubUpgradeEligibility } from '@/sim/fleet';
import { computeHotAndHighRangeFactor, isCurfewAirport } from '@/sim/network';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Inspector } from '@/ui';
import { formatInt, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { Award, Crosshair, Minus, Plus, Route } from 'lucide-react';
import { useMemo } from 'react';
import './AirportInspector.tsx.css';

interface AirportInspectorProps {
  world: WorldDataset | null;
}

const HUB_TIER_LABELS: Record<string, string> = {
  none: 'Station',
  focus: 'Focus City',
  hub: 'Hub',
  major_hub: 'Major Hub',
  gateway: 'International Gateway',
};

export function AirportInspector({ world }: AirportInspectorProps) {
  const selectedAirportId = useMapStore((s) => s.selectedAirportId);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const inspectorOpen = useMapStore((s) => s.inspectorOpen);
  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const setInspectorOpen = useMapStore((s) => s.setInspectorOpen);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const showToast = useMapStore((s) => s.showToast);

  const game = useGameStore((s) => s.game);
  const player = game?.airlines[0];
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const applyOrder = useGameStore((s) => s.applyOrder);

  const airport = selectedAirportId ? world?.airportsByIata.get(selectedAirportId) : undefined;
  const metro = airport ? world?.metrosById.get(airport.metroId) : undefined;
  const country = airport ? world?.countriesById.get(airport.countryId) : undefined;
  const isHome = airport?.iata === homeAirportId;
  const gatesHere = airport ? (player?.gates[airport.iata] ?? 0) : 0;
  const slotsUsed = airport && player ? getUsedSlotsAtAirport(player, airport.iata) : 0;
  const slotsCap = gatesHere * AIRPORTS.slotsPerGatePerWeek;
  const isSelfHandled = airport ? Boolean(player?.selfHandledStations[airport.iata]) : false;
  const hasMroHangar = airport ? Boolean(player?.mroHangars?.[airport.iata]) : false;
  const hasLounge = airport ? Boolean(player?.ffp?.lounges[airport.iata]) : false;

  const hubStatus = useMemo(() => {
    if (!airport || !player || !world) return null;
    return computeHubUpgradeEligibility(player, airport.iata, {
      airportsByIata: world.airportsByIata,
      metrosById: world.metrosById,
      aircraftById: new Map(world.aircraft.map((a) => [a.id, a])),
      aircraftList: world.aircraft,
    });
  }, [airport, player, world]);

  const marketShares = useMemo(() => {
    if (!airport || !game) return [];
    return getAirportMarketShare(game, airport.iata).slice(0, 5);
  }, [airport, game]);

  const runwayDisplay = airport
    ? distanceUnit === 'mi'
      ? `${formatInt(airport.runwayM * 3.28084)} ft`
      : `${formatInt(airport.runwayM)} m`
    : '-';

  const handleGateChange = async (delta: number) => {
    if (!airport) return;
    const res = await applyOrder({ type: 'LEASE_GATE', iata: airport.iata, delta });
    if (!res.ok) {
      showToast(res.error ?? 'Gate update failed.');
      return;
    }
    showToast(
      delta > 0
        ? `Leased +1 gate at ${airport.iata} (+50 slots/wk).`
        : `Released 1 gate at ${airport.iata}.`,
    );
  };

  const handleHubUpgrade = async () => {
    if (!airport || !hubStatus?.nextTier) return;
    const res = await applyOrder({ type: 'UPGRADE_HUB', iata: airport.iata });
    if (!res.ok) {
      showToast(res.error ?? 'Hub upgrade failed.');
      return;
    }
    showToast(`Upgraded ${airport.iata} to ${HUB_TIER_LABELS[hubStatus.nextTier]}!`);
  };

  const handleToggleSelfHandled = async () => {
    if (!airport) return;
    const res = await applyOrder({ type: 'TOGGLE_SELF_HANDLED', iata: airport.iata });
    if (!res.ok) {
      showToast(res.error ?? 'Could not update station handling.');
      return;
    }
    showToast(
      isSelfHandled
        ? `Disabled self-handling at ${airport.iata}.`
        : `Enabled self-handled station at ${airport.iata} (−35% handling, +3 OTP).`,
    );
  };

  return (
    <Inspector
      open={Boolean(inspectorOpen && airport)}
      onClose={() => setInspectorOpen(false)}
      side={inspectorSide}
      floating={true}
      eyebrow={
        airport && (
          <>
            <span className="t-mono" style={{ color: 'var(--tint-text)', fontWeight: 600 }}>
              {airport.iata} · {airport.icao}
            </span>
            <span className="ap-tier-badge">
              {isHome
                ? `Home · ${HUB_TIER_LABELS[hubStatus?.currentTier ?? 'none']}`
                : `${airport.tier} airport`}
            </span>
            {isCurfewAirport(airport.iata) && (
              <span className="ap-tier-badge" style={{ color: 'var(--warn-text)' }}>
                Night Curfew
              </span>
            )}
            {computeHotAndHighRangeFactor(airport) < 1 && (
              <span className="ap-tier-badge" style={{ color: 'var(--warn-text)' }}>
                Hot &amp; High ({formatInt(airport.elevationFt)} ft)
              </span>
            )}
          </>
        )
      }
      title={airport?.name ?? 'Airport'}
      subtitle={
        airport
          ? `${airport.city}, ${country?.name ?? airport.countryId} · ${airport.tz}`
          : undefined
      }
      headerActions={
        airport && (
          <Button
            roleVariant="plain"
            size="sm"
            iconOnly
            shape="capsule"
            aria-label={`Center map on ${airport.iata}`}
            onClick={() =>
              requestCamera({
                lon: airport.lon,
                lat: airport.lat,
                zoom: 7,
                withInspectorOffset: true,
              })
            }
          >
            <Crosshair size={15} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )
      }
      footer={
        airport && (
          <>
            <span className="t-caption t-num">
              {gatesHere > 0
                ? `${gatesHere} gate${gatesHere > 1 ? 's' : ''} · ${slotsUsed}/${slotsCap} slots`
                : '0 gates leased'}
            </span>
            <Button
              roleVariant="primary"
              size="sm"
              leadingIcon={<Route size={14} strokeWidth={2} aria-hidden="true" />}
              onClick={() => {
                setInspectorOpen(false);
                if (isHome) {
                  openRoutePlanner(airport.iata, null);
                } else {
                  openRoutePlanner(homeAirportId, airport.iata);
                }
              }}
            >
              Plan route
            </Button>
          </>
        )
      }
    >
      {airport && (
        <div className="ap-inspector-stack">
          {/* Gates, Slots & Self-Handled Station */}
          <div>
            <div className="t-headline" style={{ marginBottom: 6 }}>
              Gates, Slots &amp; Ground Handling
            </div>
            <div className="ap-section-card">
              <div className="ap-row" style={{ alignItems: 'center' }}>
                <div>
                  <div className="t-callout t-num">
                    {gatesHere} gate{gatesHere === 1 ? '' : 's'} ({slotsUsed}/{slotsCap} slots)
                  </div>
                  <div className="t-micro t-num">
                    Rent {formatMoneyCompact(airport.fees.gateRentWeekUsd)}/wk · Deposit{' '}
                    {formatMoneyCompact(airport.fees.gateRentWeekUsd * 4)}
                  </div>
                </div>
                <div className="rp-stepper">
                  <Button
                    size="sm"
                    roleVariant="normal"
                    iconOnly
                    aria-label={`Release 1 gate at ${airport.iata}`}
                    disabled={gatesHere <= 0}
                    onClick={() => void handleGateChange(-1)}
                  >
                    <Minus size={14} strokeWidth={2} aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    iconOnly
                    aria-label={`Lease 1 gate at ${airport.iata}`}
                    onClick={() => void handleGateChange(1)}
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="ap-row" style={{ alignItems: 'center' }}>
                <div>
                  <div className="t-callout">Self-handled station</div>
                  <div className="t-micro t-num">
                    {formatMoneyCompact(FLEET.selfHandledStationWeekByTierUsd[airport.tier])}/wk ·
                    −35% handling · +3 OTP
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={isSelfHandled}
                  disabled={gatesHere === 0}
                  onClick={() => void handleToggleSelfHandled()}
                >
                  {isSelfHandled ? 'Active' : 'Enable'}
                </Button>
              </div>

              <div className="ap-row" style={{ alignItems: 'center' }}>
                <div>
                  <div className="t-callout">Ownable MRO Hangar</div>
                  <div className="t-micro t-num">
                    {hasMroHangar
                      ? 'Active · -30% C/D checks · -18% fleet maint'
                      : `${formatMoneyCompact(FLEET.mroHangarBuildCostByTierUsd[airport.tier])} · -30% checks · -18% maint`}
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  disabled={gatesHere === 0 || hasMroHangar}
                  onClick={async () => {
                    const res = await applyOrder({ type: 'BUILD_MRO_HANGAR', iata: airport.iata });
                    if (res.ok) showToast(`Opened MRO Hangar at ${airport.iata}!`);
                    else if (res.error) showToast(res.error);
                  }}
                >
                  {hasMroHangar ? 'Built' : 'Build'}
                </Button>
              </div>

              <div className="ap-row" style={{ alignItems: 'center' }}>
                <div>
                  <div className="t-callout">Flagship FFP Lounge</div>
                  <div className="t-micro t-num">
                    {hasLounge
                      ? 'Open · +5% Business & First capture'
                      : `${formatMoneyCompact(airport.tier === 'mega' ? 4_500_000 : airport.tier === 'major' ? 2_800_000 : 1_400_000)} · boosts premium yield`}
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  disabled={gatesHere === 0 || hasLounge}
                  onClick={async () => {
                    const res = await applyOrder({ type: 'BUILD_LOUNGE', iata: airport.iata });
                    if (res.ok) showToast(`Opened Flagship Lounge at ${airport.iata}!`);
                    else if (res.error) showToast(res.error);
                  }}
                >
                  {hasLounge ? 'Open' : 'Build'}
                </Button>
              </div>

              {!isHome && gatesHere > 0 && (
                <div className="ap-row" style={{ alignItems: 'center' }}>
                  <div>
                    <div className="t-callout">Close station / hub</div>
                    <div className="t-micro">
                      {slotsUsed > 0
                        ? `Cancel ${slotsUsed} weekly slot${slotsUsed === 1 ? '' : 's'} first`
                        : 'Release all gates & stop weekly station rent'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    roleVariant="destructive"
                    disabled={slotsUsed > 0}
                    onClick={async () => {
                      const res = await applyOrder({ type: 'CLOSE_STATION', iata: airport.iata });
                      if (res.ok) {
                        showToast(`Closed station at ${airport.iata}.`);
                      } else if (res.error) {
                        showToast(res.error);
                      }
                    }}
                  >
                    Close station
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Airport Seat Market Share */}
          {marketShares.length > 0 && (
            <div>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Carrier Seat Share at {airport.iata}
              </div>
              <div
                className="ap-section-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div
                  style={{
                    display: 'flex',
                    height: 8,
                    borderRadius: 99,
                    overflow: 'hidden',
                    background: 'var(--fill-2)',
                  }}
                  role="img"
                  aria-label={`Carrier seat share: ${marketShares.map((m) => `${m.name} ${m.sharePct}%`).join(', ')}`}
                >
                  {marketShares.map((m) => (
                    <div
                      key={m.airlineId}
                      style={{
                        width: `${Math.max(3, m.sharePct)}%`,
                        background: m.isPlayer ? 'var(--tint)' : m.livery,
                      }}
                    />
                  ))}
                </div>
                {marketShares.map((m) => (
                  <div key={m.airlineId} className="ap-row">
                    <span
                      className="t-callout"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: m.isPlayer ? 'var(--tint)' : m.livery,
                        }}
                        aria-hidden="true"
                      />
                      {m.name} {m.isPlayer ? '(You)' : ''}
                    </span>
                    <span className="t-callout t-num">{m.sharePct}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hub Tier Progression */}
          {hubStatus && (
            <div>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Hub Tier · {HUB_TIER_LABELS[hubStatus.currentTier]}
              </div>
              <div className="ap-section-card">
                {hubStatus.nextTier ? (
                  <>
                    <div className="ap-row">
                      <span className="t-caption">Next tier</span>
                      <span className="t-callout">
                        {HUB_TIER_LABELS[hubStatus.nextTier]} (+{hubStatus.nextQualityBonus}{' '}
                        quality)
                      </span>
                    </div>
                    <div className="ap-row">
                      <span className="t-caption">Gates required</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color:
                            hubStatus.gatesHave >= hubStatus.gatesNeed
                              ? 'var(--profit-text)'
                              : 'var(--label-2)',
                        }}
                      >
                        {hubStatus.gatesHave} / {hubStatus.gatesNeed}
                      </span>
                    </div>
                    {hubStatus.routesNeed > 0 && (
                      <div className="ap-row">
                        <span className="t-caption">Routes required</span>
                        <span className="t-callout t-num">
                          {hubStatus.routesHave} / {hubStatus.routesNeed}
                        </span>
                      </div>
                    )}
                    {hubStatus.intlNeed > 0 && (
                      <div className="ap-row">
                        <span className="t-caption">Intl destinations</span>
                        <span className="t-callout t-num">
                          {hubStatus.intlHave} / {hubStatus.intlNeed}
                        </span>
                      </div>
                    )}
                    <div style={{ paddingTop: 8 }}>
                      <Button
                        size="sm"
                        roleVariant="primary"
                        disabled={!hubStatus.eligible}
                        leadingIcon={<Award size={14} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => void handleHubUpgrade()}
                      >
                        Upgrade to {HUB_TIER_LABELS[hubStatus.nextTier]} (
                        {formatMoneyCompact(hubStatus.upgradeCostUsd)})
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="t-callout" style={{ color: 'var(--profit-text)' }}>
                    Maximum International Gateway tier achieved (+20 route quality).
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Infrastructure */}
          <div className="ap-section-card">
            <div className="ap-row">
              <span className="t-caption">Longest runway</span>
              <span className="t-callout t-num">{runwayDisplay}</span>
            </div>
            <div className="ap-row">
              <span className="t-caption">Elevation</span>
              <span className="t-callout t-num">{formatInt(airport.elevationFt)} ft</span>
            </div>
            <div className="ap-row">
              <span className="t-caption">Narrowbody / Widebody landing</span>
              <span className="t-callout t-num">
                {formatMoneyExact(airport.fees.landingBaseUsd.narrow)} /{' '}
                {formatMoneyExact(airport.fees.landingBaseUsd.wide)}
              </span>
            </div>
          </div>

          {/* Metro Demand Pool */}
          {metro && (
            <div>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Metro Market · {metro.name}
              </div>
              <div className="ap-section-card">
                <div className="ap-row">
                  <span className="t-caption">Catchment population</span>
                  <span className="t-callout t-num">{formatInt(metro.pop)}</span>
                </div>
                <div className="ap-row">
                  <span className="t-caption">GDP per capita</span>
                  <span className="t-callout t-num">{formatMoneyExact(metro.gdpPerCap)}</span>
                </div>
                <div className="ap-row">
                  <span className="t-caption">Tourism index</span>
                  <span className="t-callout t-num">{metro.tourism.toFixed(2)}×</span>
                </div>
                <div className="ap-row">
                  <span className="t-caption">Metro airports</span>
                  <span className="t-mono">{metro.airportIds.join(', ')}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Inspector>
  );
}
