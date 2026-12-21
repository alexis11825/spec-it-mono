import nx from '@nx/eslint-plugin';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          // Las libs de `libs/*` (salvo observability y env-validator) no están
          // registradas como proyectos Nx, así que sus alias resuelven al
          // proyecto raíz `spec-it-mono` (tipo app) y el rule los bloquea.
          // Se permiten explícitamente para poder lintar los servicios.
          allow: [
            '^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$',
            '@project/**',
            '@app-modules/**',
            // product-service reutiliza guards/entidades del gateway mediante
            // rutas relativas; moverlos a una lib queda fuera de este cambio.
            '../../../src/app/auth/**',
            '../../../src/app/users/**',
            '../../../src/app/roles/**',
          ],
          depConstraints: [
            {
              sourceTag: '*',
              onlyDependOnLibsWithTags: ['*'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    // Override or add rules here
    rules: {},
  },
];
