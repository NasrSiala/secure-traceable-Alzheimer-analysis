import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1E40AF',
          hover: '#1E3A8A',
          on: '#FFFFFF',
        },
        accent: {
          DEFAULT: '#6D28D9',
          bg: '#EDE9FE',
        },
        background: '#F8FAFC',
        surface: '#FFFFFF',
        text: {
          DEFAULT: '#0F172A',
          muted: '#475569',
          disabled: '#94A3B8',
        },
        border: {
          DEFAULT: '#E2E8F0',
          strong: '#64748B',
        },
        focus: '#2563EB',
        success: {
          DEFAULT: '#15803D',
          bg: '#DCFCE7',
        },
        warning: {
          DEFAULT: '#B45309',
          bg: '#FEF3C7',
        },
        danger: {
          DEFAULT: '#B91C1C',
          bg: '#FEE2E2',
        },
        info: {
          DEFAULT: '#0369A1',
          bg: '#E0F2FE',
        },
        ecg: {
          trace: '#111827',
          'grid-minor': '#FDECEE',
          'grid-major': '#F4B6C2',
          saliency: '#FDE68A',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        md: '8px',
        lg: '12px',
      },
      boxShadow: {
        1: '0 1px 2px rgba(15,23,42,.06), 0 1px 3px rgba(15,23,42,.10)',
        2: '0 10px 25px rgba(15,23,42,.15)',
      },
      transitionDuration: {
        fast: '120ms',
        base: '200ms',
      },
    },
  },
  plugins: [],
} satisfies Config;
