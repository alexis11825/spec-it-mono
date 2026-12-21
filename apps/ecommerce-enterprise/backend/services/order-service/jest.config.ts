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
  // Umbral de cobertura Fase 3 (3.2): objetivo 80 % para servicios de dinero.
  // statements y lines ya cumplen el 80 %; branches/functions se fijan en el
  // suelo medido (2026-12-19: 64.7 % y 72.6 %) para no bajar mientras se suben.
  coverageThreshold: {
    global: { statements: 80, branches: 64, functions: 72, lines: 81 },
  },
};
