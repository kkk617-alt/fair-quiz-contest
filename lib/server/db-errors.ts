import 'server-only';

import type { ResultCode } from '@/lib/result-codes';

/**
 * DB 가 돌려준 오류 글을 `result` 코드로 옮긴다.
 *
 * 서버 코드가 먼저 같은 것을 보므로 트리거가 막는 일은 **원래 없어야 한다.** 그래도
 * 막혔다면 ⓐ 서버 판정과 트리거 판정이 어긋났거나 ⓑ 그 사이에 때가 바뀐 것이다. 둘을
 * 뭉쳐 「근거 문장이 없다」로 적으면 **틀린 원인을 가리키는 증거 화면**이 된다
 * (공고 3.3절 5번). 그래서 트리거가 글 앞에 적어 둔 번호로 가른다.
 *
 * 어느 것도 아니면 `errored` 다 — 규칙이 막은 것이 아니므로 「막힘」으로 적지 않는다
 * (공고 2.6.6항).
 */
export function dbErrorCode(message: string): ResultCode {
  // T5 조건② 안에는 **규칙이 아닌 것**도 하나 있다 — 트리거가 대회 자료를 읽지 못한 경우다
  // (권한·RLS 사고). 그것을 「근거 문장이 없다」로 적으면 원인을 잘못 가리킨다.
  if (message.includes('대회 자료를 읽을 수 없다')) return 'errored';
  // T3 에도 **규칙이 아닌 것**이 하나 있다 — 트리거가 문항의 대회를 읽지 못한 경우다.
  // 아래 `T3:` 가지에 먼저 걸리면 「막힘: 시작한 대회는 …」이 되어 원인을 잘못 가리킨다.
  // 〔2026-12-09 더함 — 위 T5 의 같은 경우만 가려 두고 T3 를 빠뜨렸다〕
  if (message.includes('문항이 속한 대회를 읽을 수 없다')) return 'errored';
  if (message.includes('T5 조건①')) return 'blocked-approve-criterion';
  // T5 조건② 는 **서로 다른 두 가지**다 — 「비어 있다」와 「자료에 그대로 없다」.
  // 뭉치면 근거를 **비운** 문항이 「자료 안에 그대로 들어 있어야 합니다」로 보여, 이 파일
  // 머리말이 경계한 바로 그 「틀린 원인을 가리키는 증거 화면」이 된다(공고 3.3절 5번).
  // 〔2026-12-09 가름 — `blocked-approve-evidence-empty` 는 이미 있었는데 쓰이지 않았다〕
  if (message.includes('T5 조건②') && message.includes('비어 있으면'))
    return 'blocked-approve-evidence-empty';
  if (message.includes('T5 조건②')) return 'blocked-approve-evidence-missing';
  if (message.includes('T5 조건③')) return 'blocked-approve-evidence-source';
  if (message.includes('T5 조건④')) return 'blocked-approve-choices';
  // T2·T3 는 때를 막는다 — 요청을 받은 뒤 시작 시각이 지난 경우가 여기로 온다.
  if (message.includes('T2:') || message.includes('T3:')) return 'blocked-started';
  // T1 은 대회 개최를 막는다. 두 가지를 가른다 — 과거 시작 시각과 길이 범위 밖.
  // 〔2026-12-09 더함 — 그 전에는 대회 개최 경로가 **모든** INSERT 실패를
  // `blocked-past-start` 로 적어, 길이 위반도 DB 사고도 「시작 시각」 탓으로 보였다〕
  if (message.includes('T1: 대회 시작 시각')) return 'blocked-past-start';
  if (message.includes('T1: 대회 길이')) return 'blocked-length';
  return 'errored';
}
