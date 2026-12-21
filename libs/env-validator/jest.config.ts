export default {
  displayName: 'env-validator',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/env-validator',
  // Umbral de cobertura (ratchet): fija el suelo actual para que el refactor no lo baje.
  coverageThreshold: {
    global: { statements: 91, branches: 86, functions: 95, lines: 93 },
  },
};
