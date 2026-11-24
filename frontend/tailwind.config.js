/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      letterSpacing: { tight: '-0.01em', tighter: '-0.01em' },
      colors: {
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--surface-2) / <alpha-value>)',
        subtle: 'rgb(var(--subtle) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        fg: 'rgb(var(--fg) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover) / <alpha-value>)',
        },
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        info: 'rgb(var(--info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Be Vietnam Pro"', '"Inter Variable"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      fontSize: {
        h1: ['clamp(1.625rem, 2.75vw, 2.125rem)', { lineHeight: '1.28', fontWeight: '700' }],
        h2: ['1.25rem', { lineHeight: '1.4', fontWeight: '600' }],
        h3: ['1.0625rem', { lineHeight: '1.45', fontWeight: '600' }],
        body: ['0.9375rem', '1.6'],
        sm: ['0.875rem', '1.55'],
        caption: ['12px', { lineHeight: '18px', fontWeight: '500' }],
        xs: ['12px', '18px'],
        kpi: ['36px', { lineHeight: '1.35', fontWeight: '700' }],
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        card: '0 1px 3px 0 rgba(0, 0, 0, 0.03), 0 4px 16px -2px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 2px 8px 0 rgba(0, 0, 0, 0.05), 0 8px 18px -4px rgba(0, 0, 0, 0.07)',
        glow: '0 0 24px -4px rgb(var(--primary) / 0.28)',
        modal: '0 20px 48px -12px rgba(0, 0, 0, 0.25)',
      },
      borderRadius: {
        card: '12px',
        control: '8px',
        button: '8px',
        panel: '12px',
      },
    },
  },
  plugins: [],
}
