const nxPreset = require('@nx/jest/preset').default;

module.exports = {
  ...nxPreset,
  // 'html' genera el informe completo; 'text-summary' imprime el resumen
  // (Stmts/Branch/Funcs/Lines) en consola y en los logs de CI.
  coverageReporters: ['html', 'text-summary'],
};
