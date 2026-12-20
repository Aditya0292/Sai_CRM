import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        workspace: {
          canvas: 'var(--workspace-canvas)',
          line: 'var(--workspace-line)',
          ink: 'var(--workspace-ink)',
          muted: 'var(--workspace-muted)',
          accent: 'var(--workspace-accent)',
          accentSoft: 'var(--workspace-accent-soft)',
          dark: 'var(--workspace-dark)',
          onDark: 'var(--workspace-on-dark)',
        },
        // Brand accent — calm business blue
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
        // Semantic status colours
        status: {
          paid: '#16a34a',
          'paid-bg': '#f0fdf4',
          overdue: '#dc2626',
          'overdue-bg': '#fef2f2',
          warning: '#d97706',
          'warning-bg': '#fffbeb',
          failed: '#991b1b',
          'failed-bg': '#fef2f2',
          pending: '#2563eb',
          'pending-bg': '#eff6ff',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          '"Noto Sans Devanagari"',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      spacing: {
        'sidebar-w': '260px',
        'topbar-h': '64px',
        'mobile-nav-h': '64px',
      },
      maxWidth: {
        content: '1400px',
      },
      borderRadius: {
        card: '12px',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(38 33 29 / 0.04), 0 1px 1px -1px rgb(38 33 29 / 0.03)',
        'card-hover':
          '0 4px 12px -2px rgb(38 33 29 / 0.06), 0 2px 4px -2px rgb(38 33 29 / 0.04)',
        sidebar: '1px 0 3px 0 rgb(38 33 29 / 0.04)',
      },
      screens: {
        xs: '360px',
        mobile: '480px',
      },
      // Touch-target minimum
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
    },
  },
  plugins: [],
} satisfies Config;
