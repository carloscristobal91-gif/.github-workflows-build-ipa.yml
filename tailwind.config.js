/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        oled: '#000000',
        ink: { 900: '#07070b', 800: '#0e0e15', 700: '#16161f', 600: '#1f1f2b', 500: '#2b2b3a' },
        brand: { DEFAULT: '#8b5cf6', soft: '#a78bfa', hot: '#ec4899', cyan: '#22d3ee' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
