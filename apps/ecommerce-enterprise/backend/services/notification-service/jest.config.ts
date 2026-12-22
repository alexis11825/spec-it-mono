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
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido).
  // Suelo fijado en la cobertura medida el 22/12/2026
  // (81.64/71.01/64.40/81.15 %) para que no baje.
  coverageThreshold: {
    global: { statements: 81.64, branches: 71.01, functions: 64.4, lines: 81.15 },
  },
};
