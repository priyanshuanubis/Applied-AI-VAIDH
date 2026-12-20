/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F8FB',
        surface: '#FFFFFF',
        hairline: '#E6EAF0',
        ink: '#0F172A',
        secondary: '#475569',
        muted: '#64748B',
        accent: '#2563EB',
        'accent-deep': '#1E40AF',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        pane: '0 1px 2px 0 rgba(15, 23, 42, 0.03), 0 1px 3px 0 rgba(15, 23, 42, 0.02)',
        elevated: '0 10px 30px -12px rgba(15, 23, 42, 0.14)',
      },
    },
  },
  plugins: [],
}
