import { Button } from '@/ui';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface FaqPageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

type FaqCategory = 'all' | 'gameplay' | 'economics' | 'customization' | 'saves';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'how-turns-work',
    category: 'gameplay',
    question: 'Is Airlinova real-time or turn-based?',
    answer:
      'Airlinova is turn-based by week so you can plan calmly at your own pace. Click "Next Week" (or press N) to dispatch flights, collect ticket and cargo revenue, update crew training, and let AI rivals react — or toggle Auto-Advance in the TopBar.',
  },
  {
    id: 'route-maturity',
    category: 'gameplay',
    question: 'Why does a brand-new route start below its projected mature profit?',
    answer:
      'New routes ramp up over 16 weeks via a smoothstep maturity curve (from 45% baseline demand on launch week to 100% by Week 16). Your Strategic Advisor automatically ignores routes younger than 16 weeks so you have time to let markets mature.',
  },
  {
    id: 'stopover-multi-ac',
    category: 'gameplay',
    question: 'How do 1-stop routes and multi-aircraft trunk routes work?',
    answer:
      'Inside the Route Planner, choose an optional Stopover / 1-Stop Leg (A → VIA → B) to break long trips into two range-checked segments with a +14% fifth-freedom demand boost. On busy trunk routes, open the Route Inspector and assign additional aircraft to split block hours across multiple airframes.',
  },
  {
    id: 'freighters',
    category: 'gameplay',
    question: 'Can I fly dedicated cargo freighters?',
    answer:
      'Yes! Filter the Aircraft Market by "Freighter" to lease or buy the 737-800BCF, 767-300F, 777F, or A350F. Freighters require zero cabin crew, carry 24t–111t of main-deck cargo, and let you choose General Freight (1.0×), Express (1.28×), or Cold Chain / Pharma (1.42×) yield tiers in the Route Planner.',
  },
  {
    id: 'dynamic-range',
    category: 'economics',
    question: 'How does dynamic payload range work when I customize a cabin?',
    answer:
      'Lighter, premium-heavy cabins carry fewer total passengers and less baggage weight, unlocking up to +12% extra range (shown live inside Fleet Inspector → Configure cabin). Max-density all-economy layouts slightly trim range (up to −4%) in exchange for lower CASK.',
  },
  {
    id: 'rask-cask-bep',
    category: 'economics',
    question: 'What are RASK, CASK, and Break-Even Load Factor (BEP)?',
    answer:
      'RASK is Revenue per Available Seat-Kilometer, CASK is Cost per Available Seat-Kilometer, and their Spread tells you whether your network earns a margin on every seat flown. BEP is the exact load factor where route revenue covers all variable and allocated fixed costs. All three live in Finance & Treasury → Unit Econ.',
  },
  {
    id: 'bankruptcy',
    category: 'economics',
    question: 'When does bankruptcy trigger?',
    answer:
      'Bankruptcy triggers after 6 consecutive weeks of negative cash or 3 missed loan payments. Use Finance & Treasury → Forecast to spot cash shortfalls up to 12 weeks in advance and arrange loans, fuel hedges, or route cuts early.',
  },
  {
    id: 'cabin-livery',
    category: 'customization',
    question: 'Where do I customize aircraft cabins and my airline livery?',
    answer:
      'For per-aircraft seating (Economy / Premium / Business / First + 1-click presets), open the Operations lens (Fleet Inspector), click any aircraft, and press "Configure cabin". For fleet-wide paintwork, click Marketing in the bottom Action Dock and switch to the "Livery Studio" tab (or design it right in the Airline Creator before launching).',
  },
  {
    id: 'local-saves',
    category: 'saves',
    question: 'Where is my game saved? Do I need an account?',
    answer:
      'No account or server is required. Everything — autosaves, 3 manual save slots, custom liveries, cabin configs, freighters, and 1-stop routes — is stored locally in your browser via IndexedDB. You can also export and import portable .json save files anytime from Save / Load.',
  },
  {
    id: 'offline-pwa',
    category: 'saves',
    question: 'Can I play Airlinova offline?',
    answer:
      'Yes! Airlinova includes a Progressive Web App manifest and service worker. Install it from your browser address bar to launch it like a native desktop or mobile app and play offline.',
  },
];

const CATEGORIES: { id: FaqCategory; label: string }[] = [
  { id: 'all', label: 'All Topics' },
  { id: 'gameplay', label: 'Gameplay & Routing' },
  { id: 'economics', label: 'Economics & Finance' },
  { id: 'customization', label: 'Customization' },
  { id: 'saves', label: 'Saves & Offline' },
];

export function FaqPage({ onNavigate, hasSavedGame }: FaqPageProps) {
  const [category, setCategory] = useState<FaqCategory>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (
        q &&
        !item.question.toLowerCase().includes(q) &&
        !item.answer.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  return (
    <div className="site-page">
      <SiteHeader currentRoute="faq" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        <div className="page-head">
          <h1 className="page-head__title">Frequently Asked Questions</h1>
          <p className="page-head__sub">
            Quick answers on simulation mechanics, airline economics, customization, and local-first
            saves.
          </p>
        </div>

        <div style={{ position: 'relative', maxWidth: 420, marginBottom: 14 }}>
          <Search
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--label-2)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="search"
            className="creator-input"
            style={{ paddingLeft: 36 }}
            aria-label="Search FAQ"
            placeholder="Search questions (e.g. freighter, livery, range, save)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="filter-pill-row" role="group" aria-label="Filter FAQ by category">
          {CATEGORIES.map((c) => (
            <Button
              key={c.id}
              size="sm"
              roleVariant="normal"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </Button>
          ))}
        </div>

        <div className="faq-list">
          {filtered.length === 0 ? (
            <div className="devlog-entry">
              <p className="t-body" style={{ margin: 0, color: 'var(--label-2)' }}>
                No questions match "{query}".
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className="faq-item">
                  <button
                    type="button"
                    className="faq-item__trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                  >
                    <span>{item.question}</span>
                    {isOpen ? (
                      <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && <div className="faq-item__answer">{item.answer}</div>}
                </div>
              );
            })
          )}
        </div>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}
