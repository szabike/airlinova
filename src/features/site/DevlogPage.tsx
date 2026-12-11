import { Button } from '@/ui';
import { ExternalLink, GitCommitHorizontal, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface DevlogPageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

type DevlogTag = 'all' | 'simulation' | 'fleet' | 'ui';

const GITHUB_REPO = 'https://github.com/szabike/airlinova';
const GITHUB_COMMITS_API = 'https://api.github.com/repos/szabike/airlinova/commits?per_page=30';

interface DevlogEntry {
  id: string;
  date: string;
  commitSha: string;
  commitUrl: string;
  author?: string;
  tag: Exclude<DevlogTag, 'all'>;
  title: string;
  summary: string;
  bullets: string[];
}

interface GitHubCommitItem {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: {
      name?: string;
      date?: string;
    };
  };
  author?: {
    login?: string;
  } | null;
}

const FALLBACK_ENTRIES: readonly DevlogEntry[] = [
  {
    id: '72d88e9',
    date: 'Dec 11, 2026',
    commitSha: '72d88e9',
    commitUrl: `${GITHUB_REPO}/commit/72d88e9`,
    tag: 'fleet',
    title: 'Expand aircraft catalog with passenger and freighter planes, ITU tail prefixes, and market filters',
    summary:
      'Expanded Airlinova with dedicated freighters, regional/narrowbody/widebody jets, global ITU registration prefixes, Second-Hand categories, and a collapsible brand menu.',
    bullets: [],
  },
  {
    id: '8a3d9e0',
    date: 'Dec 11, 2026',
    commitSha: '8a3d9e0',
    commitUrl: `${GITHUB_REPO}/commit/8a3d9e0`,
    tag: 'simulation',
    title: 'Start new games with zero aircraft so players build from scratch',
    summary:
      'Every new airline now starts with 0 aircraft, directing players straight to the Aircraft Market to lease or buy their first jet.',
    bullets: [],
  },
  {
    id: '484bcaf',
    date: 'Dec 11, 2026',
    commitSha: '484bcaf',
    commitUrl: `${GITHUB_REPO}/commit/484bcaf`,
    tag: 'ui',
    title: 'Fit custom color picker onto one line and give Sandbox Mode its own setting row',
    summary:
      'Refined the Airline Creator brand color row and separated Sandbox Mode into its own clear setting.',
    bullets: [],
  },
  {
    id: 'e44ce68',
    date: 'Dec 11, 2026',
    commitSha: 'e44ce68',
    commitUrl: `${GITHUB_REPO}/commit/e44ce68`,
    tag: 'ui',
    title: 'Redesign custom color picker to match Airlinova glass UI and remove em-dashes',
    summary:
      'Built a Liquid Glass color picker popover and standardized copy formatting across the entire codebase.',
    bullets: [],
  },
  {
    id: 'a907baa',
    date: 'Dec 10, 2026',
    commitSha: 'a907baa',
    commitUrl: `${GITHUB_REPO}/commit/a907baa`,
    tag: 'fleet',
    title: 'Dynamic payload range, 1-stop routes, multi-aircraft trunks, and dedicated freighters',
    summary:
      'Major aviation depth update adding payload-to-range physics, fifth-freedom stopover legs, multi-aircraft route assignment, and airfreight operations.',
    bullets: [],
  },
];

const TAG_FILTERS: { id: DevlogTag; label: string }[] = [
  { id: 'all', label: 'All Updates' },
  { id: 'fleet', label: 'Fleet & Routing' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'ui', label: 'UI & Design' },
];

function classifyCommit(message: string): Exclude<DevlogTag, 'all'> {
  const lower = message.toLowerCase();
  if (
    /\b(aircraft|plane|fleet|freighter|cargo|cabin|route|stopover|market|tail|prefix|livery)\b/.test(
      lower,
    )
  ) {
    return 'fleet';
  }
  if (
    /\b(sim|engine|week|finance|loan|fuel|bankrupt|rival|ai|zero aircraft|scratch|seed|economics)\b/.test(
      lower,
    )
  ) {
    return 'simulation';
  }
  return 'ui';
}

