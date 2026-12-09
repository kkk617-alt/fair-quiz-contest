import 'server-only';

import { serverDb } from './db';
import { displayChoices, displayPositionOf, isChoiceOrder } from './shuffle';
import { CHOICE_COUNT, revealAt } from './rules';
import { isUuid } from './queries';

/**
 * 응시 조회 (DESIGN 9.3절·9.6절).
 *
 * **`correct_choice` 를 고르는 `select()` 는 이 파일에 한 자리뿐이고, 그 자리에 정답 공개
 * 시각 조건이 붙어 있다** 〔2026-12-09 바로잡음 — 그 전 머리말은 「하나도 없다」고 적어
 * 실제와 어긋났다. 보고서 증거로 쓰면 틀린 설명이 된다(공고 3.2절 8번)〕. 그 자리는
 * `getMyAnswers` 의 열 목록이다 — `revealed ? 'id, body, choices, correct_choice' :
 * 'id, body, choices'`. **공개 전에는 열 이름이 질의에 들어가지 않으므로** 응답 자체에
 * 정답이 없다. 숨기는 방식이 아니다(공고 2.3절 1번, DESIGN 5.3절).
 *
 * 채점의 정답 읽기는 제출 경로(`app/api/attempts/[id]/submit/route.ts`)가 자기 안에서
 * 하고, 그 값은 브라우저로 나가지 않는다. **응시 화면이 쓰는 조회에는 정답이 없다.**
 *
 * 소유 확인도 **조회 자체가** 한다 — `.eq('player_id', userId)` 를 걸어, 남의 응시는
 * 서버 코드에도 오지 않는다. 화면 쪽 조건문으로 가리는 방식은 쓰지 않는다.
 */

/** 화면에 그릴 문항 하나. 섞기 전 번호도, 정답도, 근거도 없다. */
export type AttemptQuestion = {
  /** 화면 순서(1부터). 제출 양식의 `answer_<displayIndex>` 이름에 쓴다. */
  displayIndex: number;
  body: string;
  /** 섞인 **글만**. 몇 번째가 섞기 전 몇 번인지 알 길이 없다. */
  choices: string[];
};

export type AttemptView = {
  attemptId: string;
  contestId: string;
  startedAt: Date;
  submittedAt: Date | null;
  score: number | null;
  isLate: boolean | null;
  elapsedSeconds: number | null;
  leaveCount: number;
  /** 제출한 뒤에는 빈 배열이다 — 낼 수 없는 양식을 그리지 않는다. */
  questions: AttemptQuestion[];
  /** 문항 수. 제출 뒤 점수를 「n문항 중 m개」로 적을 때 쓴다. */
  questionCount: number;
};

type AttemptRow = {
  id: string;
  contest_id: string;
  started_at: string;
  submitted_at: string | null;
  score: number | null;
  is_late: boolean | null;
  elapsed_seconds: number | null;
  leave_count: number;
  question_order: string[] | null;
  choice_order: unknown;
};

/** 화면과 경로가 함께 쓰는 열 목록. 정답 열이 없다. */
const ATTEMPT_COLUMNS =
  'id, contest_id, started_at, submitted_at, score, is_late, elapsed_seconds, leave_count, question_order, choice_order';

/** 응시 자체(섞은 순서 포함). 채점이 쓴다. 화면에 그대로 내려보내지 않는다. */
export type AttemptRecord = {
  id: string;
  contestId: string;
  startedAt: Date;
  submittedAt: Date | null;
  leaveCount: number;
  questionOrder: string[];
  choiceOrder: number[][];
};

function toRecord(row: AttemptRow): AttemptRecord | null {
  const questionOrder = row.question_order ?? [];
  if (questionOrder.length === 0) return null;
  // `jsonb` 는 모양을 보장하지 않는다. 쓰기 전에 본다(shuffle.ts 머리말).
  if (!isChoiceOrder(row.choice_order, questionOrder.length)) return null;

  return {
    id: row.id,
    contestId: row.contest_id,
    startedAt: new Date(row.started_at),
    submittedAt: row.submitted_at ? new Date(row.submitted_at) : null,
    leaveCount: row.leave_count,
    questionOrder,
    choiceOrder: row.choice_order,
  };
}

/**
 * 그 대회의 **자기** 응시가 있는가 (공고 2.2절 4번).
 *
 * 있으면 아이디와 제출 여부를 돌려준다. 대회 화면이 이것으로 `start-attempt` 를 보일지
 * 「이어 풀기」를 보일지 고른다(공고 2.6.6항, DESIGN 9.6절).
 */
