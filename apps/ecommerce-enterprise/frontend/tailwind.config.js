const { createGlobPatternsForDependencies } = require('@nx/angular/tailwind');
const { join } = require('path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    join(__dirname, 'src/**/*.{html,ts,scss}'),
    // Añadir rutas adicionales si existen más componentes
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
