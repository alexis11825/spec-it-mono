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
  // Umbral de cobertura Fase 3 (3.2): objetivo 80 % para servicios de dinero.
  // La cobertura medida (2026-12-19) es 72.2/59.1/53.0/75.2 %: se fija el suelo
  // en el valor medido (ratchet) para que no baje mientras se cierra la brecha
  // hacia el 80 % (ver ESTADO_PRUEBAS.md).
  coverageThreshold: {
    global: { statements: 72, branches: 59, functions: 52, lines: 75 },
  },
};
