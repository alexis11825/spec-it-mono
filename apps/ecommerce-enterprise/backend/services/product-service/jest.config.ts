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
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (ya cumplido en todas
  // las métricas; se conservan los suelos más altos que ya había).
  coverageThreshold: {
    global: { statements: 70, branches: 60, functions: 60, lines: 71 },
  },
};
