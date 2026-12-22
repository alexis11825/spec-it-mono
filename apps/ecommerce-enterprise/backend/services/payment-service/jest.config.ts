export default {
  displayName: 'payment-service',
  preset: '../../../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory:
    '../../../../../coverage/apps/ecommerce-enterprise/backend/services/payment-service',
  // Umbral de cobertura Fase 3 (3.2): objetivo 80 % para servicios de dinero
  // (cumplido en todas las métricas). Suelo fijado en la cobertura medida el
  // 22/12/2026 (97.92/88.81/99.53/98.31 %) para que no baje.
  coverageThreshold: {
    global: { statements: 97.92, branches: 88.81, functions: 99.53, lines: 98.31 },
  },
};
