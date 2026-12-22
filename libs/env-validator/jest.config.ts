export default {
  displayName: 'env-validator',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/env-validator',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido).
  // Suelo fijado en la cobertura medida el 22/12/2026
  // (93.26/87.67/100/96.62 %) para que no baje.
  coverageThreshold: {
    global: { statements: 93.26, branches: 87.67, functions: 100, lines: 96.62 },
  },
};
