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

  'source-saved': '자료를 저장했습니다',
  'question-saved': '문항을 초안으로 저장했습니다',
  'question-approved': '문항을 승인했습니다',

  // 소유와 때 (공고 2.2절 1번·3번). 남의 대회와 없는 대회에 **같은 글**을 쓴다 —
  // 응답 차이로 남의 자원이 있는지 알아내지 못하게 한다(DESIGN 8.2절 공통 규칙).
  'blocked-not-owner': '막힘: 자기 대회의 자료와 문항만 넣을 수 있습니다',
  'blocked-started': '막힘: 시작 시각이 지난 대회는 고칠 수 없습니다',
  'blocked-question-input': '막힘: 본문과 선택지 4개, 정답 번호(1~4)를 올바르게 넣어 주세요',
  'blocked-source-input': '막힘: 자료를 글로 넣어 주세요',
  'blocked-already-approved': '막힘: 이미 승인한 문항입니다',
  'blocked-source-breaks-approved':
    '막힘: 이미 승인한 문항의 근거 문장이 새 자료 안에 없습니다. 근거가 든 자료로 저장해 주세요',

  // 승인 차단 4조건 (공고 2.5절 3번). 트리거 T5 의 네 가지와 하나씩 짝이 맞는다.
  'blocked-approve-criterion':
    '막힘: 최상급 표현이 든 문항은 판단 기준이 있어야 승인할 수 있습니다',
  'blocked-approve-evidence-empty': '막힘: 근거 문장이 비어 있으면 승인할 수 없습니다',
  'blocked-approve-evidence-missing':
    '막힘: 근거 문장이 대회 자료 안에 그대로 들어 있어야 합니다',
  'blocked-approve-evidence-source': '막힘: 근거의 출처가 비어 있으면 승인할 수 없습니다',
  'blocked-approve-choices': '막힘: 선택지 4개가 서로 달라야 승인할 수 있습니다',

  // 응시 시작 (공고 2.2절 3번·4번, 2.1절, DESIGN 9.2절)
  'blocked-attempt-contest': '막힘: 응시할 수 없는 대회입니다',
  'blocked-attempt-closed': '막힘: 시작 시각과 종료 시각 사이에만 응시할 수 있습니다',
  'blocked-attempt-questions':
    '막힘: 승인된 문항이 5개 이상 20개 이하일 때만 응시를 시작할 수 있습니다',
  'blocked-own-contest': '막힘: 자기가 만든 대회에는 응시할 수 없습니다',
  'blocked-no-role': '막힘: 역할이 없는 계정은 응시할 수 없습니다',

  // 제출 (공고 2.2절 4번·5번, DESIGN 10.1절 4번)
  'blocked-no-attempt': '막힘: 아직 응시를 시작하지 않았습니다',
  'blocked-already-submitted': '막힘: 이미 냈음',
  'blocked-answer-input': '막힘: 답은 선택지 번호로 골라 주세요',

  // AI 초안 성공. 공고가 첫 낱말을 정하지 않은 결과이므로 예약된 네 낱말로 시작하지 않는다.
  // **수를 쿼리에 싣지 않는다** — 쿼리로 온 값으로 화면 글을 흉내 내지 못하게 하는 것이
  // 이 표의 뜻이다(머리말). 만들어진 초안 수는 아래 초안 카드가 그대로 보인다.
  'ai-draft-saved': 'AI 초안을 저장했습니다. 초안은 승인 4조건을 통과해야 응시에 쓰입니다',
  'ai-draft-saved-truncated':
    'AI 초안을 저장했습니다. 자료가 길어 앞부분만 모델에 보냈습니다. 초안은 승인 4조건을 통과해야 응시에 쓰입니다',

  // AI 초안 실패 (공고 2.5절 2번, 2.6.4항, 2.6.6항, DESIGN 12.3절).
  // **첫 낱말은 「실패」** 이고, 뒤에 손으로 넣는 칸을 안내한다. 공고가 첫 낱말을 정한 네
  // 가지 가운데 「실패」는 **AI 초안 실패에만** 쓴다(CLAUDE.md 2절).
  // 까닭을 다섯 가지로 나눈 것은 왜 실패했는지 보고 고칠 수 있게 하기 위해서다. 어느 글에도
  // 키·모델 이름·OpenRouter 가 돌려준 오류 본문을 담지 않는다(DESIGN 14절).
  'failed-ai-key': '실패: AI 키가 설정되지 않았습니다. 아래 칸으로 문항을 직접 넣어 주세요',
  'failed-ai-model': '실패: AI 모델이 설정되지 않았습니다. 아래 칸으로 문항을 직접 넣어 주세요',
  'failed-ai-network':
    '실패: AI 호출이 응답하지 않았습니다. 아래 칸으로 문항을 직접 넣어 주세요',
  'failed-ai-rejected': '실패: AI 호출이 거부되었습니다. 아래 칸으로 문항을 직접 넣어 주세요',
  'failed-ai-response': '실패: AI 응답을 쓸 수 없습니다. 아래 칸으로 문항을 직접 넣어 주세요',
  // 〔2026-12-08 더함〕 DESIGN 12.3절 표에 없던 여섯째다. 자료가 비어 있으면 모델을 부를
  // 까닭이 없고(공고 2.5절 1번은 「자료를 붙여 넣으면」이다), 자료 없이 만든 문항은 승인
  // 조건 ②의 근거 문장을 가질 수 없다. 부르지 않고 바로 실패로 답한다 — 「막힘」이 아니라
  // 「실패」인 까닭은 공고 3.1.1항 ⑧이 `ai-draft` 를 누른 결과를 **초안이 생기거나 실패**
  // 두 가지로 적기 때문이다.
  'failed-ai-source': '실패: 먼저 위 칸에 자료를 넣고 저장해 주세요. 문항은 아래 칸으로 직접 넣을 수도 있습니다',
  // 초안을 만들었으나 저장이 되지 않은 경우. DB 쪽 사정이지만 사용자에게는 AI 초안이
  // 실패한 것과 같으므로 「실패」로 적는다.
  'failed-ai-save': '실패: AI 초안을 저장하지 못했습니다. 아래 칸으로 문항을 직접 넣어 주세요',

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

