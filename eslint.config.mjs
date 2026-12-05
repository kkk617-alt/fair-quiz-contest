// ESLint 플랫 설정. eslint-config-next 16은 플랫 설정 배열을 그대로 내보낸다.
import coreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  {
    ignores: ['.next/**', 'out/**', 'build/**', 'coverage/**', 'node_modules/**'],
  },
  ...coreWebVitals,
  ...nextTypescript,
];

export default config;
