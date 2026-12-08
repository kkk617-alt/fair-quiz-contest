import 'server-only';

import { CHOICE_COUNT } from './rules';

/**
 * 승인 차단 4조건 (공고 2.5절 3번, DESIGN 4.5절 T5, PRD FR-4.7).
 *
 * **같은 판정을 두 겹으로 둔다.** 이 파일은 서버 코드 쪽이고, DB 쪽은 트리거
 * `qz_internal.t5_question_approval_guard` 다. 화면을 거치지 않고 경로를 직접 때려도
 * 서버가 막고, 서버를 어떤 식으로든 지나쳤더라도 트리거가 막는다.
 *
 * 두 겹이 **서로 다르게 판정하면 안 되므로** 조건의 순서·범위·비교 방식을 트리거와
 * 글자 단위로 맞춘다.
 * - 최상급 표현을 찾는 범위: `body` 와 `choices` 4개 전부 (트리거의 `v_haystack` 과 같음)
 * - 근거 문장 비교: 근거의 **앞뒤 공백만** 떼고, 자료 안에 그대로 들어 있는지 본다
 *   (트리거의 `position(btrim(evidence) IN source_text)` 와 같음)
 * - 선택지 비교: 다듬지 않은 값 그대로의 서로 다름 (트리거의 `count(DISTINCT c)` 와 같음)
 */

/** 공고 2.5절 3번이 든 최상급 표현 여섯 가지. 트리거 T5 의 정규식과 같다. */
const SUPERLATIVE = /(가장|최초|최고|제일|최대|최소)/;

export type ApprovalInput = {
  body: string;
  choices: string[];
  criterion: string;
  evidence: string;
  evidenceSource: string;
  /** 그 대회의 자료(`qz_contests.source_text`). */
  sourceText: string;
};

/** 어느 조건이 막았는지. `result` 글은 `lib/result-codes.ts` 가 들고 있다. */
export type ApprovalFailure =
  | 'criterion'
  | 'evidence-empty'
  | 'evidence-missing'
  | 'evidence-source'
  | 'choices';

/**
 * 조건 ② 하나만 본다 — **근거 문장이 자료 안에 그대로 있는가.**
 *
 * 승인할 때 말고 **자료를 바꿀 때**도 이 판정이 필요하다(이미 승인한 문항의 근거가
 * 새 자료에서 사라지는지 본다). 두 자리가 같은 함수를 쓰므로 판정이 갈리지 않는다.
 */
export function evidenceInSource(evidence: string, sourceText: string): boolean {
  const trimmed = evidence.trim();
  if (trimmed === '') return false;
  return sourceText.includes(trimmed);
}

/** 통과하면 `null`. 막히면 **처음 어긋난 조건 하나**를 돌려준다(트리거와 같은 순서). */
export function checkApproval(input: ApprovalInput): ApprovalFailure | null {
  // ① 최상급 표현이 들었으면 판단 기준이 있어야 한다.
  //    보는 범위는 본문 + 선택지 4개. 공고가 범위를 적지 않았으므로 넓게 본다(PRD FR-4.7).
  const haystack = `${input.body} ${input.choices.join(' ')}`;
  if (SUPERLATIVE.test(haystack) && input.criterion.trim() === '') {
    return 'criterion';
  }

  // ② 근거 문장이 비어 있지 않고, 그 대회의 자료 안에 그대로 있어야 한다.
  if (input.evidence.trim() === '') return 'evidence-empty';
  if (!evidenceInSource(input.evidence, input.sourceText)) return 'evidence-missing';

  // ③ 근거의 출처가 비어 있지 않아야 한다.
  if (input.evidenceSource.trim() === '') return 'evidence-source';

  // ④ 선택지 4개가 서로 달라야 한다. 다듬지 않은 값으로 센다(트리거와 같게).
  //    트리거는 `count(DISTINCT c) <> 4` 로 **절대 4개**를 센다. `choices.length` 와
  //    비교하면 길이가 4가 아닐 때 두 겹의 판정이 갈린다 — 그래서 `CHOICE_COUNT` 로 센다.
  if (new Set(input.choices).size !== CHOICE_COUNT) return 'choices';

  return null;
}
