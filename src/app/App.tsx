import { MapShellPage } from '@/features/mapShell/MapShellPage';
import { ThemeProvider } from '@/ui';
import { Suspense, lazy, useEffect, useState } from 'react';

const StyleGuidePage = lazy(() =>
  import('@/features/styleguide/StyleGuidePage').then((m) => ({ default: m.StyleGuidePage })),
);

function isStyleGuidePath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/styleguide';
}

export function App() {
  const [route, setRoute] = useState<'map' | 'styleguide'>(() =>
    isStyleGuidePath(window.location.pathname) ? 'styleguide' : 'map',
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(isStyleGuidePath(window.location.pathname) ? 'styleguide' : 'map');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: 'map' | 'styleguide') => {
    const path = next === 'styleguide' ? '/styleguide' : '/';
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setRoute(next);
  };

  return (
    <ThemeProvider>
      {route === 'styleguide' ? (
        <Suspense fallback={null}>
          <StyleGuidePage onBackToMap={() => navigate('map')} />
        </Suspense>
      ) : (
        <MapShellPage onNavigateStyleGuide={() => navigate('styleguide')} />
      )}
    </ThemeProvider>
  );
}
