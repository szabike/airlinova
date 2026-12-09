import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

export type AppearanceMode = 'system' | 'light' | 'dark';
export type TriPreference = 'system' | 'on' | 'off';

export interface ThemeState {
  appearance: AppearanceMode;
  reduceMotion: TriPreference;
  reduceTransparency: TriPreference;
  increaseContrast: TriPreference;
  setAppearance: (mode: AppearanceMode) => void;
  setReduceMotion: (pref: TriPreference) => void;
  setReduceTransparency: (pref: TriPreference) => void;
  setIncreaseContrast: (pref: TriPreference) => void;
  resetPreferences: () => void;
}

export const useThemeStore = create<ThemeState>()(
  immer((set) => ({
    appearance: 'system',
    reduceMotion: 'system',
    reduceTransparency: 'system',
    increaseContrast: 'system',
    setAppearance: (mode) =>
      set((draft) => {
        draft.appearance = mode;
      }),
    setReduceMotion: (pref) =>
      set((draft) => {
        draft.reduceMotion = pref;
      }),
    setReduceTransparency: (pref) =>
      set((draft) => {
        draft.reduceTransparency = pref;
      }),
    setIncreaseContrast: (pref) =>
      set((draft) => {
        draft.increaseContrast = pref;
      }),
    resetPreferences: () =>
      set((draft) => {
        draft.appearance = 'system';
        draft.reduceMotion = 'system';
        draft.reduceTransparency = 'system';
        draft.increaseContrast = 'system';
      }),
  })),
);

export function syncThemeAttributes(
  state: Pick<
    ThemeState,
    'appearance' | 'reduceMotion' | 'reduceTransparency' | 'increaseContrast'
  >,
): void {
  const root = document.documentElement;

  if (state.appearance === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', state.appearance);
  }

  if (state.reduceMotion === 'system') {
    root.removeAttribute('data-reduced-motion');
  } else {
    root.setAttribute('data-reduced-motion', state.reduceMotion === 'on' ? 'true' : 'false');
  }

  if (state.reduceTransparency === 'system') {
    root.removeAttribute('data-reduce-glass');
  } else {
    root.setAttribute('data-reduce-glass', state.reduceTransparency === 'on' ? 'true' : 'false');
  }

  if (state.increaseContrast === 'system') {
    root.removeAttribute('data-contrast');
  } else {
    root.setAttribute('data-contrast', state.increaseContrast === 'on' ? 'more' : 'standard');
  }
}

export function resolveReducedMotion(pref: TriPreference): boolean {
  if (pref === 'on') return true;
  if (pref === 'off') return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