function formatCommitDate(iso?: string): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function parseGitHubCommits(items: GitHubCommitItem[]): DevlogEntry[] {
  return items.map((item) => {
    const lines = item.commit.message
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const title = lines[0] ?? 'Update';
    const bodyLines = lines.slice(1).map((l) => l.replace(/^[-*•]\s*/, ''));
    const shortSha = item.sha.slice(0, 7);
    return {
      id: item.sha,
      date: formatCommitDate(item.commit.author?.date),
      commitSha: shortSha,
      commitUrl: item.html_url || `${GITHUB_REPO}/commit/${shortSha}`,
      author: item.author?.login ?? item.commit.author?.name,
      tag: classifyCommit(item.commit.message),
      title,
      summary: bodyLines.length === 1 ? (bodyLines[0] ?? '') : '',
      bullets: bodyLines.length > 1 ? bodyLines : [],
    };
  });
}

export function DevlogPage({ onNavigate, hasSavedGame }: DevlogPageProps) {
  const [tag, setTag] = useState<DevlogTag>('all');
  const [entries, setEntries] = useState<readonly DevlogEntry[]>(FALLBACK_ENTRIES);
  const [syncState, setSyncState] = useState<'loading' | 'live' | 'fallback'>('loading');

  const loadCommits = useCallback(async () => {
    setSyncState('loading');
    try {
      const res = await fetch(GITHUB_COMMITS_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = (await res.json()) as GitHubCommitItem[];
      if (!Array.isArray(data) || data.length === 0) throw new Error('Empty commit list');
      setEntries(parseGitHubCommits(data));
      setSyncState('live');
    } catch {
      setEntries(FALLBACK_ENTRIES);
      setSyncState('fallback');
    }
  }, []);

  useEffect(() => {
    void loadCommits();
  }, [loadCommits]);

  const visible = tag === 'all' ? entries : entries.filter((entry) => entry.tag === tag);

  return (
    <div className="site-page">
      <SiteHeader currentRoute="devlog" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        <div
          className="page-head"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>
            <h1 className="page-head__title">Development Log</h1>
            <p className="page-head__sub">
              Automatically synced with the Airlinova GitHub repository so every pushed commit
              appears here live.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Button
              size="sm"
              roleVariant="normal"
              disabled={syncState === 'loading'}
              leadingIcon={<RefreshCw size={13} aria-hidden="true" />}
              onClick={() => void loadCommits()}
            >
              {syncState === 'loading' ? 'Syncing…' : 'Refresh'}
            </Button>
            <a
              href={`${GITHUB_REPO}/commits/main`}
              target="_blank"
              rel="noreferrer"
              className="btn btn--normal btn--sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                textDecoration: 'none',
                padding: '0 12px',
                height: 32,
                borderRadius: 999,
                border: '1px solid var(--border-subtle)',
                background: 'var(--surface-2)',
                color: 'var(--label)',
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <GitCommitHorizontal size={14} aria-hidden="true" />
              All GitHub Commits
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div
          className="devlog-filters"
          role="group"
          aria-label="Filter development log"
          style={{ alignItems: 'center' }}
        >
          {TAG_FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              roleVariant="normal"
              aria-pressed={tag === f.id}
              onClick={() => setTag(f.id)}
            >
              {f.label}
            </Button>
          ))}
          <span className="t-micro" style={{ color: 'var(--label-3)', marginLeft: 'auto' }}>
            {syncState === 'live'
              ? `Live from GitHub · ${entries.length} commits`
              : syncState === 'loading'
                ? 'Loading latest GitHub commits…'
                : 'Offline snapshot (connect to sync live GitHub commits)'}
          </span>
        </div>

        <div className="devlog-list">
          {visible.map((entry) => (
            <article key={entry.id} className="content-card devlog-card">
              <div className="devlog-card__meta">
                <span className="devlog-card__badge">{entry.tag}</span>
                <span>{entry.date}</span>
                {entry.author && <span>· {entry.author}</span>}
                <a
                  href={entry.commitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="t-num"
                  style={{
                    marginLeft: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    color: 'var(--tint-text)',
                    textDecoration: 'none',
                    fontWeight: 600,
                  }}
                >
                  <GitCommitHorizontal size={13} aria-hidden="true" />
                  {entry.commitSha}
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              </div>
              <h2 className="t-title-2" style={{ margin: 0 }}>
                {entry.title}
              </h2>
              {entry.summary && (
                <p className="t-body" style={{ margin: 0, color: 'var(--label-2)' }}>
                  {entry.summary}
                </p>
              )}
              {entry.bullets.length > 0 && (
                <ul>
                  {entry.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}
