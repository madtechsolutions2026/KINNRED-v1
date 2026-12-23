import { createContext, useContext, useMemo, useState, useCallback } from 'react';
import { palette } from './tokens';

/**
 * Semantic colour roles. Screens and components read these — never a raw
 * `palette.*` value — so a single edit here re-themes the whole app and light
 * vs dark stays consistent.
 */
const darkColors = {
  // The first version's dark block: deep roasted brown, never cold grey.
  bg: '#1A0B06',
  bgElevated: '#22100A',
  surface: '#30130A',
  surfaceHover: '#442013',
  border: '#513225',
  borderStrong: '#6B4433',

  text: '#FCEFE5',
  textMuted: '#C8AA96',
  textFaint: '#9C7B6A',
  textOnBrand: palette.onBrand,

  brand: '#FF6600',
  brandSoft: '#442013',
  brandPressed: palette.rose,
  accent: '#FD9F07',
  heart: '#FF5F41',

  success: palette.success,
  danger: '#FF5F41',
  warning: palette.warning,

  fieldBg: '#30130A',
  fieldBorder: '#513225',
  fieldBorderFocused: '#FF5F41',
};

const lightColors = {
  // Warm terracotta and sand (D-088): cream page, near-white cards, brown
  // text, orange-red brand, amber accent, one red for likes.
  bg: palette.cream,
  bgElevated: palette.card,
  surface: palette.card,
  surfaceHover: palette.sand,
  border: palette.blush,
  borderStrong: '#EBC3AE',

  text: palette.brown,
  textMuted: palette.brownMuted,
  textFaint: palette.brownFaint,
  textOnBrand: palette.onBrand,

  brand: palette.rose,
  brandSoft: palette.apricot,
  brandPressed: palette.roseDeep,
  accent: palette.amber,
  heart: palette.heart,

  success: '#1A9E57',
  danger: '#E60023',
  warning: '#9A5B00',

  fieldBg: palette.card,
  fieldBorder: palette.blush,
  fieldBorderFocused: palette.heart,
};

const ThemeContext = createContext({
  scheme: 'light',
  colors: lightColors,
  toggleScheme: () => {},
});

export function ThemeProvider({ children }) {
  const [scheme, setScheme] = useState('light');
  const toggleScheme = useCallback(() => setScheme((s) => (s === 'light' ? 'dark' : 'light')), []);
  const value = useMemo(
    () => ({
      scheme,
      colors: scheme === 'light' ? lightColors : darkColors,
      toggleScheme,
    }),
    [scheme, toggleScheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
