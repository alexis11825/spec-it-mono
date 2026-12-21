export default {
  displayName: 'notification-service',
  preset: '../../../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory:
    '../../../../../coverage/apps/ecommerce-enterprise/backend/services/notification-service',
  // Umbral de cobertura (ratchet): fija el suelo actual para que el refactor no lo baje.
  coverageThreshold: {
    global: { statements: 77, branches: 66, functions: 60, lines: 77 },
  },
};
