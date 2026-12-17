/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Figtree', 'ui-sans-serif', 'sans-serif'],
        mono: ['"DM Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        bg: '#0c1210',
        panel: '#08100c',
        card: '#131b18',
        card2: '#19231f',
        line: '#24312b',
        line2: '#33443c',
        muted: '#7d9086',
        lime: { DEFAULT: '#2fbf63', soft: '#1b3627', deep: '#143222' },
      },
    },
  },
  plugins: [],
}
