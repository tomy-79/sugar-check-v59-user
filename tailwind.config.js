/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./app.js", "./data.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        forest: {
          950: '#2C2622',
          900: '#3E3630',
          800: '#524840',
          700: '#695D53',
          600: '#7A6E61',
          100: '#C7D3DB',
          50: '#F3EFE6',
        },
        cream: '#FCF7DF',
        surface: '#FAF8F2',
      }
    }
  },
  plugins: [],
};
