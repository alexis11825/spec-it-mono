export default {
  displayName: 'ecommerce-frontend',
  preset: '../../../jest.preset.js',
  setupFilesAfterEnv: ['<rootDir>/src/test-setup.ts'],
  coverageDirectory: '../../../coverage/apps/ecommerce-enterprise/frontend',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 %. statements y lines
  // ya lo cumplen; branches (43.2 %) y functions (59.3 %) se fijan en el suelo
  // medido (2026-12-19) para no bajar mientras se cierra la brecha al 60 %.
  coverageThreshold: {
    global: { statements: 68, branches: 43, functions: 59, lines: 69 },
  },
  moduleNameMapper: {
    '^@environments/(.*)$': '<rootDir>/src/environments/$1',
  },
  transform: {
    '^.+\\.(ts|mjs|js|html)$': [
      'jest-preset-angular',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        stringifyContentPathRegex: '\\.(html|svg)$',
      },
    ],
  },
  transformIgnorePatterns: ['node_modules/(?!.*\\.mjs$)'],
  snapshotSerializers: [
    'jest-preset-angular/build/serializers/no-ng-attributes',
    'jest-preset-angular/build/serializers/ng-snapshot',
    'jest-preset-angular/build/serializers/html-comment',
  ],
};
