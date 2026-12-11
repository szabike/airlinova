import { MapShellPage } from '@/features/mapShell/MapShellPage';
import { AircraftGuidePage } from '@/features/site/AircraftGuidePage';
import { AirlineCreatorPage } from '@/features/site/AirlineCreatorPage';
import { DevlogPage } from '@/features/site/DevlogPage';
import { FaqPage } from '@/features/site/FaqPage';
import { HomePage } from '@/features/site/HomePage';
import type { AppRoute } from '@/features/site/SiteHeader';
import { listSaveSlots } from '@/state/saveDb';
import { ThemeProvider } from '@/ui';
import { Suspense, lazy, useEffect, useState } from 'react';

const StyleGuidePage = lazy(() =>
  import('@/features/styleguide/StyleGuidePage').then((m) => ({ default: m.StyleGuidePage })),
);

function routeFromPathname(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/play') return 'play';
  if (clean === '/aircraft') return 'aircraft';
  if (clean === '/create') return 'create';
  if (clean === '/devlog') return 'devlog';
  if (clean === '/faq') return 'faq';
  if (clean === '/styleguide') return 'styleguide';
  return 'home';
}

function pathFromRoute(route: AppRoute): string {
  switch (route) {
    case 'home':
      return '/';
    case 'aircraft':
      return '/aircraft';
    case 'create':
      return '/create';
    case 'play':
      return '/play';
    case 'devlog':
      return '/devlog';
    case 'faq':
      return '/faq';
    case 'styleguide':
      return '/styleguide';
  }
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => routeFromPathname(window.location.pathname));
  const [hasSavedGame, setHasSavedGame] = useState(false);
  const [savedAirlineLabel, setSavedAirlineLabel] = useState<string | undefined>(undefined);

  useEffect(() => {
    const onPopState = () => {
      setRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Refresh local IndexedDB save status whenever visiting site pages
  useEffect(() => {
    if (route === 'play') return;
    let active = true;
    listSaveSlots()
      .then((slots) => {
        if (!active) return;
        const auto = slots.find((s) => s.slotId === 'autosave') ?? slots[0];
        setHasSavedGame(Boolean(auto));
        setSavedAirlineLabel(auto ? `${auto.airlineName} (Wk ${auto.week})` : undefined);
      })
      .catch(() => {
        if (active) setHasSavedGame(false);
      });
    return () => {
      active = false;
    };
  }, [route]);

  const navigate = (next: AppRoute) => {
    const path = pathFromRoute(next);
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <ThemeProvider>
      {route === 'home' && (
        <HomePage
          onNavigate={navigate}
          hasSavedGame={hasSavedGame}
          savedAirlineLabel={savedAirlineLabel}
        />
      )}
      {route === 'aircraft' && (
        <AircraftGuidePage onNavigate={navigate} hasSavedGame={hasSavedGame} />
      )}
      {route === 'devlog' && <DevlogPage onNavigate={navigate} hasSavedGame={hasSavedGame} />}
      {route === 'faq' && <FaqPage onNavigate={navigate} hasSavedGame={hasSavedGame} />}
      {route === 'create' && (
        <AirlineCreatorPage onNavigate={navigate} hasSavedGame={hasSavedGame} />
      )}
      {route === 'play' && (
        <MapShellPage
          onNavigateStyleGuide={() => navigate('styleguide')}
          onNavigateNewGame={() => navigate('create')}
          onNavigateHome={() => navigate('home')}
        />
      )}
      {route === 'styleguide' && (
        <Suspense fallback={null}>
          <StyleGuidePage onBackToMap={() => navigate('play')} />
        </Suspense>
      )}
    </ThemeProvider>
  );
}
