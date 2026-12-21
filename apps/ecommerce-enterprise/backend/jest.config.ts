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
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 %. Se aplica el máximo
  // entre el suelo alcanzado y el objetivo; branches queda en 57 % (medido 57.2 %
  // solo con código del gateway) a la espera de subirlo al 60 %.
  coverageThreshold: {
    global: { statements: 72, branches: 57, functions: 63, lines: 73 },
  },
};
