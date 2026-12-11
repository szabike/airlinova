import { useThemeStore } from '@/state/themeStore';
import { Button, Glass } from '@/ui';
import { Moon, Play, Sun } from 'lucide-react';
import './SitePages.css';

export type AppRoute = 'home' | 'aircraft' | 'create' | 'play' | 'devlog' | 'faq' | 'styleguide';

interface SiteHeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  hasSavedGame?: boolean;
}

export function SiteHeader({ currentRoute, onNavigate, hasSavedGame }: SiteHeaderProps) {
  const appearance = useThemeStore((s) => s.appearance);
  const setAppearance = useThemeStore((s) => s.setAppearance);

  const isDark =
    appearance === 'dark' ||
    (appearance === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <header className="site-header-wrap">
      <Glass elevation="chrome" radius="inspector" className="site-header">
        <button
          type="button"
          className="site-brand"
          onClick={() => onNavigate('home')}
          aria-label="Airlinova Home"
        >
          <img
            src="/icon-light.svg"
            alt=""
            width={28}
            height={28}
            className="site-brand__mark site-brand__mark--light"
            aria-hidden="true"
          />
          <img
            src="/icon.svg"
            alt=""
            width={28}
            height={28}
            className="site-brand__mark site-brand__mark--dark"
            aria-hidden="true"
          />
          <span>Airlinova</span>
        </button>

        <nav className="site-nav" aria-label="Primary navigation">
          <button
            type="button"
            className="site-nav__link"
            aria-current={currentRoute === 'home' ? 'page' : undefined}
            onClick={() => onNavigate('home')}
          >
            Home
          </button>
          <button
            type="button"
            className="site-nav__link"
            aria-current={currentRoute === 'aircraft' ? 'page' : undefined}
            onClick={() => onNavigate('aircraft')}
          >
            Aircraft
          </button>
          <button
            type="button"
            className="site-nav__link"
            aria-current={currentRoute === 'devlog' ? 'page' : undefined}
            onClick={() => onNavigate('devlog')}
          >
            Devlog
          </button>
          <button
            type="button"
            className="site-nav__link"
            aria-current={currentRoute === 'faq' ? 'page' : undefined}
            onClick={() => onNavigate('faq')}
          >
            FAQ
          </button>
        </nav>

        <div className="site-header__actions">
          <Button
            size="sm"
            roleVariant="plain"
            iconOnly
            shape="capsule"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setAppearance(isDark ? 'light' : 'dark')}
          >
            {isDark ? (
              <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>
          {hasSavedGame && currentRoute !== 'play' && (
            <Button
              size="sm"
              roleVariant="normal"
              shape="capsule"
              onClick={() => onNavigate('play')}
            >
              Continue
            </Button>
          )}
          <Button
            size="sm"
            roleVariant="primary"
            shape="capsule"
            leadingIcon={<Play size={13} strokeWidth={2.2} aria-hidden="true" />}
            onClick={() => onNavigate('create')}
          >
            Play
          </Button>
        </div>
      </Glass>
    </header>
  );
}

export function SiteFooter({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <span>
          Airlinova - Local-first global airline strategy. Open data by OurAirports, GeoNames &amp;
          World Bank.
        </span>
        <div className="site-footer__links">
          <button type="button" onClick={() => onNavigate('home')}>
            Home
          </button>
          <button type="button" onClick={() => onNavigate('devlog')}>
            Devlog
          </button>
          <button type="button" onClick={() => onNavigate('faq')}>
            FAQ
          </button>
          <button type="button" onClick={() => onNavigate('create')}>
            Play
          </button>
          <a href="https://github.com/szabike/airlinova" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
