import 'server-only';

import { randomInt } from 'node:crypto';

import { CHOICE_COUNT } from './rules';

/**
 * 섞기 (공고 2.2절 7번, DESIGN 9.2절 8번).
 *
 * **섞은 결과를 응시 행에 저장한다.** seed 로 다시 섞지 않는다 — 섞기 함수를 한 번만
 * 고쳐도 이미 시작한 응시의 순서가 달라지고, 그것은 공고 2.2절 4번(「새로 고쳐도 같은
 * 응시를 이어 푼다」)과 2.2절 7번을 깨뜨린다(DESIGN 9.2절).
 *
 * 저장 모양
 * - `question_order` — `uuid[]`. 승인 문항 아이디를 섞은 배열. 화면의 n번째 문항은
 *   `question_order[n - 1]` 이다.
 * - `choice_order` — `jsonb`. 문항마다 `[1,2,3,4]` 를 섞은 배열이 하나씩, **문항과 같은
 *   순서로** 들어간다. 화면의 p번째 선택지는 **섞기 전** `choice_order[n - 1][p - 1]` 번이다.
 *
 * 브라우저에는 `choice_order` 도, 섞기 전 번호도 내려보내지 않는다(DESIGN 9.3절).
 * 브라우저가 보내는 것은 **화면 위치**뿐이고, 섞기 전 번호로 되돌리는 일은
 * `originalChoice()` 가 서버에서만 한다.
 */

/** `[0, maxExclusive)` 의 정수를 고른다. 기본값은 암호학적 난수다. */
export type Pick = (maxExclusive: number) => number;

const cryptoPick: Pick = (maxExclusive) => randomInt(maxExclusive);

/**
 * 자리로 꺼낸다. 범위를 벗어나면 **예외**다.
 *
 * `tsconfig` 의 `noUncheckedIndexedAccess` 가 켜져 있어 `items[i]` 의 타입은 `T | undefined`
 * 다. 그 `undefined` 를 `??` 로 메우면 **범위를 벗어난 읽기가 조용히 기본값으로 바뀐다** —
 * 섞기에서 그러면 선택지 자리가 어긋나고 채점이 틀린다. 메우지 않고 터뜨린다.
 */
export function itemAt<T>(items: readonly T[], index: number): T {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) {
    throw new RangeError(`범위를 벗어난 자리: ${index}`);
  }
  return items[index] as T;
}

/**
 * Fisher–Yates. 원본을 고치지 않고 새 배열을 돌려준다.
 *
 * `Array.prototype.sort(() => Math.random() - 0.5)` 를 쓰지 않는다 — 그 방식은 고르게
 * 섞이지 않고, 엔진의 정렬 구현에 따라 결과가 달라진다.
 */
export function shuffled<T>(items: readonly T[], pick: Pick = cryptoPick): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = pick(i + 1);
    const swap = itemAt(out, i);
    out[i] = itemAt(out, j);
    out[j] = swap;
  }
  return out;
}

/** `[1, 2, …, count]`. */
export function positions(count: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= count; n += 1) out.push(n);
  return out;
}

/**
 * 문항 수만큼 선택지 순서를 만든다. 각 줄은 `[1,2,3,4]` 의 순열이다.
 *
 * 문항마다 **따로** 섞는다. 한 순열을 모든 문항에 돌려 쓰면 한 문항의 정답 자리를 알아낸
 * 사람이 나머지 문항의 자리까지 알게 된다.
 */
export function newChoiceOrder(questionCount: number, pick: Pick = cryptoPick): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < questionCount; i += 1) {
    out.push(shuffled(positions(CHOICE_COUNT), pick));
  }
  return out;
}

/** `[1..CHOICE_COUNT]` 의 순열인가. DB 에서 읽은 값을 쓰기 전에 본다. */
export function isChoicePermutation(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== CHOICE_COUNT) return false;
  const seen = new Set<number>();
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item)) return false;
    if (item < 1 || item > CHOICE_COUNT) return false;
    if (seen.has(item)) return false;
    seen.add(item);
  }
  return true;
}

/**
 * `choice_order` 전체가 쓸 만한 모양인가. 문항 수와 줄 수가 같아야 한다.
 *
 * DB 의 `jsonb` 는 모양을 보장하지 않으므로, 읽은 값을 **쓰기 전에** 본다. 어긋나면
 * 화면을 그리지 않고 막는다 — 잘못된 자리로 채점하는 쪽이 더 나쁘다.
 */
export function isChoiceOrder(value: unknown, questionCount: number): value is number[][] {
  if (!Array.isArray(value) || value.length !== questionCount) return false;
  return value.every((row) => isChoicePermutation(row));
}

/**
 * 화면 위치 → **섞기 전** 번호 (공고 2.7.3항 「섞기 전 순서의 번호」).
 *
 * 위치가 `1..CHOICE_COUNT` 밖이거나 순서 배열이 어긋나면 `null` 이다. 호출한 쪽은
 * `null` 을 **답을 고르지 않은 것으로 여기지 않고** 잘못된 입력으로 막아야 한다.
 */
export function originalChoice(order: unknown, displayPosition: number): number | null {
  if (!isChoicePermutation(order)) return null;
  if (!Number.isInteger(displayPosition)) return null;
  if (displayPosition < 1 || displayPosition > CHOICE_COUNT) return null;
  return itemAt(order, displayPosition - 1);
}

/**
 * **섞기 전** 번호 → 화면 위치. `originalChoice()` 의 반대 방향이다.
 *
 * 내 답안 화면이 쓴다 — `qz_responses.choice` 에는 섞기 전 번호가 들어 있는데, 응시자가
 * 본 것은 화면 위치이므로 그 사람이 본 자리로 되돌려 보여 준다(DESIGN 10.3절).
 * 번호가 `1..CHOICE_COUNT` 밖이거나 순서 배열이 어긋나면 `null` 이다.
 */
export function displayPositionOf(order: unknown, originalNumber: number): number | null {
  if (!isChoicePermutation(order)) return null;
  if (!Number.isInteger(originalNumber)) return null;
  const at = order.indexOf(originalNumber);
  return at < 0 ? null : at + 1;
}

/**
 * 선택지 글을 화면 순서로 늘어놓는다. 섞기 전 번호는 돌려주지 않는다.
 *
 * 돌려주는 것은 글뿐이다. 그래서 응시 화면 응답에 섞기 전 번호가 한 번도 실리지 않는다
 * (DESIGN 9.3절, PLAN M6 완료 조건 ⑥).
 */
export function displayChoices(choices: readonly string[], order: unknown): string[] | null {
  if (!isChoicePermutation(order)) return null;
  if (choices.length !== CHOICE_COUNT) return null;
  return order.map((original) => itemAt(choices, original - 1));
}
