export default {
  displayName: 'ecommerce-frontend',
  preset: '../../../jest.preset.js',
  setupFilesAfterEnv: ['<rootDir>/src/test-setup.ts'],
  coverageDirectory: '../../../coverage/apps/ecommerce-enterprise/frontend',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido).
  // Suelo fijado en la cobertura medida el 22/12/2026
  // (80.46/60.10/72.53/81.72 %) para que no baje.
  coverageThreshold: {
    global: { statements: 80.46, branches: 60.1, functions: 72.53, lines: 81.72 },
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
