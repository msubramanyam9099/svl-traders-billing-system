/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', '"Courier New"', 'monospace'],
      },
      colors: {
        black: '#000000',
        white: '#ffffff',
        gray: {
          50:  '#f9f9f9',
          100: '#f0f0f0',
          200: '#e0e0e0',
          400: '#999999',
          600: '#555555',
          800: '#222222',
        },
      },
    },
  },
  plugins: [],
}
