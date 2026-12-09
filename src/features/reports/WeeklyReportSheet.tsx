import { formatGameWeek } from '@/sim/engine';
import { useGameStore } from '@/state/gameStore';
import { Sheet } from '@/ui';
import { formatMoneyCompact, formatMoneyExact } from '@/ui/format';

export function WeeklyReportSheet() {
  const open = useGameStore((s) => s.weeklyReportOpen);
  const setOpen = useGameStore((s) => s.setWeeklyReportOpen);
  const setSelectedRouteId = useGameStore((s) => s.setSelectedRouteId);
  const report = useGameStore((s) => s.game?.lastReport ?? null);

  return (
    <Sheet
      open={open && Boolean(report)}
      onClose={() => setOpen(false)}
      title={report ? `Weekly Report · ${formatGameWeek(report.week)}` : 'Weekly Report'}
      subtitle="Exact cash flow, P&L breakdown, and biggest route movers"
      detent="large"
      cancelLabel="Close"
      doneLabel="Continue"
    >
      {report && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 4 Headline KPI Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 12,
            }}
          >
            <div className="content-card" style={{ padding: 14 }}>
              <div className="t-caption">Cash Balance</div>
              <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
                {formatMoneyCompact(report.kpis.cash)}
              </div>
              <div
                className="t-callout t-num"
                style={{
                  color: report.kpis.cashDelta >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                }}
              >
                {report.kpis.cashDelta >= 0 ? '▲ ' : '▼ '}
                {formatMoneyCompact(report.kpis.cashDelta, true)} this wk
              </div>
            </div>

            <div className="content-card" style={{ padding: 14 }}>
              <div className="t-caption">Net Profit</div>
              <div
                className="t-title-1 t-num"
                style={{
                  margin: '4px 0',
                  color: report.pnl.netProfit >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                }}
              >
                {formatMoneyCompact(report.pnl.netProfit, true)}
              </div>
              <div className="t-callout t-num" style={{ color: 'var(--label-2)' }}>
                Margin {report.kpis.profitMarginPct}%
              </div>
            </div>

            <div className="content-card" style={{ padding: 14 }}>
              <div className="t-caption">Load Factor</div>
              <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
                {(report.kpis.loadFactor * 100).toFixed(1)}%
              </div>
              <div className="t-callout t-num" style={{ color: 'var(--label-2)' }}>
                {report.kpis.paxPerWeek.toLocaleString()} pax/wk
              </div>
            </div>

            <div className="content-card" style={{ padding: 14 }}>
              <div className="t-caption">Jet-A Fuel Index</div>
              <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
                {report.kpis.fuelIndex.toFixed(2)}×
              </div>
              <div className="t-callout t-num" style={{ color: 'var(--label-2)' }}>
                Yield {report.kpis.yieldCentsPerPkm}¢/pkm
              </div>
            </div>
          </div>

          {/* Where the Money Went (P&L Waterfall Table) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            <div className="content-card" style={{ padding: 16 }}>
              <div className="t-headline" style={{ marginBottom: 10 }}>
                Where the Money Went (Weekly P&amp;L)
              </div>
              <div className="rp-row">
                <span className="t-caption">Total Revenue</span>
                <span className="t-callout t-num">
                  {formatMoneyExact(report.waterfall.revenue)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Flying (Fuel, Landing, Ops)</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(report.waterfall.flying)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Fleet (Leases &amp; Maintenance)</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(report.waterfall.fleet)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Staff &amp; Insurance</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(report.waterfall.staff)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Gates &amp; HQ Overhead</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(report.waterfall.gatesAndHq)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Corporate Tax (20%)</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(report.waterfall.loansAndTax)}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-headline">Net Cash Result</span>
                <span
                  className="t-headline t-num"
                  style={{
                    color:
                      report.waterfall.netCash >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                  }}
                >
                  {report.waterfall.netCash >= 0 ? '▲ ' : '▼ '}
                  {formatMoneyExact(report.waterfall.netCash, true)}
                </span>
              </div>
            </div>

            {/* Route Movers & Events */}
            <div className="content-card" style={{ padding: 16 }}>
              <div className="t-headline" style={{ marginBottom: 10 }}>
                Route Performance ({report.movers.length})
              </div>
              {report.movers.length === 0 ? (
                <p className="t-caption" style={{ margin: 0 }}>
                  No active routes flew this week. Use Open route in the bottom dock to launch your
                  first service.
                </p>
              ) : (
                report.movers.map((m) => (
                  <button
                    key={m.routeId}
                    type="button"
                    className="rp-row"
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => {
                      setOpen(false);
                      setSelectedRouteId(m.routeId);
                    }}
                  >
                    <div>
                      <div className="t-callout t-mono">{m.label}</div>
                      <div className="t-micro t-num">Load {(m.loadFactor * 100).toFixed(1)}%</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div
                        className="t-callout t-num"
                        style={{
                          color: m.profit >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                        }}
                      >
                        {m.profit >= 0 ? '▲ ' : '▼ '}
                        {formatMoneyCompact(m.profit, true)}
                      </div>
                      <div className="t-micro t-num">
                        Δ {formatMoneyCompact(m.profitDelta, true)}
                      </div>
                    </div>
                  </button>
                ))
              )}

              {report.events.length > 0 && (
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 10,
                    borderTop: '0.5px solid var(--separator)',
                  }}
                >
                  <div className="t-headline" style={{ marginBottom: 6 }}>
                    Week Events
                  </div>
                  {report.events.map((ev) => (
                    <div key={ev.id} style={{ padding: '4px 0' }}>
                      <div className="t-callout">{ev.title}</div>
                      <div className="t-caption">{ev.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
