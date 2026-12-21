export default {
  displayName: 'observability',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/observability',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido en todas
  // las métricas; se conservan los suelos más altos que ya había).
  coverageThreshold: {
    global: { statements: 78, branches: 60, functions: 66, lines: 77 },
  },
};