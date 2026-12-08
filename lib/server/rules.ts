import 'server-only';

/**
 * 공고 2장의 규칙 판정 (DESIGN 5.5절).
 *
 * 이 파일은 **DB도 네트워크도 모르는 순수 함수**만 담는다. 공고가 정한 숫자를 한 군데에
 * 모아 두어, 경계가 틀렸을 때 고칠 자리가 하나이게 한다. 시험 계획의 단위 시험(F군)이
 * 이 함수들을 직접 부른다.
 *
 * 틀리기 쉬운 두 곳을 먼저 적어 둔다.
 * - 제한 시간은 **300초**이고 **정확히 300초는 지각이 아니다.** `> 300` 일 때만 지각이다
 *   (공고 2.2절 5번).
 * - 대회 길이는 **6분 이상 24시간 이하**다. 양쪽 끝을 포함한다(공고 2.2절 3번).
 */

/** 응시 제한 시간(초). 공고 2.2절 5번. */
export const ATTEMPT_LIMIT_SECONDS = 300;

/** 정답 공개는 종료 시각 + 이 초. 공고 2.3절 1번. */
export const REVEAL_DELAY_SECONDS = 300;

/** 대회 길이의 아래·위 끝(밀리초). 공고 2.2절 3번. */
export const MIN_CONTEST_MS = 6 * 60 * 1000;
export const MAX_CONTEST_MS = 24 * 60 * 60 * 1000;

/** 응시를 시작할 수 있는 승인 문항 수. 공고 2.2절 3번. */
export const MIN_APPROVED_QUESTIONS = 5;
export const MAX_APPROVED_QUESTIONS = 20;

/** 선택지 개수. 공고 2.2절 1번. */
export const CHOICE_COUNT = 4;

// 화면 이탈 횟수에 **상한을 두지 않는다** 〔제출자 결정 2026-12-08〕. 그 전까지 이 자리에
// `LEAVE_COUNT_MAX = 1000` 이 있었다. 공고 2.2절 8번은 「응시 화면을 벗어난 횟수를 응시마다
// 세어 두고 출제자에게 보여 줌」만 요구하고 상한을 적지 않았으므로, 필요한 근거가 없는
// 제한이다(DESIGN 9.5절).

/** 대회 개최 화면의 시작 시각 기본값(분). DESIGN 11.1절 — 서버 시각 + 10분. */
export const START_DEFAULT_MINUTES = 10;
/** 종료 시각 기본값은 시작보다 이만큼 뒤. 60분은 6분~24시간 안이다. */
export const END_DEFAULT_MINUTES = 60;

const SEOUL = 'Asia/Seoul';
const SEOUL_OFFSET = '+09:00';

/**
 * 시각 칸의 값을 **한국 시각**으로 읽는다 (공고 2.6.10항, DESIGN 11절).
 *
 * `datetime-local` 입력은 `2026-12-15T09:00` 처럼 **시간대 없는 글**을 보낸다. 거기에
 * `+09:00` 을 붙인다. 시간대가 이미 붙어 온 값(`...+09:00`, `...Z`)은 그대로 쓴다 —
 * 공고 2.6.10항이 글 칸인 경우를 따로 적기 때문이다.
 *
 * **서버의 시간대 설정에 기대지 않는다.** 붙이는 값을 코드에 적어 둔다.
 */
