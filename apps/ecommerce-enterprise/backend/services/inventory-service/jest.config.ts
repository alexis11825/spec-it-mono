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
  // Cobertura medida (2026-12-21): 98.89/91.93/92.98/98.94 % tras ampliar las
  // pruebas de InventorySyncService (ver ESTADO_PRUEBAS.md). Se fija el suelo
  // en el valor medido para que no baje.
  coverageThreshold: {
    global: { statements: 98.89, branches: 91.93, functions: 92.98, lines: 98.94 },
  },
};
