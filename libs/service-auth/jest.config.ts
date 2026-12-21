export default {
  displayName: 'service-auth',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/service-auth',
  // Umbral de cobertura Fase 3 (3.2): objetivo global 60 %. functions queda en
  // 50 % (medido 50 %) a la espera de subirlo al 60 %.
  coverageThreshold: {
    global: { statements: 60, branches: 60, functions: 50, lines: 60 },
  },
};
