import { COMPETITION } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { checkAllianceEligibility } from '@/sim/competition';
import { useGameStore } from '@/state/gameStore';
import type { CompetitionTab } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Inspector, SegmentedControl } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import {
  CheckCircle2,
  Compass,
  Gavel,
  Handshake,
  MapPin,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';

interface CompetitionInspectorProps {
  world: WorldDataset | null;
}

const TAB_OPTIONS: { value: CompetitionTab; label: string }[] = [
  { value: 'rivals', label: 'Rivals' },
  { value: 'alliances', label: 'Alliances' },
  { value: 'liquidation', label: 'Auctions & Liq.' },
];

const PERSONALITY_LABELS: Record<string, string> = {
  aggressive: 'Aggressive',
  copycat: 'Copycat',
  fortress: 'Fortress',
  niche: 'Niche',
  expansionist: 'Expansionist',
  balanced: 'Balanced',
};

export function CompetitionInspector({ world }: CompetitionInspectorProps) {
  const open = useGameStore((s) => s.competitionInspectorOpen);
  const setOpen = useGameStore((s) => s.setCompetitionInspectorOpen);
  const tab = useGameStore((s) => s.competitionTab);
  const setTab = useGameStore((s) => s.setCompetitionTab);
  const focusedRivalId = useGameStore((s) => s.focusedRivalId);
  const setFocusedRivalId = useGameStore((s) => s.setFocusedRivalId);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const showToast = useMapStore((s) => s.showToast);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const player = game?.airlines.find((a) => a.isPlayer);

  const leaderboard = useMemo(() => {
    if (!game) return [];
    return [...game.airlines]
      .filter((a) => !a.liquidated)
      .sort((a, b) => b.valuationUsd - a.valuationUsd);
  }, [game]);

  const codeshareCandidates = useMemo(() => {
    if (!game || !player) return [];
    const activePartnerIds = new Set(player.codeshares.map((c) => c.partnerAirlineId));
    return game.airlines
      .filter(
        (a) =>
          !a.isPlayer &&
          !a.bankrupt &&
          !a.liquidated &&
          !activePartnerIds.has(a.id) &&
          a.homeAirportId !== player.homeAirportId,
      )
      .sort((a, b) => b.valuationUsd - a.valuationUsd)
      .slice(0, 8);
  }, [game, player]);

  const flyToAirport = (iata?: string) => {
    if (!iata || !world) return;
    const ap = world.airportsByIata.get(iata);
    if (!ap) return;
    requestCamera({ lon: ap.lon, lat: ap.lat, zoom: 4.5, withInspectorOffset: true });
  };

  const handleJoinAlliance = async (allianceId: string, name: string) => {
    setBusyId(allianceId);
    setErrorMsg(null);
    const res = await applyOrder({ type: 'JOIN_ALLIANCE', allianceId });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not join alliance.');
    else showToast(`Joined ${name}`);
  };

  const handleLeaveAlliance = async () => {
    setBusyId('leave');
    setErrorMsg(null);
    const res = await applyOrder({ type: 'LEAVE_ALLIANCE' });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not leave alliance.');
    else showToast('Left airline alliance');
  };

  const handleSignCodeshare = async (partnerAirlineId: string, name: string) => {
    setBusyId(partnerAirlineId);
    setErrorMsg(null);
    const res = await applyOrder({ type: 'SIGN_CODESHARE', partnerAirlineId });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not sign codeshare.');
    else showToast(`Signed codeshare with ${name}`);
  };

  const handleEndCodeshare = async (codeshareId: string) => {
    setBusyId(codeshareId);
    setErrorMsg(null);
    await applyOrder({ type: 'END_CODESHARE', codeshareId });
    setBusyId(null);
  };

  const handleBuyLiquidation = async (offerId: string, modelName: string) => {
    setBusyId(offerId);
    setErrorMsg(null);
    const res = await applyOrder({ type: 'BUY_LIQUIDATION_AIRCRAFT', offerId });
    setBusyId(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not buy aircraft.');
    else showToast(`Acquired ${modelName} from liquidation sale`);
  };

  if (!game || !player) return null;

  const activeRivalsCount = game.airlines.filter((a) => !a.isPlayer && !a.liquidated).length;

  return (
    <Inspector
      open={open}
      onClose={() => setOpen(false)}
      side={inspectorSide}
      floating
      defaultWidth={400}
      title="Competition"
      subtitle={`${activeRivalsCount} active rivals · ${game.liquidationOffers.length} liquidation offers`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 5,
            background: 'var(--bg-elevated)',
            paddingBottom: 6,
            marginTop: -4,
            paddingTop: 4,
          }}
        >
          <SegmentedControl
            label="Competition view"
            value={tab}
            onChange={setTab}
            options={TAB_OPTIONS}
            size="md"
            fullWidth
          />
        </div>

        {errorMsg && (
          <div className="rp-error-banner" role="alert">
            {errorMsg}
          </div>
        )}

        {tab === 'rivals' && (
          <>
            {(() => {
              const playerRank = leaderboard.findIndex((a) => a.isPlayer) + 1;
              return (
                <div
                  className="solid-card"
                  style={{
                    padding: '8px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: 'var(--tint-soft)',
                  }}
                >
                  <span className="t-callout" style={{ fontWeight: 600 }}>
                    Your Rank: #{playerRank > 0 ? playerRank : leaderboard.length} of{' '}
                    {leaderboard.length}
                  </span>
                  <span className="t-headline tabular" style={{ color: 'var(--tint-text)' }}>
                    {formatMoneyCompact(player.valuationUsd)} cap
                  </span>
                </div>
              );
            })()}

            {focusedRivalId && (
              <div
                className="solid-card"
                style={{
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span className="t-caption">
                  Showing routes for{' '}
                  <strong>{game.airlines.find((a) => a.id === focusedRivalId)?.name}</strong>
                </span>
                <Button size="sm" roleVariant="plain" onClick={() => setFocusedRivalId(null)}>
                  Show all
                </Button>
              </div>
            )}

            <div className="solid-card" style={{ padding: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span className="t-headline">Global Leaderboard</span>
                <span className="t-caption">Click rival to inspect on map</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 280,
                  overflowY: 'auto',
                }}
              >
                {leaderboard.slice(0, 18).map((airline, idx) => {
                  const delta =
                    airline.prevValuationUsd > 0
                      ? ((airline.valuationUsd - airline.prevValuationUsd) /
                          airline.prevValuationUsd) *
                        100
                      : 0;
                  const isFocused = focusedRivalId === airline.id;
                  return (
                    <button
                      key={airline.id}
                      type="button"
                      onClick={() => {
                        if (airline.isPlayer) {
                          setFocusedRivalId(null);
                          flyToAirport(airline.homeAirportId);
                        } else {
                          setFocusedRivalId(isFocused ? null : airline.id);
                          flyToAirport(airline.homeAirportId);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 9px',
                        borderRadius: 'var(--radius-control)',
                        background: isFocused
                          ? 'var(--tint-soft)'
                          : airline.isPlayer
                            ? 'var(--fill-4)'
                            : 'transparent',
                        border: isFocused
                          ? '1px solid var(--tint)'
                          : '0.5px solid var(--separator)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span className="t-mono" style={{ width: 20, color: 'var(--label-3)' }}>
                          #{idx + 1}
                        </span>
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 99,
                            background: airline.livery,
                            flexShrink: 0,
                          }}
                          aria-hidden="true"
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            className="t-headline"
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {airline.name} {airline.isPlayer ? '(You)' : ''}
                          </div>
                          <div className="t-caption">
                            {airline.homeAirportId} · {airline.routes.length} routes ·{' '}
                            {airline.isPlayer
                              ? 'Player'
                              : (PERSONALITY_LABELS[airline.personality ?? 'balanced'] ??
                                'Balanced')}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div className="t-headline tabular">
                          {formatMoneyCompact(airline.valuationUsd)}
                        </div>
                        <div
                          className="t-caption tabular"
                          style={{
                            color: delta >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          {delta >= 0 ? (
                            <TrendingUp size={11} aria-hidden="true" />
                          ) : (
                            <TrendingDown size={11} aria-hidden="true" />
                          )}
                          {delta >= 0 ? '+' : ''}
                          {delta.toFixed(1)}%
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="solid-card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Compass size={14} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Recent Rival Decisions</span>
              </div>
              {game.rivalDecisions.length === 0 ? (
                <p className="t-caption">
                  No rival moves logged yet. AI airlines monitor routes above 80% load factor or
                  +10% above reference fares and explain every entry, fare war, and exit here.
                </p>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    maxHeight: 220,
                    overflowY: 'auto',
                  }}
                >
                  {game.rivalDecisions.slice(0, 10).map((d) => (
                    <div
                      key={d.id}
                      style={{
                        paddingBottom: 8,
                        borderBottom: '0.5px solid var(--separator)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span className="t-callout" style={{ fontWeight: 600 }}>
                          {d.summary}
                        </span>
                        {d.airportId && (
                          <Button
                            size="sm"
                            roleVariant="plain"
                            leadingIcon={<MapPin size={12} aria-hidden="true" />}
                            onClick={() => flyToAirport(d.airportId)}
                          >
                            {d.airportId}
                          </Button>
                        )}
                      </div>
                      <span className="t-caption">{d.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'alliances' && (
          <>
            <div className="solid-card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Global Alliances ({game.alliances.length})</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {game.alliances.map((al) => {
                  const isMember = player.allianceId === al.id;
                  const elig = checkAllianceEligibility(player, al);
                  return (
                    <div
                      key={al.id}
                      style={{
                        padding: 10,
                        borderRadius: 'var(--radius-control)',
                        border: isMember ? `1px solid ${al.color}` : '0.5px solid var(--separator)',
                        background: isMember ? 'var(--tint-soft)' : 'var(--bg-elevated)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 99,
                              background: al.color,
                            }}
                            aria-hidden="true"
                          />
                          <span className="t-headline">{al.name}</span>
                        </div>
                        <span
                          className="t-caption tabular"
                          style={{ color: 'var(--profit-text)', fontWeight: 600 }}
                        >
                          +{Math.round(al.feedDemandBoost * 100)}% feed
                        </span>
                      </div>
                      <span className="t-caption">{al.motto}</span>
                      <div className="t-caption tabular">
                        {al.memberAirlineIds.length} members · Entry{' '}
                        {formatMoneyCompact(al.initiationFeeUsd)} ·{' '}
                        {formatMoneyCompact(al.weeklyDuesUsd)}/wk dues · Req: {al.minRoutes}+
                        routes, {al.minQuality}+ quality
                      </div>
                      {isMember ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginTop: 2,
                          }}
                        >
                          <span
                            className="t-caption"
                            style={{
                              color: 'var(--profit-text)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" /> Active Member
                          </span>
                          <Button
                            size="sm"
                            roleVariant="destructive"
                            disabled={busyId === 'leave'}
                            onClick={() => void handleLeaveAlliance()}
                          >
                            Leave
                          </Button>
                        </div>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            marginTop: 2,
                          }}
                        >
                          <span
                            className="t-caption"
                            style={{
                              color: elig.eligible ? 'var(--profit-text)' : 'var(--label-2)',
                            }}
                          >
                            {elig.eligible ? 'All criteria met' : elig.reasons[0]}
                          </span>
                          <Button
                            size="sm"
                            roleVariant="primary"
                            disabled={(!elig.eligible && !game.sandbox) || busyId === al.id}
                            onClick={() => void handleJoinAlliance(al.id, al.name)}
                          >
                            Join
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="solid-card" style={{ padding: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  className="t-headline"
                >
                  <Handshake size={15} strokeWidth={1.75} aria-hidden="true" />
                  Bilateral Codeshares ({player.codeshares.length}/{COMPETITION.maxCodeshares})
                </span>
                <span className="t-caption">
                  +{Math.round(COMPETITION.codeshareDemandBoost * 100)}% hub feed
                </span>
              </div>

              {player.codeshares.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                  {player.codeshares.map((cs) => (
                    <div
                      key={cs.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        borderRadius: 'var(--radius-control)',
                        background: 'var(--tint-soft)',
                      }}
                    >
                      <div>
                        <div className="t-callout" style={{ fontWeight: 600 }}>
                          {cs.partnerName} ({cs.hubIata})
                        </div>
                        <div className="t-caption">
                          +{Math.round(cs.demandBoost * 100)}% feed ·{' '}
                          {formatMoneyCompact(cs.weeklyFeeUsd)}/wk
                        </div>
                      </div>
                      <Button
                        size="sm"
                        roleVariant="plain"
                        disabled={busyId === cs.id}
                        onClick={() => void handleEndCodeshare(cs.id)}
                      >
                        End
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {codeshareCandidates.slice(0, 5).map((rv) => (
                  <div
                    key={rv.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 0',
                      borderBottom: '0.5px solid var(--separator)',
                    }}
                  >
                    <div>
                      <div className="t-callout" style={{ fontWeight: 500 }}>
                        {rv.name}
                      </div>
                      <div className="t-caption">
                        Hub {rv.homeAirportId} ·{' '}
                        {formatMoneyCompact(COMPETITION.codeshareWeeklyFeeUsd)}/wk
                      </div>
                    </div>
                    <Button
                      size="sm"
                      roleVariant="normal"
                      disabled={
                        player.codeshares.length >= COMPETITION.maxCodeshares || busyId === rv.id
                      }
                      onClick={() => void handleSignCodeshare(rv.id, rv.name)}
                    >
                      Sign
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'liquidation' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Congested Mega-Hub Slot Auctions */}
            <div className="solid-card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Congested Hub Slot Auctions</span>
              </div>
              {(game.slotAuctions ?? []).length === 0 ? (
                <p className="t-caption">
                  Next scarce mega-hub slot auction refreshes every 8 weeks.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(game.slotAuctions ?? []).map((auc) => (
                    <div
                      key={auc.id}
                      style={{
                        padding: 10,
                        borderRadius: 'var(--radius-control)',
                        border: '0.5px solid var(--separator)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div className="t-callout" style={{ fontWeight: 600 }}>
                          {auc.iata} · {auc.city}
                        </div>
                        <div className="t-micro">
                          +1 Gate ({auc.slotsCount} slots/wk) · Min{' '}
                          {formatMoneyCompact(auc.minBidUsd)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        roleVariant="primary"
                        disabled={!game.sandbox && player.cash < auc.minBidUsd}
                        onClick={async () => {
                          const res = await applyOrder({
                            type: 'BID_SLOT_AUCTION',
                            auctionId: auc.id,
                            bidUsd: auc.minBidUsd,
                          });
                          if (res.ok) showToast(`Won slot auction at ${auc.iata}!`);
                          else if (res.error) showToast(res.error);
                        }}
                      >
                        Win Slot
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="solid-card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Gavel size={15} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Bankruptcy Liquidation Sales</span>
              </div>
            {game.liquidationOffers.length === 0 ? (
              <p className="t-caption">
                No airlines are currently liquidating. When an AI competitor fails a second time,
                its fleet is listed here at exact book value for 8 weeks with instant delivery.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {game.liquidationOffers.map((offer) => {
                  const acType = world?.aircraft.find((a) => a.id === offer.typeId);
                  const weeksLeft = Math.max(1, offer.expiresWeek - game.week);
                  return (
                    <div
                      key={offer.id}
                      style={{
                        padding: 10,
                        borderRadius: 'var(--radius-control)',
                        border: '0.5px solid var(--separator)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span className="t-headline">
                          {acType ? `${acType.manufacturer} ${acType.model}` : offer.typeId}
                        </span>
                        <span
                          className="t-caption"
                          style={{ color: 'var(--warn-text)', fontWeight: 600 }}
                        >
                          {weeksLeft}w left
                        </span>
                      </div>
                      <div className="t-caption">
                        Ex-{offer.sellerName} ({offer.reg}) · {offer.ageYears}y old ·{' '}
                        {offer.blockHours.toLocaleString('en-US')} BH
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span className="t-headline tabular">
                          {formatMoneyCompact(offer.bookValueUsd)} book value
                        </span>
                        <Button
                          size="sm"
                          roleVariant="primary"
                          disabled={
                            (!game.sandbox && player.cash < offer.bookValueUsd) ||
                            busyId === offer.id
                          }
                          onClick={() =>
                            void handleBuyLiquidation(offer.id, acType?.model ?? offer.typeId)
                          }
                        >
                          Buy now
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        )}
      </div>
    </Inspector>
  );
}