export async function findMyAttempt(
  contestId: string,
  userId: string,
): Promise<{ id: string; submitted: boolean } | null> {
  if (!isUuid(contestId)) return null;

  const { data, error } = await serverDb()
    .from('qz_attempts')
    .select('id, submitted_at')
    .eq('contest_id', contestId)
    .eq('player_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as { id: string; submitted_at: string | null };
  return { id: row.id, submitted: row.submitted_at !== null };
}

/** 응시 하나를 섞은 순서까지 읽는다. **자기 응시가 아니면 `null`.** 채점과 이탈 기록이 쓴다. */
export async function getAttemptRecord(
  attemptId: string,
  userId: string,
): Promise<AttemptRecord | null> {
  if (!isUuid(attemptId)) return null;

  const { data, error } = await serverDb()
    .from('qz_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .eq('player_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return toRecord(data as AttemptRow);
}

/**
 * 응시 화면이 받는 것 (DESIGN 9.3절).
 *
 * 대회 아이디로 찾는다 — 주소가 `/contests/[id]/attempt` 이고, 한 대회에 자기 응시는
 * 최대 하나다(`UNIQUE (contest_id, player_id)`).
 *
 * **제한 시간이 지나도 문항과 선택지를 비우지 않는다**(공고 2.2절 5번 12/04 보완,
 * 2.6.10항). 비우는 조건은 「제출했는가」 하나뿐이다.
 */
export async function getAttemptView(
  contestId: string,
  userId: string,
): Promise<AttemptView | null> {
  if (!isUuid(contestId)) return null;

  const db = serverDb();
  const { data, error } = await db
    .from('qz_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('contest_id', contestId)
    .eq('player_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as AttemptRow;
  const record = toRecord(row);
  if (!record) throw new Error('응시의 섞은 순서가 어긋났다');

  const base = {
    attemptId: record.id,
    contestId: record.contestId,
    startedAt: record.startedAt,
    submittedAt: record.submittedAt,
    score: row.score,
    isLate: row.is_late,
    elapsedSeconds: row.elapsed_seconds,
    leaveCount: record.leaveCount,
    questionCount: record.questionOrder.length,
  };

  // 제출한 응시는 양식을 그리지 않는다. 그래서 문항 조회조차 하지 않는다.
  if (record.submittedAt !== null) return { ...base, questions: [] };

  const { data: rows, error: questionError } = await db
    .from('qz_questions')
    // 정답을 고르지 않는다. 근거·기준·출처도 응시자에게 내려보내지 않는다(DESIGN 9.3절).
    .select('id, body, choices')
    .in('id', record.questionOrder);

  if (questionError) throw new Error(questionError.message);

  const byId = new Map<string, { body: string; choices: string[] }>();
  for (const raw of rows ?? []) {
    const q = raw as { id: string; body: string | null; choices: string[] | null };
    byId.set(q.id, { body: q.body ?? '', choices: q.choices ?? [] });
  }

  // **한 문항이라도 그릴 수 없으면 화면을 그리지 않는다.** 조용히 건너뛰면 문항 수가
  // 줄어든 화면이 나가고, 화면 위치와 `question_order` 의 자리가 어긋나 채점이 틀린다.
  // 시작한 뒤에는 문항을 지우거나 고칠 수 없으므로(트리거 T2·T3) 이 경우는 사고다.
  const questions: AttemptQuestion[] = record.questionOrder.map((questionId, index) => {
    const question = byId.get(questionId);
    if (!question || question.choices.length !== CHOICE_COUNT) {
      throw new Error('응시의 문항을 읽을 수 없다');
    }
    const choices = displayChoices(question.choices, record.choiceOrder[index]);
    if (!choices) throw new Error('응시의 선택지 순서가 어긋났다');
    return { displayIndex: index + 1, body: question.body, choices };
  });

  return { ...base, questions };
}

/* ------------------------------------------------------------------ *
 * 내 답안과 점수 (공고 2.3절 2번, 2.6.7항, DESIGN 10.3절)
 * ------------------------------------------------------------------ */

/**
 * 답안 한 줄.
 *
 * **공개 시각 전에는 `correctChoice` 가 `null` 이고, 서버 응답 자체에 정답이 없다.**
 * 화면에서 가리는 방식은 쓰지 않는다 — 가리면 값은 이미 브라우저에 가 있다
 * (공고 2.3절 1번, DESIGN 10.3절·설계 원칙 3).
 */
export type MyAnswerRow = {
  displayIndex: number;
  body: string;
  /** 내가 고른 선택지의 **글**. 고르지 않았으면 `null`. */
  myChoice: string | null;
  /** 내가 고른 선택지의 **화면 위치**(1~4). 고르지 않았으면 `null`. */
  myPosition: number | null;
  /** 정답 선택지의 **글**. 공개 시각 전에는 `null`. */
  correctChoice: string | null;
  /** 맞았는가. 공개 시각 전에는 `null` — 정오도 내려보내지 않는다(공고 2.6.7항). */
  correct: boolean | null;
};

export type MyAnswersView = {
  attemptId: string;
  contestId: string;
  contestTitle: string;
  score: number;
  questionCount: number;
  elapsedSeconds: number;
  isLate: boolean;
  submittedAt: Date;
  leaveCount: number;
  /** 정답 공개 시각 = 종료 시각 + 300초 (공고 2.3절 1번). */
  revealAt: Date;
  revealed: boolean;
  rows: MyAnswerRow[];
};

/**
 * 제출한 자기 응시의 답안과 점수.
 *
 * `null` 을 돌려주는 경우 — 아이디 모양이 틀렸다 / 그 응시가 없다 / **남의 응시다** /
 * 아직 제출하지 않았다. 넷을 **구별해 답하지 않는다**(DESIGN 8.2절 공통 규칙).
 * 소유 확인은 조회가 `.eq('player_id', userId)` 로 한다.
 *
 * 정답 열은 **공개 시각이 지난 뒤에만** 고른다. 이 파일에서 `correct_choice` 가 `select()`
 * 에 들어가는 자리는 여기 하나뿐이고, 그 자리에 시각 조건이 붙어 있다.
 */
export async function getMyAnswers(
  attemptId: string,
  userId: string,
  now: Date,
): Promise<MyAnswersView | null> {
  if (!isUuid(attemptId)) return null;

  const db = serverDb();
  const { data, error } = await db
    .from('qz_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .eq('player_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as AttemptRow;
  // 제출하지 않은 응시에는 답안이 없다. 없는 응시와 같은 답으로 둔다.
  if (row.submitted_at === null) return null;

  const record = toRecord(row);
  if (!record) throw new Error('응시의 섞은 순서가 어긋났다');

  const { data: contest, error: contestError } = await db
    .from('qz_contests')
    .select('id, title, ends_at')
    .eq('id', record.contestId)
    .maybeSingle();

  if (contestError) throw new Error(contestError.message);
  if (!contest) throw new Error('응시의 대회를 읽을 수 없다');

  const contestRow = contest as { id: string; title: string; ends_at: string };
  const reveal = revealAt(new Date(contestRow.ends_at));
  const revealed = now.getTime() >= reveal.getTime();

  // **정답 열은 공개 뒤에만 고른다.** 공개 전 조회에는 그 이름이 들어가지 않는다.
  const columns = revealed ? 'id, body, choices, correct_choice' : 'id, body, choices';
  const { data: questions, error: questionError } = await db
    .from('qz_questions')
    .select(columns)
    .in('id', record.questionOrder);

  if (questionError) throw new Error(questionError.message);

  type QRow = { id: string; body: string | null; choices: string[] | null; correct_choice?: number };
  const byId = new Map<string, QRow>();
  for (const raw of questions ?? []) {
    const q = raw as unknown as QRow;
    byId.set(q.id, q);
  }

  const { data: responses, error: responseError } = await db
    .from('qz_responses')
    .select('question_id, choice')
    .eq('attempt_id', record.id);

  if (responseError) throw new Error(responseError.message);

  const mine = new Map<string, number>();
  for (const raw of responses ?? []) {
    const r = raw as { question_id: string; choice: number };
    mine.set(r.question_id, r.choice);
  }

  const rows: MyAnswerRow[] = record.questionOrder.map((questionId, index) => {
    const question = byId.get(questionId);
    if (!question || (question.choices ?? []).length !== CHOICE_COUNT) {
      throw new Error('응시의 문항을 읽을 수 없다');
    }
    const choices = question.choices ?? [];
    const order = record.choiceOrder[index];

    const chosen = mine.get(questionId);
    const myChoice = chosen === undefined ? null : (choices[chosen - 1] ?? null);
    const myPosition = chosen === undefined ? null : displayPositionOf(order, chosen);

    const correctNumber = revealed ? question.correct_choice : undefined;
    const correctChoice =
      correctNumber === undefined ? null : (choices[correctNumber - 1] ?? null);

    return {
      displayIndex: index + 1,
      body: question.body ?? '',
      myChoice,
      myPosition,
      correctChoice,
      // 공개 전에는 정오도 만들지 않는다 (공고 2.6.7항).
      correct: correctNumber === undefined ? null : chosen === correctNumber,
    };
  });

  return {
    attemptId: record.id,
    contestId: record.contestId,
    contestTitle: contestRow.title,
    score: row.score ?? 0,
    questionCount: record.questionOrder.length,
    elapsedSeconds: row.elapsed_seconds ?? 0,
    isLate: row.is_late === true,
    submittedAt: record.submittedAt ?? new Date(row.submitted_at),
    leaveCount: record.leaveCount,
    revealAt: reveal,
    revealed,
    rows,
  };
}
