export default {
  displayName: 'service-auth',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/service-auth',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 % (cumplido).
  // Suelo fijado en la cobertura medida el 22/12/2026
  // (100/96.66/100/100 %) para que no baje.
  coverageThreshold: {
    global: { statements: 100, branches: 96.66, functions: 100, lines: 100 },
  },
};
