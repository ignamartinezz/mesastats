import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

// eslint-config-next@16 expone flat configs nativos (arrays Linter.Config[]):
// core-web-vitals ya incluye el preset base (react, hooks, a11y, import)
// junto con las reglas de Core Web Vitals de Next; typescript suma la
// configuración recomendada de typescript-eslint.
const eslintConfig = [
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default eslintConfig;
