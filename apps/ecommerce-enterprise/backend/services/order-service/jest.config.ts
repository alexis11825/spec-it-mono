export default {
  displayName: 'order-service',
  preset: '../../../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory:
    '../../../../../coverage/apps/ecommerce-enterprise/backend/services/order-service',
  // Umbral de cobertura Fase 3 (3.2): objetivo 80 % para servicios de dinero
  // (cumplido en todas las métricas). Suelo fijado en la cobertura medida el
  // 22/12/2026 (91.11/85.08/88.62/90.99 %) para que no baje.
  coverageThreshold: {
    global: { statements: 91.11, branches: 85.08, functions: 88.62, lines: 90.99 },
  },
};
