/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          light: '#F4F7F6',
          dark: '#080C12',
        },
        card: {
          light: '#FFFFFF',
          dark: '#0F1622',
        },
        obsidian: {
          950: '#06080C',
          900: '#080C12', // Nền chính Dark Linear
          850: '#0C111A',
          800: '#0F1622', // Thẻ Bento card Dark
          750: '#141E2E',
          700: '#1C293D',
          600: '#283B57',
          500: '#3D557A',
        },
        mercury: {
          50: '#FFFFFF',
          100: '#F4F7F6', // Nền chính Mercury Light Mode
          200: '#EEF2F0',
          300: '#E2E8F0',
          400: '#CBD5E1',
          500: '#94A3B8',
          600: '#64748B',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        vietbiz: {
          teal: '#196B85',
          darkTeal: '#0F4D61',
          gold: '#C59A3F',
          goldLight: '#E5C06B',
          goldDark: '#9A7528',
        },
        emerald: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          400: '#34D399',
          500: '#10B981', // Thành công, Đạt, CONDITIONAL
          600: '#059669',
          700: '#047857', // Primary Brand Color
          800: '#065F46', // Primary Brand Hover
          900: '#064E3B',
          950: '#022C22',
        },
        rose: {
          400: '#FB7185',
          500: '#F43F5E', // Âm tiền, Rào cản REJECTED
          600: '#E11D48',
          700: '#BE123C',
          900: '#4C0519',
        },
        amber: {
          400: '#FBBF24',
          500: '#F59E0B', // Cảnh báo, Cần xác nhận
          600: '#D97706',
          700: '#B45309',
          900: '#451A03',
        },
        indigo: {
          400: '#818CF8',
          500: '#6366F1', // Điểm nhấn AI, RAG, Gemini
          600: '#4F46E5',
          700: '#4338CA',
          900: '#1E1B4B',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'fintech': '0 1px 3px rgba(15,23,42,0.04), 0 6px 16px rgba(15,23,42,0.03)',
        'fintech-hover': '0 4px 6px -1px rgba(15,23,42,0.06), 0 10px 20px -2px rgba(15,23,42,0.04)',
        'glass-glow': '0 0 25px -5px rgba(16, 185, 129, 0.15)',
        'rose-glow': '0 0 25px -5px rgba(244, 63, 94, 0.2)',
        'amber-glow': '0 0 25px -5px rgba(245, 158, 11, 0.2)',
        'indigo-glow': '0 0 25px -5px rgba(99, 102, 241, 0.2)',
      },
    },
  },
  plugins: [],
}
