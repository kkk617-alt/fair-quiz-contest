// ESLint 플랫 설정. eslint-config-next 16은 플랫 설정 배열을 그대로 내보낸다.
import coreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  {
    // '.unit/**' 은 tsconfig.unit.json 이 단위 시험용으로 내보내는 자바스크립트다
    // (.gitignore 에 있다). 손으로 쓴 코드가 아니므로 린트 대상이 아니다.
    ignores: ['.next/**', 'out/**', 'build/**', 'coverage/**', 'node_modules/**', '.unit/**'],
  },
  ...coreWebVitals,
  ...nextTypescript,
  {
    // DESIGN 5.6.3절 「확인을 빠뜨릴 수 없는 구조」를 린트로 못 박는다.
    //
    // `lib/server/db.ts` 는 secret 키 클라이언트를 만든다. 화면이나 경로가 그것을 직접
    // 가져오면 가드(로그인·역할·소유·때 확인)를 건너뛸 수 있다. 그래서 `app/**` 에서는
    // 가져오지 못하게 한다. DB 를 쓰려면 `lib/server/guards.ts` 의 가드를 거쳐야 한다.
    //
    // `import 'server-only'` 는 **브라우저로 새는 것**을 막고, 이 규칙은 **가드를
    // 건너뛰는 것**을 막는다. 두 가지가 서로 다른 사고를 잡는다.
    files: ['app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/server/db',
              message:
                'app/** 에서 secret 키 클라이언트를 직접 가져오지 않는다. lib/server/guards.ts 의 가드를 쓴다 (DESIGN 5.6.3절).',
            },
          ],
          patterns: [
            {
              group: ['**/lib/server/db', '../**/server/db'],
              message:
                'app/** 에서 secret 키 클라이언트를 직접 가져오지 않는다. lib/server/guards.ts 의 가드를 쓴다 (DESIGN 5.6.3절).',
            },
          ],
        },
      ],
    },
  },
  {
    // 단위 시험 실행기는 CommonJS 다 (tests/unit.cjs). `require()` 를 써야 `.unit/` 의
    // 내보낸 모듈을 부를 수 있고, `server-only` 를 빈 모듈로 바꿔 끼울 수 있다.
    // 앱 코드가 아니므로 app/** 의 가드 규칙과는 무관하다.
    files: ['tests/**/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];

export default config;
