// ESLint 플랫 설정. eslint-config-next 16은 플랫 설정 배열을 그대로 내보낸다.
import coreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

/**
 * `app/**` 에서 가져오지 못하게 막는 서버 전용 모듈 (DESIGN 5.6.3절).
 *
 * `import 'server-only'` 는 **브라우저로 새는 것**을 막고(클라이언트가 가져오면 빌드가
 * 깨진다 — TEST-PLAN F2 에서 실제로 확인했다), 이 규칙은 **가드를 건너뛰는 것**을 막는다.
 * 두 가지가 서로 다른 사고를 잡는다.
 */
const restricted = (name, message) => ({
  paths: [{ name, message }],
  patterns: [{ group: [`**/${name.replace('@/', '')}`, `../**/${name.replace('@/lib/', '')}`], message }],
});

const DB_MESSAGE =
  'app/** 에서 secret 키 클라이언트를 직접 가져오지 않는다. lib/server/guards.ts 의 가드를 쓴다 (DESIGN 5.6.3절).';

const AI_MESSAGE =
  'app/** 에서 OpenRouter 호출을 직접 가져오지 않는다. AI 키를 읽는 모듈이므로 app/api/contests/[id]/ai-draft/route.ts 만 부른다 (DESIGN 5.6.3절·12.2절, 공고 2.7.1항).';

const db = restricted('@/lib/server/db', DB_MESSAGE);
const ai = restricted('@/lib/server/ai', AI_MESSAGE);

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
    // `lib/server/db.ts` 는 secret 키 클라이언트를 만들고, `lib/server/ai.ts` 는
    // OpenRouter 키를 읽는다. 화면이나 경로가 그것을 직접 가져오면 가드(로그인·역할·
    // 소유·때 확인)를 건너뛸 수 있다. 그래서 `app/**` 에서는 가져오지 못하게 한다.
    //
    // **`lib/server/ai.ts` 를 2026-12-08에 더했다** 〔고치기 전 판은 커밋 `2ef4ab5`〕.
    // 그 전에는 `db` 만 막아, secret 을 읽는 **둘째 파일**인 `ai` 는 `'use client'` 파일이
    // 가져와도 **린트가 통과했다**(`npx eslint --stdin` 으로 확인했다). 자동 가드가
    // `import 'server-only'` 한 겹뿐이던 자리다.
    files: ['app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [...db.paths, ...ai.paths], patterns: [...db.patterns, ...ai.patterns] },
      ],
    },
  },
  {
    // **AI 호출의 유일한 정당한 호출자.** 이 경로만 `@/lib/server/ai` 를 풀어 준다.
    // `db` 는 여기서도 그대로 막는다 — 이 경로도 DB 는 가드를 거쳐 받는다.
    //
    // 글로브에 `[id]` 를 쓰지 않는 까닭: 글로브에서 대괄호는 **문자 모음**이라
    // `app/api/contests/[id]/…` 가 「i 또는 d 한 글자」로 읽힌다. 폴더 이름으로 가리킨다.
    files: ['**/ai-draft/route.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: db.paths, patterns: db.patterns }],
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