export function parseKoreanDateTime(raw: string): Date | null {
  const text = raw.trim();
  if (!text) return null;

  const hasZone = /(?:[Zz]|[+-]\d{2}:?\d{2})$/.test(text);
  let candidate = text;

  if (!hasZone) {
    // `2026-12-15T09:00` 또는 `2026-12-15T09:00:00` 만 받는다.
    const shape = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?$/.exec(text);
    if (!shape) return null;
    candidate = `${shape[1]}T${shape[2]}${shape[3] ?? ':00'}${SEOUL_OFFSET}`;
  }

  const date = new Date(candidate);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * 시작 시각이 **지금 이후**인가 (공고 2.2절 3번, DESIGN 11.1 A안).
 * 버퍼도 보정도 두지 않는다. `starts > now` 가 아니면 거부한다.
 */
export function isFutureStart(starts: Date, now: Date): boolean {
  return starts.getTime() > now.getTime();
}

/** 대회 길이가 6분 이상 24시간 이하인가 (공고 2.2절 3번). 양쪽 끝을 포함한다. */
export function isContestLengthOk(starts: Date, ends: Date): boolean {
  const length = ends.getTime() - starts.getTime();
  return length >= MIN_CONTEST_MS && length <= MAX_CONTEST_MS;
}

export type ContestPhase = 'before' | 'open' | 'ended';

/**
 * 대회가 지금 어느 때인가. 판정은 **서버 시각**으로 한다(공고 2.2절 5번).
 * 종료 시각 그 순간은 아직 `open` 으로 본다 — 공고가 종료 시각을 넘어선 뒤를
 * 「끝난 대회」로 적으므로 경계를 열어 둔다.
 */
export function contestPhase(starts: Date, ends: Date, now: Date): ContestPhase {
  const t = now.getTime();
  if (t < starts.getTime()) return 'before';
  if (t <= ends.getTime()) return 'open';
  return 'ended';
}

export const PHASE_LABEL: Record<ContestPhase, string> = {
  before: '시작 전',
  open: '진행 중',
  ended: '끝남',
};

/** 정답을 공개하는 시각 = 종료 시각 + 300초 (공고 2.3절 1번). */
export function revealAt(ends: Date): Date {
  return new Date(ends.getTime() + REVEAL_DELAY_SECONDS * 1000);
}

/**
 * 걸린 시간(초). 초 단위 **버림** (공고 2.2절 6번).
 *
 * **표시와 순위 계산에만 쓴다.** 이 값으로 지각을 판정하지 않는다 — 아래 `isLateAt()` 을 보라.
 */
export function elapsedSeconds(startedAt: Date, submittedAt: Date): number {
  return Math.floor((submittedAt.getTime() - startedAt.getTime()) / 1000);
}

/**
 * 지각인가. **버리지 않은** 경과를 300초와 견준다 (공고 2.2절 5번).
 *
 * 〔2026-12-08 바로잡음 — 고치기 전 판은 커밋 `d02b8ed`〕. 그 전에는 `isLate(elapsed: number)`
 * 가 **버린 초**를 받았다. 그러면 실제 300.7초 제출이 `Math.floor(300.7) = 300` 이라
 * **정시로 접수된다.** 공고 2.2절 5번은 「제한 시간이 지난 뒤 제출한 답안」을 지각으로 정하므로
 * 300초를 넘긴 순간부터 지각이고, 공고 2.2절 6번의 버림은 **걸린 시간의 표시와 순위에만** 쓴다.
 *
 * 버린 초를 받는 꼴을 아예 없앴다 — 두 날짜를 받으므로 버린 값을 잘못 넘길 자리가 없다.
 * `db/schema.sql` 의 생성 열 `is_late` 와 제출 함수가 **같은 식**을 쓴다.
 * 판정의 기준은 언제나 **서버·DB 시각**이다(공고 2.2절 5번).
 */
export function isLateAt(startedAt: Date, submittedAt: Date): boolean {
  return submittedAt.getTime() - startedAt.getTime() > ATTEMPT_LIMIT_SECONDS * 1000;
}

/** 승인 문항 수가 응시를 열 수 있는 범위인가 (공고 2.2절 3번). 양쪽 끝을 포함한다. */
export function isApprovedCountOk(count: number): boolean {
  return count >= MIN_APPROVED_QUESTIONS && count <= MAX_APPROVED_QUESTIONS;
}

const seoulParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: SEOUL,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** `datetime-local` 입력 칸에 넣을 글(`YYYY-MM-DDTHH:mm`)을 **한국 시각**으로 만든다. */
export function toDateTimeLocalSeoul(date: Date): string {
  const parts = new Map(seoulParts.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = parts.get('hour') === '24' ? '00' : parts.get('hour');
  return `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}T${hour}:${parts.get('minute')}`;
}

/**
 * 지금. **서버 시각**이다(공고 2.2절 5번).
 *
 * 함수로 감싼 까닭: 화면(React 서버 컴포넌트) 본문에서 `Date.now()` 를 직접 부르면
 * `react-hooks/purity` 린트가 막는다. 시각은 본래 순수하지 않은 값이고, 그래서 화면이
 * 아니라 이 모듈이 들고 있는 것이 옳다. 부르는 자리가 한 군데로 모이면 「브라우저 시각을
 * 썼다」는 사고도 눈에 띈다.
 */
export function serverNow(): Date {
  return new Date();
}

/**
 * 대회 개최 화면의 시각 기본값 (DESIGN 11.1절).
 * **서버 시각**으로 만든다 — 브라우저 시계가 틀려도 기본값이 과거가 되지 않는다.
 */
export function contestFormDefaults(): { starts: string; ends: string } {
  const now = serverNow().getTime();
  return {
    starts: toDateTimeLocalSeoul(new Date(now + START_DEFAULT_MINUTES * 60_000)),
    ends: toDateTimeLocalSeoul(
      new Date(now + (START_DEFAULT_MINUTES + END_DEFAULT_MINUTES) * 60_000),
    ),
  };
}

const seoulDisplay = new Intl.DateTimeFormat('ko-KR', {
  timeZone: SEOUL,
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * 화면에 보일 글. **한국 시각임을 글로 적는다**(DESIGN 11절) — Vercel 서버의 기본
 * 시간대는 UTC 라서, 시간대를 적지 않으면 어느 시각인지 알 수 없다.
 */
export function formatSeoul(date: Date): string {
  return `${seoulDisplay.format(date)} (한국 시각)`;
}
