import 'server-only';

/**
 * 서버 쪽 예외.
 *
 * `lib/server/db.ts` 와 떼어 놓은 까닭: 경로 처리기가 「환경 변수가 없어서 실패했다」와
 * 「로그인 정보가 틀렸다」를 가려 답해야 하는데, 그러려면 이 클래스를 가져와야 한다.
 * 그 클래스가 `db.ts` 에 있으면 `app/**` 이 `db.ts` 를 가져오게 되고, 그것은
 * `eslint.config.mjs` 가 막는다(DESIGN 5.6.3절 — 가드를 건너뛰지 못하게 하는 규칙).
 * 예외만 따로 두면 그 규칙을 느슨하게 만들지 않고도 까닭을 가릴 수 있다.
 */

/** 환경 변수가 없다. **값은 담지 않는다.** 이름만 말한다(공고 3.2절 3번). */
export class ConfigError extends Error {
  constructor(readonly variableName: string) {
    super(`환경 변수 ${variableName} 가 없다. Vercel 환경 변수나 .env.local 에 넣어야 한다.`);
    this.name = 'ConfigError';
  }
}
