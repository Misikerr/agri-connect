import { Platform } from 'react-native';

export const colors = {
  primary: '#146B43',
  primaryDark: '#0D4A2E',
  primaryLight: '#1E8E5A',
  secondary: '#28A76C',
  surface: '#EBF6F0',
  surfaceStrong: '#D8EFE2',
  surfaceCard: '#FFFFFF',
  surfaceMuted: '#F2F6F4',
  accent: '#E59500',
  accentSoft: '#FFF5DF',
  background: '#F6F9F7',
  text: '#111C16',
  textSecondary: '#3C4D43',
  muted: '#607167',
  border: '#DCE7E0',
  borderStrong: '#C2D4C9',
  danger: '#C0291D',
  dangerSoft: '#FDECEB',
  success: '#146B43',
  successSoft: '#E6F5EC',
  info: '#1D5B9E',
  infoSoft: '#EAF2FC',
  white: '#FFFFFF'
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 40
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999
} as const;

export const typography = {
  micro: 11,
  caption: 13,
  label: 14,
  body: 15,
  title: 18,
  heading: 22,
  display: 30
} as const;

export const shadows = {
  card: Platform.select({
    web: {
      boxShadow: '0 2px 12px rgba(17, 28, 22, 0.05), 0 1px 3px rgba(17, 28, 22, 0.04)'
    },
    default: {
      shadowColor: '#0D291B',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2
    }
  }),
  elevated: Platform.select({
    web: {
      boxShadow: '0 8px 24px rgba(17, 28, 22, 0.08), 0 2px 6px rgba(17, 28, 22, 0.04)'
    },
    default: {
      shadowColor: '#0D291B',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.1,
      shadowRadius: 18,
      elevation: 4
    }
  })
} as const;

export const layout = {
  maxWidth: 880
} as const;
