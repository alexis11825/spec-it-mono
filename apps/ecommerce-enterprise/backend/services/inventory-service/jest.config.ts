export default {
  displayName: 'inventory-service',
  preset: '../../../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory:
    '../../../../../coverage/apps/ecommerce-enterprise/backend/services/inventory-service',
  // Umbral de cobertura Fase 3 (3.2): objetivo 80 % para servicios de dinero.
  // La cobertura medida (2026-12-19) es 44.5/20.5/40.4/45.9 %: se fija el suelo
  // en el valor medido (ratchet) para que no baje mientras se cierra la brecha
  // hacia el 80 % (ver ESTADO_PRUEBAS.md).
  coverageThreshold: {
    global: { statements: 44, branches: 20, functions: 40, lines: 45 },
  },
};
