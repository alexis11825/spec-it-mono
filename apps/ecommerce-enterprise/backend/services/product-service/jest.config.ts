export default {
  displayName: 'product-service',
  preset: '../../../../../jest.preset.js',
  testEnvironment: 'node',
  testMatch: null,
  testRegex: 'src/.*\\.spec\\.ts$',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleNameMapper: {
    '^@project/(.*)$': '<rootDir>/../../../../../libs/$1/src/index.ts',
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory:
    '../../../../../coverage/apps/ecommerce-enterprise/backend/services/product-service',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido).
  // Suelo fijado en la cobertura medida el 22/12/2026
  // (92.62/70.97/88.88/93.60 %) para que no baje.
  coverageThreshold: {
    global: { statements: 92.62, branches: 70.97, functions: 88.88, lines: 93.6 },
  },
};
