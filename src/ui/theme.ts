import { useColorScheme } from 'react-native';

export interface Palette {
  background: string;
  surface: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  warning: string;
  success: string;
}

const LIGHT: Palette = {
  background: '#f4f5f7',
  surface: '#ffffff',
  border: '#dde1e6',
  text: '#1b1f24',
  textMuted: '#5f6b7a',
  primary: '#1f7a5a',
  onPrimary: '#ffffff',
  danger: '#c0392b',
  warning: '#b7791f',
  success: '#1f7a5a',
};

const DARK: Palette = {
  background: '#121417',
  surface: '#1d2125',
  border: '#2f353b',
  text: '#eef1f4',
  textMuted: '#9aa5b1',
  primary: '#4cc497',
  onPrimary: '#0d1f17',
  danger: '#ef6f60',
  warning: '#e5b45a',
  success: '#4cc497',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const fontSize = { small: 13, body: 15, title: 18, large: 26 } as const;
export const radius = 10;

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}
