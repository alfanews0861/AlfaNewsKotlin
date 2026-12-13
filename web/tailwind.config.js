import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{js,ts,jsx,tsx}'),
    path.join(__dirname, '*.{js,ts,jsx,tsx}'),
  ],
  important: true,
  theme: {
    extend: {
      fontFamily: {
        mallanna: ['Mallanna', 'sans-serif'],
        ramabhadra: ['Ramabhadra', 'sans-serif'],
        anek: ['"Anek Telugu"', 'sans-serif'],
        poppins: ['Poppins', 'sans-serif'],
        lato: ['Lato', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
        signature: ['Great Vibes', 'cursive'],
      },
      fontWeight: {
        regular: 400,
        medium: 500,
        semibold: 600,
        bold: 700,
      }
    },
  },
  plugins: [],
}
