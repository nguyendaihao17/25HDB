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
        obsidian: {
          950: '#06080C',
          900: '#0B0E14', // Nền chính Dark Obsidian
          850: '#0E121A',
          800: '#111622', // Thẻ kính mờ Bento card
          750: '#161C2B',
          700: '#1C2436',
          600: '#28334D',
          500: '#3D4D73',
        },
        mercury: {
          50: '#FFFFFF',
          100: '#F7F8FA', // Nền chính Mercury Light Mode
          200: '#EEF0F4',
          300: '#E2E5EB',
          400: '#CBD1DC',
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
          400: '#34D399',
          500: '#10B981', // Thành công, Đạt, CONDITIONAL
          600: '#059669',
          900: '#064E3B',
        },
        rose: {
          400: '#FB7185',
          500: '#F43F5E', // Âm tiền, Rào cản REJECTED
          600: '#E11D48',
          900: '#4C0519',
        },
        amber: {
          400: '#FBBF24',
          500: '#F59E0B', // Cảnh báo, Cần xác nhận
          600: '#D97706',
          900: '#451A03',
        },
        indigo: {
          400: '#818CF8',
          500: '#6366F1', // Điểm nhấn AI, RAG, Gemini
          600: '#4F46E5',
          900: '#1E1B4B',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'glass-glow': '0 0 25px -5px rgba(16, 185, 129, 0.15)',
        'rose-glow': '0 0 25px -5px rgba(244, 63, 94, 0.2)',
        'amber-glow': '0 0 25px -5px rgba(245, 158, 11, 0.2)',
        'indigo-glow': '0 0 25px -5px rgba(99, 102, 241, 0.2)',
      },
    },
  },
  plugins: [],
}
