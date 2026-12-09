import { syncThemeAttributes, useThemeStore } from '@/state/themeStore';
import { MotionConfig } from 'motion/react';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const appearance = useThemeStore((s) => s.appearance);
  const reduceMotion = useThemeStore((s) => s.reduceMotion);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const increaseContrast = useThemeStore((s) => s.increaseContrast);

  useEffect(() => {
    syncThemeAttributes({
      appearance,
      reduceMotion,
      reduceTransparency,
      increaseContrast,
    });
  }, [appearance, reduceMotion, reduceTransparency, increaseContrast]);

  const motionReducedMode =
    reduceMotion === 'on' ? 'always' : reduceMotion === 'off' ? 'never' : 'user';

  return <MotionConfig reducedMotion={motionReducedMode}>{children}</MotionConfig>;
}
