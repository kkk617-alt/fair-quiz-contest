/**
 * `result` 표지에 보일 글 (공고 2.6.6항).
 *
 * 경로 처리기는 **글이 아니라 짧은 코드**를 쿼리로 넘기고, 화면이 이 표에서 글을 찾는다.
 * 그래서 두 가지가 지켜진다.
 * - 사용자가 보낸 글이 화면에 그대로 나가지 않는다. 모르는 코드는 `UNKNOWN_RESULT` 로
 *   떨어진다.
 * - 첫 낱말이 코드마다 고정된다. 공고가 첫 낱말을 정한 네 가지(제출·지각·막힘·AI 초안
 *   실패)를 그 뜻이 아닌 자리에 쓰지 않는다.
 */

export const RESULT_TEXT = {
  // 성공. 공고가 첫 낱말을 정하지 않은 결과이므로 예약된 네 낱말로 시작하지 않는다.
  'contest-created': '대회를 열었습니다',

  // 규칙이 막은 것 → 「막힘」 (공고 2.4절, 2.6.6항)
  'blocked-role': '막힘: 출제자만 대회를 열 수 있습니다',
  'blocked-login': '막힘: 로그인이 필요합니다',
  'blocked-past-start': '막힘: 시작 시각은 지금 이후여야 합니다',
  'blocked-length': '막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다',
  'blocked-input': '막힘: 대회 이름과 시작·종료 시각을 올바르게 넣어 주세요',

  // 서버 사정. 예약된 낱말로 시작하지 않는다.
  errored: '처리하지 못했습니다 — 잠시 뒤 다시 시도해 주세요',
} as const;

export type ResultCode = keyof typeof RESULT_TEXT;

export const UNKNOWN_RESULT = RESULT_TEXT.errored;

/** 쿼리로 온 값을 글로 바꾼다. 아는 코드만 바꾸고, 모르는 값은 화면에 쓰지 않는다. */
export function resultTextOf(code: string | string[] | undefined): string | undefined {
  const value = Array.isArray(code) ? code[0] : code;
  if (!value) return undefined;
  return value in RESULT_TEXT ? RESULT_TEXT[value as ResultCode] : UNKNOWN_RESULT;
}
