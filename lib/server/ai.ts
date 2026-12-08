import 'server-only';

import {
  buildMessages,
  DRAFT_COUNT,
  prepareSource,
  readCompletion,
  readDrafts,
  type DraftQuestion,
} from '@/lib/ai-draft';
import type { ResultCode } from '@/lib/result-codes';

/**
 * OpenRouter 호출 (공고 2.5절 1번, 2.6.4항, 2.7.1항, DESIGN 12.2절·12.3절·12.4절).
 *
 * **키가 사는 곳은 여기뿐이다.**
 * - 맨 위의 `import 'server-only'` — 클라이언트 컴포넌트가 이 파일을 가져오면 **빌드가
 *   깨진다.** 키가 번들에 섞여 브라우저로 나가는 사고를 빌드 단계에서 잡는다
 *   (공고 2.7.1항, 3.2절 3번). `lib/server/db.ts` 와 같은 방식이다.
 * - 키를 **값으로 돌려주거나 글에 담지 않는다.** 없을 때도 이름만 말한다.
 * - 브라우저가 OpenRouter 에 직접 요청하는 경로를 만들지 않는다. 호출은 이 함수뿐이고,
 *   이 함수를 부르는 곳은 서버 경로 하나다.
 *
 * **실패를 코드로 돌려준다.** 예외를 던지지 않는다 — 공고 2.6.4항은 실패를 `result` 에
 * 「실패」로 보이고 손으로 넣는 칸을 안내하라 했고, 그것은 **정상 흐름**이다. 그래서 호출한
 * 쪽이 `code` 를 그대로 되돌림 쿼리에 실을 수 있게 한다(DESIGN 12.3절).
 */

/** 호출 결과. 성공이면 초안이 하나 이상 있다. */
export type DraftResult =
  | { ok: true; drafts: DraftQuestion[]; truncated: boolean }
  | { ok: false; code: ResultCode };

/** 호출 시간 제한 〔클로드 판단, DESIGN 12.2절〕. Vercel 함수 제한 안에서 끝나야 한다. */
const TIMEOUT_MS = 20_000;

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * 자료로 초안을 만든다.
 *
 * 키·모델이 없으면 **호출하지 않고** 바로 실패로 돌아온다. 그래서 키를 받기 전에도 이
 * 기능의 실패 경로가 완전히 동작한다(공고 3.1.1항 ⑧, DESIGN 12.3절).
 */
export async function requestDrafts(sourceText: string): Promise<DraftResult> {
  const { text, truncated } = prepareSource(sourceText);

  // 자료가 비었으면 부르지 않는다. 공고 2.5절 1번은 「자료를 붙여 넣으면 초안을 만듦」이고,
  // 자료 없이 만든 문항은 근거 문장을 가질 수 없다(공고 2.5절 3번).
  if (text === '') return { ok: false, code: 'failed-ai-source' };

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return { ok: false, code: 'failed-ai-key' };

  // 모델 이름을 코드에 박지 않고 기본값도 두지 않는다(DESIGN 12.2절). 기본값이 있으면
  // 「환경 변수를 넣지 않은 것」과 「그 모델을 고른 것」을 구별할 수 없다.
  const model = process.env.OPENROUTER_MODEL;
  if (!model) return { ok: false, code: 'failed-ai-model' };

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        // 키는 이 머리말에만 담는다. 본문·로그·응답에 담지 않는다.
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages: buildMessages(text, DRAFT_COUNT) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch {
    // 그물 오류·시간 초과. **까닭의 원문을 화면에 보이지 않는다**(DESIGN 14절).
    return { ok: false, code: 'failed-ai-network' };
  }

  if (!response.ok) {
    // 인증·한도·없는 모델 등. OpenRouter 가 돌려준 본문을 **읽지도, 보이지도 않는다** —
    // 오류 본문에 설정값이 섞여 올 수 있다(DESIGN 12.3절).
    return { ok: false, code: 'failed-ai-rejected' };
  }

  let payload: unknown;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    return { ok: false, code: 'failed-ai-response' };
  }

  const drafts = readDrafts(readCompletion(payload), DRAFT_COUNT);
  // 하나도 못 쓰면 실패다. 쓸 수 있는 것이 있으면 그것만 저장한다(`lib/ai-draft.ts` 주석).
  if (drafts.length === 0) return { ok: false, code: 'failed-ai-response' };

  return { ok: true, drafts, truncated };
}
