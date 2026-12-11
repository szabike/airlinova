import { FLEET } from '@/data/balance';
import type { AircraftClass } from '@/data/types';
import type { WorldDataset } from '@/data/worldLoader';
import { getCurrentGameYear, isAircraftAvailableInYear } from '@/sim/engine';
import { computeBulkDiscount } from '@/sim/fleet';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { AircraftGlyph, Button, SegmentedControl, Sheet } from '@/ui';
import { formatDistance, formatInt, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { Minus, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import './MarketSheet.css';

interface MarketSheetProps {
  world: WorldDataset | null;
}

type MarketTab = 'new' | 'used' | 'deliveries';
type ClassFilter = 'all' | AircraftClass;

const TAB_OPTIONS = [
  { value: 'new' as const, label: 'New Aircraft' },
  { value: 'used' as const, label: 'Second-Hand' },
  { value: 'deliveries' as const, label: 'Delivery Queue' },
];

const CLASS_FILTERS: { id: ClassFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'turboprop', label: 'Turboprop' },
  { id: 'regional', label: 'Regional' },
  { id: 'narrow', label: 'Narrowbody' },
  { id: 'wide', label: 'Widebody' },
  { id: 'freighter', label: 'Freighter' },
  { id: 'flagship', label: 'Flagship' },
];

export function MarketSheet({ world }: MarketSheetProps) {
  const open = useGameStore((s) => s.marketOpen);
  const setOpen = useGameStore((s) => s.setMarketOpen);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const showToast = useMapStore((s) => s.showToast);

  const [tab, setTab] = useState<MarketTab>('new');
  const [classFilter, setClassFilter] = useState<ClassFilter>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeId, setSelectedTypeId] = useState<string>('a320neo');
  const [orderMode, setOrderMode] = useState<'lease' | 'buy'>('lease');
  const [quantity, setQuantity] = useState(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const player = game?.airlines.find((a) => a.isPlayer);
  const leaseMult = game?.economy.leaseRateMultiplier ?? 1;

  const currentYear = game ? getCurrentGameYear(game) : 2026;

  const eraCatalog = useMemo(() => {
    if (!world) return [];
    const era = game?.era ?? 'classic';
    return world.aircraft.filter(
      (ac) =>
        ac.seatsMax > 0 &&
        (era === 'historical'
          ? isAircraftAvailableInYear(ac, currentYear, era)
          : ac.intro <= 2026 && (!ac.retire || ac.retire >= 2020)),
    );
  }, [world, game?.era, currentYear]);

  const brandOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ac of eraCatalog) {
      counts.set(ac.manufacturer, (counts.get(ac.manufacturer) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [eraCatalog]);

  const catalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eraCatalog
      .filter((ac) => {
        if (classFilter !== 'all' && ac.class !== classFilter) return false;
        if (brandFilter !== 'all' && ac.manufacturer !== brandFilter) return false;
        if (q) {
          const hay = `${ac.manufacturer} ${ac.model} ${ac.family} ${ac.class}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.priceUsd - b.priceUsd);
  }, [eraCatalog, classFilter, brandFilter, searchQuery]);

  const filteredUsedMarket = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (game?.usedMarket ?? []).filter((listing) => {
      const acType = world?.aircraft.find((t) => t.id === listing.typeId);
      if (!acType) return false;
      if (brandFilter !== 'all' && acType.manufacturer !== brandFilter) return false;
      if (q) {
        const hay = `${acType.manufacturer} ${acType.model} ${acType.family}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [game?.usedMarket, world, brandFilter, searchQuery]);

  const selectedType = useMemo(
    () => catalog.find((c) => c.id === selectedTypeId) ?? catalog[0] ?? null,
    [catalog, selectedTypeId],
  );

  const deliveries = useMemo(
    () => (player?.fleet ?? []).filter((f) => f.status === 'delivery'),
    [player],
  );

  const discount = computeBulkDiscount(quantity);
  const leaseWeek = selectedType ? Math.round(selectedType.leaseWeekUsd * leaseMult) : 0;
  const leaseDepositTotal = leaseWeek * FLEET.leaseDepositWeeks * quantity;
  const buyUnitPrice = selectedType ? Math.round(selectedType.priceUsd * (1 - discount)) : 0;
  const buyDepositTotal = Math.round(buyUnitPrice * FLEET.purchaseDepositPct) * quantity;

  const handlePlaceNewOrder = async () => {
    if (!selectedType) return;
    setErrorMsg(null);
    const res = await applyOrder({
      type: 'ORDER_AIRCRAFT',
      typeId: selectedType.id,
      mode: orderMode,
      quantity,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Order failed.');
      return;
    }
    showToast(
      `${orderMode === 'lease' ? 'Leased' : 'Ordered'} ${quantity}× ${selectedType.model}. Track arrival in Delivery Queue.`,
    );
  };

  const handleAcquireUsed = async (listingId: string, mode: 'buy' | 'lease', model: string) => {
    setErrorMsg(null);
    const res = await applyOrder({ type: 'BUY_USED_AIRCRAFT', listingId, mode });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Acquisition failed.');
      return;
    }
    showToast(`Acquired used ${model} (${mode}) — ready immediately in your fleet.`);
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Aircraft Market"
      subtitle={`Cash available: ${formatMoneyCompact(player?.cash ?? 0)} · Lease market ${Math.round(leaseMult * 100)}%`}
      detent="large"
      cancelLabel="Close"
      doneLabel="Done"
    >
      <div className="mkt-layout">
        <div className="mkt-toolbar">
          <SegmentedControl<MarketTab>
            label="Aircraft market section"
            options={TAB_OPTIONS}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setErrorMsg(null);
            }}
          />

          {tab !== 'deliveries' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
              {/* Search + Size Class row */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 340 }}>
                  <Search
                    size={14}
                    strokeWidth={1.75}
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--label-3)',
                      pointerEvents: 'none',
                    }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    className="rp-dest-input"
                    aria-label="Search aircraft market"
                    placeholder="Search model, brand, or family…"
                    style={{ paddingLeft: 32, paddingRight: searchQuery ? 30 : 12 }}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear aircraft search"
                      onClick={() => setSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--label-2)',
                        display: 'inline-flex',
                      }}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {tab === 'new' && (
                  <div
                    className="mkt-filters"
                    role="group"
                    aria-label="Filter aircraft by size class"
                  >
                    {CLASS_FILTERS.map((cf) => (
                      <Button
                        key={cf.id}
                        size="sm"
                        roleVariant="normal"
                        aria-pressed={classFilter === cf.id}
                        onClick={() => setClassFilter(cf.id)}
                      >
                        {cf.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {/* Manufacturer / Brand filter strip */}
              <div
                className="mkt-filters"
                role="group"
                aria-label="Filter aircraft by manufacturer brand"
              >
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={brandFilter === 'all'}
                  onClick={() => setBrandFilter('all')}
                >
                  All Brands
                </Button>
                {brandOptions.map((b) => (
                  <Button
                    key={b.name}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={brandFilter === b.name}
                    onClick={() => setBrandFilter(b.name)}
                  >
                    {b.name} ({b.count})
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rp-error-banner" role="alert">
            {errorMsg}
          </div>
        )}

        {/* Tab 1: New Aircraft Catalog + Lease vs Buy Calculator */}
        {tab === 'new' && (
          <div className="mkt-split">
            <div className="mkt-list">
              {catalog.length === 0 && (
                <div className="content-card" style={{ padding: 20, textAlign: 'center' }}>
                  <div className="t-headline">No matching aircraft</div>
                  <p className="t-caption" style={{ margin: '4px 0 10px' }}>
                    Try clearing your search or switching manufacturer brand.
                  </p>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    onClick={() => {
                      setSearchQuery('');
                      setBrandFilter('all');
                      setClassFilter('all');
                    }}
                  >
                    Reset filters
                  </Button>
                </div>
              )}
              {catalog.map((ac) => {
                const isSelected = selectedType?.id === ac.id;
                const wkRent = Math.round(ac.leaseWeekUsd * leaseMult);
                return (
                  <button
                    key={ac.id}
                    type="button"
                    className="mkt-row"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTypeId(ac.id);
                      setErrorMsg(null);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <AircraftGlyph
                        sizeClass={ac.class}
                        size={22}
                        bearingDeg={45}
                        style={{ color: 'var(--tint-text)' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="t-headline">
                          {ac.manufacturer} {ac.model}
                        </div>
                        <div className="t-caption t-num">
                          {ac.class === 'freighter'
                            ? `${Math.round(ac.cargoKg / 1000)}t cargo`
                            : `${ac.seatsMax} seats`}{' '}
                          · {formatDistance(ac.rangeKm, distanceUnit)} · {ac.burnLPer100Km} L/100km
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="t-callout t-num">{formatMoneyCompact(wkRent)}/wk</div>
                      <div className="t-micro t-num">{formatMoneyCompact(ac.priceUsd)} buy</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedType && (
              <div className="content-card mkt-detail-card">
                <div
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <div>
                    <div className="t-title-2">
                      {selectedType.manufacturer} {selectedType.model}
                    </div>
                    <div className="t-caption">
                      Family: {selectedType.family} · Runway {formatInt(selectedType.runwayNeedM)} m
                      · {selectedType.cruiseKmh} km/h
                    </div>
                  </div>
                  <AircraftGlyph
                    sizeClass={selectedType.class}
                    size={28}
                    bearingDeg={45}
                    style={{ color: 'var(--tint-text)' }}
                  />
                </div>

                {/* Quantity stepper + bulk discount indicator */}
                <div className="rp-row">
                  <div>
                    <div className="t-callout">Order Quantity</div>
                    <div className="t-micro">
                      {discount > 0
                        ? `Bulk buy discount: ${Math.round(discount * 100)}% off`
                        : '3+ buys unlock 3%–20% bulk discounts'}
                    </div>
                  </div>
                  <div className="rp-stepper">
                    <Button
                      size="sm"
                      roleVariant="normal"
                      iconOnly
                      aria-label="Decrease order quantity"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      <Minus size={14} strokeWidth={2} aria-hidden="true" />
                    </Button>
                    <span
                      className="t-headline t-num"
                      style={{ minWidth: 24, textAlign: 'center' }}
                    >
                      {quantity}
                    </span>
                    <Button
                      size="sm"
                      roleVariant="normal"
                      iconOnly
                      aria-label="Increase order quantity"
                      disabled={quantity >= 20}
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    >
                      <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {/* Side-by-side Lease vs Buy comparison */}
                <div className="mkt-compare">
                  <button
                    type="button"
                    className="mkt-option-box"
                    aria-pressed={orderMode === 'lease'}
                    onClick={() => setOrderMode('lease')}
                  >
                    <span className="t-headline">Lease</span>
                    <span className="t-title-2 t-num">{formatMoneyCompact(leaseWeek)}/wk</span>
                    <span className="t-micro t-num">
                      12-wk deposit: {formatMoneyCompact(leaseDepositTotal)}
                    </span>
                    <span className="t-micro">
                      Min {Math.round((selectedType.minLeaseWeeks / 52) * 10) / 10}y · Delivery ~
                      {Math.max(1, Math.round(selectedType.deliveryWeeks * 0.5))} wks
                    </span>
                  </button>

                  <button
                    type="button"
                    className="mkt-option-box"
                    aria-pressed={orderMode === 'buy'}
                    onClick={() => setOrderMode('buy')}
                  >
                    <span className="t-headline">Buy New</span>
                    <span className="t-title-2 t-num">
                      {formatMoneyCompact(buyUnitPrice * quantity)}
                    </span>
                    <span className="t-micro t-num">
                      20% deposit: {formatMoneyCompact(buyDepositTotal)}
                    </span>
                    <span className="t-micro">
                      Staged −18/−12/−6w · Delivery {selectedType.deliveryWeeks} wks
                    </span>
                  </button>
                </div>

                <div className="rp-card">
                  <div className="rp-row">
                    <span className="t-caption">Upfront due today</span>
                    <span className="t-headline t-num">
                      {formatMoneyExact(
                        orderMode === 'lease' ? leaseDepositTotal : buyDepositTotal,
                      )}
                    </span>
                  </div>
                  <div className="rp-row">
                    <span className="t-caption">Base weekly maintenance</span>
                    <span className="t-callout t-num">
                      {formatMoneyExact(selectedType.maintBaseWeekUsd)}/wk
                    </span>
                  </div>
                </div>

                <Button roleVariant="primary" onClick={() => void handlePlaceNewOrder()}>
                  {orderMode === 'lease'
                    ? `Lease ${quantity}× ${selectedType.model}`
                    : `Order ${quantity}× ${selectedType.model}`}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Second-Hand Aircraft Market (instant delivery) */}
        {tab === 'used' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p className="t-caption" style={{ margin: 0 }}>
              Pre-owned airframes deliver immediately with lower upfront cost, but carry higher
              age-escalated maintenance and lower cabin age scores. Refreshes every 4 weeks.
            </p>
            {filteredUsedMarket.length === 0 && (
              <div className="content-card" style={{ padding: 20, textAlign: 'center' }}>
                <div className="t-headline">No matching second-hand listings</div>
                <p className="t-caption" style={{ margin: '4px 0 0' }}>
                  Clear your brand or search filter to inspect all available frames.
                </p>
              </div>
            )}
            {filteredUsedMarket.map((listing) => {
              const acType = world?.aircraft.find((t) => t.id === listing.typeId);
              if (!acType) return null;
              return (
                <div
                  key={listing.id}
                  className="content-card"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <AircraftGlyph
                      sizeClass={acType.class}
                      size={22}
                      bearingDeg={45}
                      style={{ color: 'var(--tint-text)' }}
                    />
                    <div>
                      <div className="t-headline">
                        {acType.manufacturer} {acType.model}{' '}
                        <span className="t-caption">({listing.ageYears}y old)</span>
                      </div>
                      <div className="t-caption t-num">
                        {acType.seatsMax} seats · {formatInt(listing.blockHours)} BH · Condition{' '}
                        {listing.conditionPct}%
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Button
                      size="sm"
                      roleVariant="normal"
                      onClick={() => void handleAcquireUsed(listing.id, 'lease', acType.model)}
                    >
                      Lease {formatMoneyCompact(listing.leaseWeekUsd)}/wk
                    </Button>
                    <Button
                      size="sm"
                      roleVariant="primary"
                      onClick={() => void handleAcquireUsed(listing.id, 'buy', acType.model)}
                    >
                      Buy {formatMoneyCompact(listing.priceUsd)}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Tab 3: Delivery Queue */}
        {tab === 'deliveries' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {deliveries.length === 0 ? (
              <div className="content-card" style={{ padding: 24, textAlign: 'center' }}>
                <div className="t-headline">No aircraft on order</div>
                <p className="t-caption" style={{ margin: '4px 0 0' }}>
                  Orders placed from the New Aircraft tab appear here with delivery countdowns and
                  staged payment dates.
                </p>
              </div>
            ) : (
              deliveries.map((ac) => {
                const acType = world?.aircraft.find((t) => t.id === ac.typeId);
                const unpaid = ac.installments.filter((i) => !i.paid);
                const unpaidTotal = unpaid.reduce((s, i) => s + i.amountUsd, 0);
                return (
                  <div
                    key={ac.id}
                    className="content-card"
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div className="t-headline">
                        {acType?.manufacturer} {acType?.model}{' '}
                        <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                          {ac.reg}
                        </span>
                      </div>
                      <div className="t-caption t-num">
                        {ac.ownership === 'leased'
                          ? `Leased · ${formatMoneyCompact(ac.leaseWeekUsd)}/wk on arrival`
                          : `Purchase · ${unpaid.length} staged payment${unpaid.length === 1 ? '' : 's'} remaining (${formatMoneyCompact(unpaidTotal)})`}
                      </div>
                    </div>
                    <span className="t-headline t-num" style={{ color: 'var(--tint-text)' }}>
                      {ac.deliveryWeeksLeft} wk{ac.deliveryWeeksLeft === 1 ? '' : 's'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