/* ------------------------------------------------------------------ *
 * 제출 결과의 글 — 표가 아니라 DB 값에서 만든다 (공고 2.6.6항)
 * ------------------------------------------------------------------ */

/**
 * 제출 결과는 **점수가 들어가므로** 고정된 글로 둘 수 없다. 그래서 쿼리로 넘기지 않고,
 * 화면이 응시 행(`submitted_at`·`is_late`·`score`)을 읽어 여기서 글을 만든다.
 *
 * 그렇게 하면 두 가지가 지켜진다.
 * - 쿼리에 실린 값으로 「제출」이나 「지각」을 **흉내 낼 수 없다.** 판정의 근거는 DB 뿐이다.
 * - 새로 고치거나 다시 들어와도 같은 글이 보인다(공고 2.2절 4번의 이어 풀기와 어긋나지 않는다).
 */

/** 정상 제출. 첫 낱말은 **「제출」** (공고 2.6.6항). */
export function submittedText(score: number, total: number): string {
  return `제출: ${total}문항 중 ${score}개 맞음`;
}

/**
 * 지각 제출. **접수하되** 0점이다. 첫 낱말은 **「지각」** (공고 2.2절 5번, 2.6.6항).
 *
 * 괄호의 초는 **버린 값**이다(공고 2.2절 6번). 그래서 지각인데 「300초」로 보이는 경우가
 * 있다 — 실제 300.7초 제출이다. 〔2026-12-08 고침〕 그 전 글은 「제한 시간 300초를
 * 넘겨(300초)」라 **스스로 모순되게** 읽혔다. 버림이라는 것을 글에 적어 둔다.
 * 첫 낱말 뒤의 부호와 설명은 채점에서 보지 않는다(CLAUDE.md 2절).
 */
export function lateText(elapsedSeconds: number): string {
  return `지각: 제한 시간 300초를 넘겼습니다. 0점입니다 (걸린 시간 ${elapsedSeconds}초, 초 단위 버림)`;
}
