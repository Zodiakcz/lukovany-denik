/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        green: { DEFAULT: '#1a8a3f', dark: '#146b30', light: '#e8f5ec' },
        red: { DEFAULT: '#c0392b', dark: '#962d23' },
        charcoal: '#2c2c2c',
        warm: '#4a4a4a',
        paper: '#faf9f7',
        cream: '#f5f0e8',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Source Sans 3"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 24px rgba(0,0,0,0.08)',
      },
    },
  },
  plugins: [],
}
