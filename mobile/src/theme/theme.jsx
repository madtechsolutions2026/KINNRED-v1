import { createContext, useContext, useMemo, useState, useCallback } from 'react';
import { palette } from './tokens';

/**
 * Semantic colour roles. Screens and components read these — never a raw
 * `palette.*` value — so a single edit here re-themes the whole app and light
 * vs dark stays consistent.
 */
const darkColors = {
  bg: palette.ink0,
  bgElevated: palette.ink1,
  surface: palette.ink2,
  surfaceHover: palette.ink3,
  border: palette.ink4,
  borderStrong: palette.ink5,

  text: palette.cloud0,
  textMuted: palette.slate2,
  textFaint: palette.slate0,
  textOnBrand: palette.onBrand,

  brand: palette.rose,
  brandSoft: palette.roseSoft,
  brandPressed: palette.roseDeep,
  accent: palette.amber,

  success: palette.success,
  danger: palette.danger,
  warning: palette.warning,

  fieldBg: palette.ink2,
  fieldBorder: palette.ink4,
  fieldBorderFocused: palette.roseSoft,
};

const lightColors = {
  bg: '#FFFFFF',
  bgElevated: '#FFFFFF',
  surface: '#FAF8F6',
  surfaceHover: palette.cloud2,
  border: '#E8DED5',
  borderStrong: palette.cloud4,

  text: '#302924',
  textMuted: '#81746A',
  textFaint: '#9A8A7F',
  textOnBrand: palette.onBrand,

  brand: palette.rose,
  brandSoft: '#FFF0E9',
  brandPressed: palette.roseDeep,
  accent: palette.amber,

  success: '#1FA968',
  danger: '#E0353A',
  warning: '#C97C13',

  fieldBg: palette.cloud1,
  fieldBorder: palette.cloud3,
  fieldBorderFocused: palette.rose,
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
