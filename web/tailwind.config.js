/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B1F1A',
        forest: '#0E3B33',
        brand: { DEFAULT: '#0E7C66', dark: '#0A5F4E', light: '#1B9C85' },
        mint: '#DDF2E9',
        sand: '#F7F4EE',
        card: '#FFFFFF',
        line: '#E7E1D5',
        clay: '#E1663B',
        claysoft: '#FBE9E1',
        muted: '#6D7C76',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'],
        display: ['Fraunces', 'Georgia', 'serif', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(11,31,26,0.04), 0 8px 24px -12px rgba(11,31,26,0.14)',
        lift: '0 20px 50px -24px rgba(11,31,26,0.35)',
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
}
