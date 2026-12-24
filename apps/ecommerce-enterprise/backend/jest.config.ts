export default {
  displayName: 'ecommerce-backend',
  preset: '../../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../../coverage/apps/ecommerce-enterprise/backend',
  // El spec de contratos (src/app/contracts) importa DTOs de los microservicios
  // para validar el contrato; esos ficheros no deben contar en la cobertura del
  // gateway (cada servicio mide la suya).
  coveragePathIgnorePatterns: ['/node_modules/', '[\\\\/]services[\\\\/]'],
  // Los specs de los microservicios se ejecutan en su propio proyecto; sin este
  // filtro, `nx test ecommerce-backend` los duplicaba (rootDir = backend).
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/services/'],
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido en todas
  // las métricas). Suelo fijado en la cobertura medida el 22/12/2026
  // (87.24/71.69/79.30/87.44 %); branches con margen (71.5) porque en el
  // runner Linux de CI la rama baja a 71.62 %.
  coverageThreshold: {
    global: { statements: 87.24, branches: 71.5, functions: 79.3, lines: 87.44 },
  },
};
