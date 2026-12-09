/**
 * 단위 시험 (TEST-PLAN H군, 공고 2장의 숫자와 경계).
 *
 * 돌리는 방법:  npm run test:unit
 *
 * **무엇을 돌리는가** — `lib/` 의 **실제 코드**다. `tsconfig.unit.json` 이 `lib/**` 를
 * CommonJS 로 `.unit/` 에 내보내고, 이 파일이 그것을 부른다. 코드를 베껴 적지 않으므로
 * 시험이 통과했다는 것은 그 코드가 통과했다는 뜻이다.
 *
 * `import 'server-only'` 는 브라우저 묶음에 섞이는 것을 막는 가드이고 계산에는 관여하지
 * 않는다. node 에서 그대로 부르면 그 가드가 예외를 던지므로, 아래에서 **빈 모듈로
 * 바꿔 둔다.** 바꾸는 것은 이 시험 과정뿐이고 앱 코드는 건드리지 않는다.
 */

const path = require('node:path');
const Module = require('node:module');

// ── `server-only` 를 빈 모듈로 바꾼다 ────────────────────────────────
const realResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === 'server-only') return path.join(__dirname, 'empty.cjs');
  return realResolve.call(this, request, ...rest);
};

const OUT = path.join(__dirname, '..', '.unit');
const rules = require(path.join(OUT, 'server', 'rules.js'));
const approval = require(path.join(OUT, 'server', 'approval.js'));
const dbErrors = require(path.join(OUT, 'server', 'db-errors.js'));
const form = require(path.join(OUT, 'server', 'form.js'));
const codes = require(path.join(OUT, 'result-codes.js'));
const shuffle = require(path.join(OUT, 'server', 'shuffle.js'));
const ranking = require(path.join(OUT, 'ranking.js'));
const aiDraft = require(path.join(OUT, 'ai-draft.js'));

let pass = 0;
let fail = 0;
const fails = [];

function group(name) {
  console.log('\n' + name);
}

function is(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass += 1;
  else {
    fail += 1;
    fails.push(name);
  }
  const shown = JSON.stringify(got);
  console.log(
    `  ${ok ? 'OK  ' : 'FAIL'} ${name} → ${shown}${ok ? '' : ' (기대 ' + JSON.stringify(want) + ')'}`,
  );
}

/* ================= H1 대회 길이 (공고 2.2-3) ================= */
group('H1 대회 길이 — 6분 이상 24시간 이하, 양쪽 끝 포함 (공고 2.2-3)');
{
  const s = new Date('2026-12-15T00:00:00Z');
  const plus = (ms) => new Date(s.getTime() + ms);
  is('5분 59초', rules.isContestLengthOk(s, plus(359_000)), false);
  is('정확히 6분', rules.isContestLengthOk(s, plus(360_000)), true);
  is('정확히 24시간', rules.isContestLengthOk(s, plus(86_400_000)), true);
  is('24시간 1초', rules.isContestLengthOk(s, plus(86_401_000)), false);
}

/* ================= H2 시작 시각 (공고 2.2-3) ================= */
group('H2 시작 시각 — 지금 이후여야 한다 (공고 2.2-3)');
{
  const now = new Date('2026-12-08T00:00:00Z');
  is('now', rules.isFutureStart(now, now), false);
  is('now - 1초', rules.isFutureStart(new Date(now.getTime() - 1000), now), false);
  is('now + 1초', rules.isFutureStart(new Date(now.getTime() + 1000), now), true);
  is('now + 1밀리초', rules.isFutureStart(new Date(now.getTime() + 1), now), true);
}

/* ================= H3 승인 문항 수 (공고 2.2-3) ================= */
group('H3 승인 문항 수 — 5개 이상 20개 이하 (공고 2.2-3)');
is('4개', rules.isApprovedCountOk(4), false);
is('5개', rules.isApprovedCountOk(5), true);
is('20개', rules.isApprovedCountOk(20), true);
is('21개', rules.isApprovedCountOk(21), false);

/* ================= H4 지각 판정 (공고 2.2-5) ================= */
group('H4 지각 판정 — 버리지 않은 경과를 300초와 견준다 (공고 2.2-5)');
{
  // **버린 초로 견주지 않는다** 〔2026-12-08 바로잡음〕. 그 전 판은 `isLate(버린 초)` 라서
  // 실제 300.7초 제출이 `Math.floor(300.7) = 300` 이라 정시로 접수됐다.
  // 두 날짜를 넘기므로 버린 값을 잘못 넘길 자리가 없다.
  const late = (ms) => rules.isLateAt(new Date(0), new Date(ms));

  is('299.9초 → 정시', late(299_900), false);
  is('정확히 300초 → 정시 (지각이 아니다)', late(300_000), false);
  is('300.001초 → 지각', late(300_001), true);
  is('300.7초 → 지각 (버린 초로 보면 300이라 정시로 새던 자리)', late(300_700), true);
  is('301초 → 지각', late(301_000), true);
  is('315초 → 지각 (채점 프로그램이 내는 때)', late(315_000), true);

  // 버림은 **표시와 순위**에만 쓴다. 같은 300.7초가 두 쓰임에서 다르게 보인다.
  is('300.7초의 걸린 시간은 300 (표시·순위용 버림)',
    rules.elapsedSeconds(new Date(0), new Date(300_700)), 300);
  is('그런데 지각이다 — 두 값이 서로 다른 일을 한다', late(300_700), true);

  // 경계 바로 아래·위를 1밀리초로 집는다.
  is('299.999초 → 정시', late(299_999), false);
  is('300.0초에서 1밀리초 더 → 지각', late(300_000 + 1), true);

  // 음수·0은 지각이 아니다(제출 시각이 시작 시각보다 앞설 수 없다 — CHECK 가 막는다).
  is('0초 → 정시', late(0), false);
}

/* ================= H5 걸린 시간 (공고 2.2-6) ================= */
group('H5 걸린 시간 — 초 단위 버림 (공고 2.2-6)');
is('300.9초', rules.elapsedSeconds(new Date(0), new Date(300_900)), 300);
is('0.999초', rules.elapsedSeconds(new Date(0), new Date(999)), 0);
is('정확히 300초', rules.elapsedSeconds(new Date(0), new Date(300_000)), 300);

/* ================= H6 정답 공개 시각 (공고 2.3-1) ================= */
group('H6 정답 공개 — 종료 시각 + 300초 (공고 2.3-1)');
is(
  'ends 10:00 → 10:05',
  rules.revealAt(new Date('2026-12-15T10:00:00Z')).toISOString(),
  '2026-12-15T10:05:00.000Z',
);
is('REVEAL_DELAY_SECONDS', rules.REVEAL_DELAY_SECONDS, 300);

/* ================= H7 최상급 표현 (공고 2.5-3) ================= */
group('H7 최상급 표현 — 본문과 선택지를 모두 본다 (공고 2.5-3, PRD FR-4.7)');
{
  const base = {
    body: '본문',
    choices: ['가', '나', '다', '라'],
    criterion: '',
    evidence: '근거',
    evidenceSource: '출처',
    sourceText: '근거',
  };
  for (const w of ['가장', '최초', '최고', '제일', '최대', '최소']) {
    is(`본문에 「${w}」 + 기준 없음`, approval.checkApproval({ ...base, body: `${w} 큰 것` }), 'criterion');
  }
  is(
    '선택지에만 「가장」 + 기준 없음',
    approval.checkApproval({ ...base, choices: ['가장 큼', '나', '다', '라'] }),
    'criterion',
  );
  is(
    '최상급 + 기준 있음',
    approval.checkApproval({ ...base, body: '가장 큰 것', criterion: '넓이 기준' }),
    null,
  );
  is('최상급 없음 + 기준 없음', approval.checkApproval(base), null);
}

/* ================= H8 근거 문장 (공고 2.5-3) ================= */
group('H8 근거 문장 — 자료 안에 그대로 있어야 한다 (공고 2.5-3)');
{
  const SRC = '세종대왕은 1443년에 훈민정음을 창제했다. 조선의 네 번째 임금이다.';
  const g = {
    body: '본문',
    choices: ['가', '나', '다', '라'],
    criterion: '',
    evidence: '세종대왕은 1443년에 훈민정음을 창제했다.',
    evidenceSource: '교과서',
    sourceText: SRC,
  };
  is('그대로 있음', approval.checkApproval(g), null);
  is('비었음', approval.checkApproval({ ...g, evidence: '' }), 'evidence-empty');
  is('공백뿐', approval.checkApproval({ ...g, evidence: ' \t\n ' }), 'evidence-empty');
  is('앞뒤 공백만 다름', approval.checkApproval({ ...g, evidence: '\t 세종대왕은 1443년에 훈민정음을 창제했다. \n' }), null);
  is('한 글자 다름', approval.checkApproval({ ...g, evidence: '세종대왕은 1444년에 훈민정음을 창제했다.' }), 'evidence-missing');
  is('부호 하나 다름', approval.checkApproval({ ...g, evidence: '세종대왕은 1443년에 훈민정음을 창제했다!' }), 'evidence-missing');
  is('자료가 비었음', approval.checkApproval({ ...g, sourceText: '' }), 'evidence-missing');
  is('출처가 비었음', approval.checkApproval({ ...g, evidenceSource: '' }), 'evidence-source');
  is('출처가 공백뿐', approval.checkApproval({ ...g, evidenceSource: '\u3000' }), 'evidence-source');
  // 자료를 바꿀 때 쓰는 같은 판정 (app/api/contests/[id]/source/route.ts)
  is('evidenceInSource 그대로 있음', approval.evidenceInSource('1443년', SRC), true);
  is('evidenceInSource 없음', approval.evidenceInSource('1444년', SRC), false);
  is('evidenceInSource 빈 근거', approval.evidenceInSource('   ', SRC), false);
}

/* ================= H9 선택지 상이 (공고 2.5-3) ================= */
group('H9 선택지 4개가 서로 달라야 한다 (공고 2.5-3)');
{
  const g = {
    body: '본문',
    criterion: '',
    evidence: '근거',
    evidenceSource: '출처',
    sourceText: '근거',
  };
  is('모두 다름', approval.checkApproval({ ...g, choices: ['가', '나', '다', '라'] }), null);
  is('2개가 같음', approval.checkApproval({ ...g, choices: ['가', '가', '다', '라'] }), 'choices');
  is('4개가 모두 같음', approval.checkApproval({ ...g, choices: ['가', '가', '가', '가'] }), 'choices');
  // 트리거 T5 는 count(DISTINCT c) <> 4 로 **절대 4개**를 센다. 서버도 같아야 한다.
  is('3개(모두 다름) — 트리거와 같이 거부', approval.checkApproval({ ...g, choices: ['가', '나', '다'] }), 'choices');
  is('5개(모두 다름) — 트리거와 같이 거부', approval.checkApproval({ ...g, choices: ['가', '나', '다', '라', '마'] }), 'choices');
  is('CHOICE_COUNT', rules.CHOICE_COUNT, 4);
}

/* ================= H11 한국 시각 (공고 2.6.10) ================= */
group('H11 한국 시각 해석 (공고 2.6.10)');
is(
  '2026-12-15T09:00',
  rules.parseKoreanDateTime('2026-12-15T09:00')?.toISOString(),
  '2026-12-15T00:00:00.000Z',
);
is(
  '2026-12-15T09:00:00+09:00',
  rules.parseKoreanDateTime('2026-12-15T09:00:00+09:00')?.toISOString(),
  '2026-12-15T00:00:00.000Z',
);
is(
  '2026-12-15T09:00:00Z (시간대가 붙어 오면 그대로)',
  rules.parseKoreanDateTime('2026-12-15T09:00:00Z')?.toISOString(),
  '2026-12-15T09:00:00.000Z',
);
is('모양이 틀림', rules.parseKoreanDateTime('2026년 12월 15일'), null);
is('빈 값', rules.parseKoreanDateTime('   '), null);
is('한국 시각으로 되돌리기', rules.toDateTimeLocalSeoul(new Date('2026-12-15T00:00:00Z')), '2026-12-15T09:00');
is('자정 넘김', rules.toDateTimeLocalSeoul(new Date('2026-12-15T15:30:00Z')), '2026-12-16T00:30');

/* ============ 대회 상태 (공고 2.2-3, 화면 표시) ============ */
group('대회 상태 경계 (공고 2.2-3)');
{
  const a = new Date('2026-12-15T00:00:00Z');
  const b = new Date('2026-12-15T01:00:00Z');
  is('시작 1초 전', rules.contestPhase(a, b, new Date(a.getTime() - 1000)), 'before');
  is('시작 그 순간', rules.contestPhase(a, b, a), 'open');
  is('종료 그 순간', rules.contestPhase(a, b, b), 'open');
  is('종료 1초 뒤', rules.contestPhase(a, b, new Date(b.getTime() + 1000)), 'ended');
}

/* ====== result 첫 낱말 규약 (공고 2.6.6) ====== */
group('result 표지의 첫 낱말 규약 (공고 2.6.6)');
{
  const RESERVED = ['제출', '지각', '막힘', '실패'];
  for (const [code, text] of Object.entries(codes.RESULT_TEXT)) {
    const startsWith = RESERVED.find((w) => text.startsWith(w));
    if (code.startsWith('blocked-')) is(`${code} 는 「막힘」으로 시작`, startsWith, '막힘');
    // 「실패」는 **AI 초안 실패에만** 쓴다(공고 2.6.6항, CLAUDE.md 2절). 그래서 코드 이름이
    // `failed-` 로 시작하는 것과 글이 「실패」로 시작하는 것이 **서로 맞물려야** 한다.
    else if (code.startsWith('failed-')) is(`${code} 는 「실패」로 시작`, startsWith, '실패');
    else is(`${code} 는 예약 낱말로 시작하지 않음`, startsWith, undefined);
    if (code.startsWith('failed-')) {
      is(`${code} 는 손으로 넣는 칸을 안내`, /칸/.test(text), true);
    }
  }
  is('모르는 코드는 글을 그대로 내보내지 않는다', codes.resultTextOf('<script>'), codes.UNKNOWN_RESULT);
  is('빈 값이면 아무 글도 없다', codes.resultTextOf(undefined), undefined);
  is('배열로 와도 첫 값만', codes.resultTextOf(['contest-created', 'x']), codes.RESULT_TEXT['contest-created']);
}

/* ====== H14 트리거 오류 글을 원인별로 가린다 (TEST-PLAN H14) ====== */
group('H14 트리거가 보낸 오류 글을 원인별로 가린다 — 규칙이 막은 것만 「막힘」');
is('T5 조건①', dbErrors.dbErrorCode('T5 조건①: 최상급 표현이 든 문항은'), 'blocked-approve-criterion');
// 〔2026-12-09 고침〕 T5 조건② 는 **서로 다른 두 가지**다. 그 전 판은 둘을 한 코드로
// 접어, 근거를 **비운** 문항이 「자료 안에 그대로 들어 있어야 합니다」로 보였다 —
// 틀린 원인을 가리키는 증거 화면이 된다(공고 3.3절 5번). 고치기 전 판은 커밋 `f392ab2`.
is('T5 조건② 빈 근거 → 빈 근거 글', dbErrors.dbErrorCode('T5 조건②: 근거 문장이 비어 있으면 승인할 수 없다 (공고 2.5절 3번)'), 'blocked-approve-evidence-empty');
is('T5 조건② 자료에 없음', dbErrors.dbErrorCode('T5 조건②: 근거 문장이 대회 자료에 그대로'), 'blocked-approve-evidence-missing');
is('T5 조건② 자료를 읽지 못함 → 규칙이 아니다', dbErrors.dbErrorCode('T5 조건②: 대회 자료를 읽을 수 없다 (contest_id=x)'), 'errored');
is('T5 조건③', dbErrors.dbErrorCode('T5 조건③: 근거의 출처가'), 'blocked-approve-evidence-source');
is('T5 조건④', dbErrors.dbErrorCode('T5 조건④: 선택지 4개가'), 'blocked-approve-choices');
is('T5 INSERT 거부', dbErrors.dbErrorCode('T5: 문항은 초안으로만 만들 수 있다'), 'errored');
is('T3', dbErrors.dbErrorCode('T3: 대회가 이미 시작했으므로'), 'blocked-started');
// 〔2026-12-09 더함〕 T3 에도 **규칙이 아닌 것**이 하나 있다. 그 전 판은 모든 `T3:` 를
// `blocked-started` 로 적어, 트리거가 대회를 읽지 못한 사고가 「막힘」으로 보였다.
is('T3 대회를 읽지 못함 → 규칙이 아니다',
  dbErrors.dbErrorCode('T3: 문항이 속한 대회를 읽을 수 없다 (contest_id=x). 통과시키지 않는다'), 'errored');
// 〔2026-12-09 더함〕 T1 두 가지. 그 전에는 대회 개최 경로가 **모든** INSERT 실패를
// `blocked-past-start` 로 적어, 길이 위반도 DB 사고도 「시작 시각」 탓으로 보였다.
is('T1 과거 시작 시각',
  dbErrors.dbErrorCode('T1: 대회 시작 시각은 지금 이후여야 한다 (공고 2.2절 3번). starts_at=x, now=y'), 'blocked-past-start');
is('T1 길이 범위 밖',
  dbErrors.dbErrorCode('T1: 대회 길이는 6분 이상 24시간 이하여야 한다 (공고 2.2절 3번). 길이=x'), 'blocked-length');
is('모르는 글 → errored', dbErrors.dbErrorCode('connection terminated unexpectedly'), 'errored');
is('빈 글 → errored', dbErrors.dbErrorCode(''), 'errored');
is('T2', dbErrors.dbErrorCode('T2: 이미 시작한 대회의 자료는'), 'blocked-started');
is('연결 실패', dbErrors.dbErrorCode('could not connect to server'), 'errored');
is('권한 오류', dbErrors.dbErrorCode('permission denied for table qz_questions'), 'errored');

/* ====== 양식에서 글을 꺼낼 때 (DESIGN 8.2 공통 규칙) ====== */
group('양식 값 읽기 — 글이 아니면 받지 않는다');
{
  const f = new FormData();
  f.append('a', '글');
  f.append('b', '  앞뒤 공백  ');
  f.append('c', new Blob(['x']), 'a.txt');
  is('글', form.formText(f, 'a'), '글');
  is('다듬지 않는다', form.formText(f, 'b'), '  앞뒤 공백  ');
  is('파일이면 null', form.formText(f, 'c'), null);
  is('칸이 없으면 빈 글', form.formText(f, 'zzz'), '');
  is('String(File) 이 들어가면 이 값이 된다(그래서 막는다)', String(f.get('c')), '[object File]');
}

/* ====== 정답 번호 받기 (공고 2.7.3) ====== */
group('정답 번호 — 1~4만 받는다 (공고 2.7.3)');
{
  // app/api/contests/[id]/questions/route.ts 와 같은 판정
  const parse = (v) => {
    const raw = String(v ?? '').trim();
    return /^[1-4]$/.test(raw) ? Number(raw) : null;
  };
  for (const [input, want] of [['1', 1], ['4', 4], ['  3 ', 3], ['0', null], ['5', null],
    ['01', null], ['1.0', null], ['+1', null], ['1e0', null], ['-1', null], ['', null],
    ['٣', null], ['１', null], ['1;DROP TABLE qz_questions', null]]) {
    is(JSON.stringify(input), parse(input), want);
  }
}


/* ====== H12 섞기와 되돌리기 (공고 2.2-7, 2.7.3) ====== */
group('H12 화면 위치 → 섞기 전 번호 (공고 2.7.3 「섞기 전 순서의 번호」)');
{
  // TEST-PLAN H12 의 보기: choice_order = [3, 1, 4, 2] 일 때 화면 2번째를 고르면 1번이다.
  const order = [3, 1, 4, 2];
  is('화면 1번 → 섞기 전 3번', shuffle.originalChoice(order, 1), 3);
  is('화면 2번 → 섞기 전 1번', shuffle.originalChoice(order, 2), 1);
  is('화면 3번 → 섞기 전 4번', shuffle.originalChoice(order, 3), 4);
  is('화면 4번 → 섞기 전 2번', shuffle.originalChoice(order, 4), 2);

  // 범위를 벗어난 위치와 모양이 어긋난 순서는 **고르지 않은 것이 아니라 틀린 입력**이다.
  is('0번은 없다', shuffle.originalChoice(order, 0), null);
  is('5번은 없다', shuffle.originalChoice(order, 5), null);
  is('-1번은 없다', shuffle.originalChoice(order, -1), null);
  is('소수 자리는 없다', shuffle.originalChoice(order, 1.5), null);
  is('NaN 은 없다', shuffle.originalChoice(order, Number.NaN), null);
  is('순서가 없으면 null', shuffle.originalChoice(null, 1), null);
  is('순서가 3칸이면 null', shuffle.originalChoice([1, 2, 3], 1), null);
  is('순서에 같은 번호가 있으면 null', shuffle.originalChoice([1, 1, 2, 3], 1), null);
  is('순서에 0이 있으면 null', shuffle.originalChoice([0, 1, 2, 3], 1), null);
  is('순서가 글이면 null', shuffle.originalChoice(['1', '2', '3', '4'], 1), null);
}

group('섞기 전 번호 → 화면 위치 (내 답안 화면이 쓴다, DESIGN 10.3절)');
{
  const order = [3, 1, 4, 2];
  is('섞기 전 3번 → 화면 1번', shuffle.displayPositionOf(order, 3), 1);
  is('섞기 전 1번 → 화면 2번', shuffle.displayPositionOf(order, 1), 2);
  is('섞기 전 4번 → 화면 3번', shuffle.displayPositionOf(order, 4), 3);
  is('섞기 전 2번 → 화면 4번', shuffle.displayPositionOf(order, 2), 4);
  is('없는 번호는 null', shuffle.displayPositionOf(order, 5), null);
  is('0은 null', shuffle.displayPositionOf(order, 0), null);
  is('소수는 null', shuffle.displayPositionOf(order, 1.5), null);
  is('순서가 어긋나면 null', shuffle.displayPositionOf([1, 1, 2, 3], 1), null);

  // **두 방향이 서로의 역이다.** 어긋나면 내 답안 화면이 응시자가 고르지 않은 자리를 가리킨다.
  let inverseOk = true;
  for (let trial = 0; trial < 300; trial += 1) {
    const o = shuffle.shuffled([1, 2, 3, 4]);
    for (let p = 1; p <= 4; p += 1) {
      const original = shuffle.originalChoice(o, p);
      if (shuffle.displayPositionOf(o, original) !== p) inverseOk = false;
    }
  }
  is('화면 위치 → 번호 → 화면 위치가 제자리로 온다 (300번)', inverseOk, true);
}

group('선택지 글을 화면 순서로 늘어놓는다 — 섞기 전 번호는 돌려주지 않는다');
{
  const order = [3, 1, 4, 2];
  const choices = ['가', '나', '다', '라'];
  is('글만 자리가 바뀐다', shuffle.displayChoices(choices, order), ['다', '가', '라', '나']);
  is('원본을 고치지 않는다', choices, ['가', '나', '다', '라']);
  is('선택지가 3개면 null', shuffle.displayChoices(['가', '나', '다'], order), null);
  is('순서가 어긋나면 null', shuffle.displayChoices(choices, [1, 2, 3]), null);

  // **왕복이 맞는가** — 화면 p번째에 보인 글은, p를 되돌린 번호의 글과 같아야 한다.
  // 이 둘이 어긋나면 사람이 고른 것과 다른 답이 채점된다.
  let roundTripOk = true;
  for (let trial = 0; trial < 200; trial += 1) {
    const o = shuffle.shuffled([1, 2, 3, 4]);
    const shown = shuffle.displayChoices(choices, o);
    for (let p = 1; p <= 4; p += 1) {
      const original = shuffle.originalChoice(o, p);
      if (shown[p - 1] !== choices[original - 1]) roundTripOk = false;
    }
  }
  is('화면 자리와 되돌린 번호가 늘 짝이 맞는다 (200번)', roundTripOk, true);
}

group('섞기 자체');
{
  // `pick(n) = n - 1` 이면 자기 자리와 바꾸므로 순서가 그대로다. 섞기 알고리즘의 축이 맞는지 본다.
  const same = shuffle.shuffled(['a', 'b', 'c', 'd'], (n) => n - 1);
  is('자기 자리와 바꾸면 그대로', same, ['a', 'b', 'c', 'd']);

  const items = ['a', 'b', 'c', 'd'];
  shuffle.shuffled(items);
  is('원본을 고치지 않는다', items, ['a', 'b', 'c', 'd']);

  // 몇 번을 섞어도 **잃거나 늘지 않는다.** 하나라도 빠지면 문항이 사라진다.
  let permutationOk = true;
  for (let trial = 0; trial < 500; trial += 1) {
    const got = shuffle.shuffled([1, 2, 3, 4, 5, 6, 7]);
    const sorted = got.slice().sort((x, y) => x - y);
    if (JSON.stringify(sorted) !== JSON.stringify([1, 2, 3, 4, 5, 6, 7])) permutationOk = false;
  }
  is('늘 같은 원소의 순열이다 (500번)', permutationOk, true);

  // 네 자리가 모두 나오는가. 한 자리에만 몰리면 섞은 것이 아니다.
  const seenFirst = new Set();
  for (let trial = 0; trial < 500; trial += 1) seenFirst.add(shuffle.shuffled([1, 2, 3, 4])[0]);
  is('첫 자리에 네 번호가 모두 나온다 (500번)', seenFirst.size, 4);

  is('positions(4)', shuffle.positions(4), [1, 2, 3, 4]);
  is('positions(0)', shuffle.positions(0), []);
}

group('문항마다 선택지 순서를 따로 만든다');
{
  const made = shuffle.newChoiceOrder(5);
  is('문항 수만큼 줄이 생긴다', made.length, 5);
  is('줄마다 1~4의 순열이다', made.every((row) => shuffle.isChoicePermutation(row)), true);
  is('문항이 0개면 빈 배열', shuffle.newChoiceOrder(0), []);

  // 모든 문항이 같은 순서가 되면 한 문항의 정답 자리를 알아낸 사람이 나머지도 알게 된다.
  let allSame = 0;
  for (let trial = 0; trial < 200; trial += 1) {
    const rows = shuffle.newChoiceOrder(5);
    if (new Set(rows.map((r) => r.join(''))).size === 1) allSame += 1;
  }
  is('200번 가운데 다섯 문항이 모두 같은 순서인 경우가 드물다', allSame < 20, true);
}

group('DB 에서 읽은 choice_order 의 모양을 쓰기 전에 본다');
{
  is('1~4의 순열', shuffle.isChoicePermutation([1, 2, 3, 4]), true);
  is('거꾸로도 순열', shuffle.isChoicePermutation([4, 3, 2, 1]), true);
  is('중복은 아니다', shuffle.isChoicePermutation([1, 1, 2, 3]), false);
  is('3칸은 아니다', shuffle.isChoicePermutation([1, 2, 3]), false);
  is('5칸은 아니다', shuffle.isChoicePermutation([1, 2, 3, 4, 5]), false);
  is('0은 아니다', shuffle.isChoicePermutation([0, 1, 2, 3]), false);
  is('소수는 아니다', shuffle.isChoicePermutation([1, 2, 3, 3.5]), false);
  is('글은 아니다', shuffle.isChoicePermutation(['1', 2, 3, 4]), false);
  is('배열이 아니면 아니다', shuffle.isChoicePermutation('1234'), false);
  is('null 은 아니다', shuffle.isChoicePermutation(null), false);

  is('문항 2개짜리', shuffle.isChoiceOrder([[1, 2, 3, 4], [4, 3, 2, 1]], 2), true);
  is('줄 수가 문항 수와 다르면 아니다', shuffle.isChoiceOrder([[1, 2, 3, 4]], 2), false);
  is('한 줄이라도 어긋나면 아니다', shuffle.isChoiceOrder([[1, 2, 3, 4], [1, 1, 2, 3]], 2), false);
  is('문항 0개면 빈 배열만', shuffle.isChoiceOrder([], 0), true);
  is('null 은 아니다', shuffle.isChoiceOrder(null, 1), false);
}

group('범위를 벗어난 자리는 조용히 넘기지 않고 터뜨린다');
{
  const threw = (fn) => {
    try {
      fn();
      return false;
    } catch {
      return true;
    }
  };
  is('정상 자리', shuffle.itemAt(['가', '나'], 1), '나');
  is('음수 자리는 예외', threw(() => shuffle.itemAt(['가'], -1)), true);
  is('넘는 자리는 예외', threw(() => shuffle.itemAt(['가'], 1)), true);
  is('소수 자리는 예외', threw(() => shuffle.itemAt(['가', '나'], 0.5)), true);
  is('빈 배열은 예외', threw(() => shuffle.itemAt([], 0)), true);
}

/* ====== 제출 결과의 글 (공고 2.6.6) ====== */
group('제출 결과의 첫 낱말 (공고 2.6.6) — 표가 아니라 DB 값에서 만든다');
{
  is('정상 제출은 「제출」로 시작', codes.submittedText(4, 5).startsWith('제출'), true);
  is('보기', codes.submittedText(4, 5), '제출: 5문항 중 4개 맞음');
  is('0점도 「제출」로 시작', codes.submittedText(0, 5).startsWith('제출'), true);
  is('만점도 「제출」로 시작', codes.submittedText(5, 5).startsWith('제출'), true);
  is('지각은 「지각」으로 시작', codes.lateText(315).startsWith('지각'), true);
  // 지각은 **막힌 것이 아니다.** 접수하고 0점으로 기록한다(공고 2.2절 5번).
  is('지각 글이 「막힘」으로 시작하지 않는다', codes.lateText(315).startsWith('막힘'), false);
  is('이미 낸 뒤의 두 번째 제출은 「막힘」', codes.RESULT_TEXT['blocked-already-submitted'], '막힘: 이미 냈음');
}

/* ====== 지각 경계가 제출 글과 맞물리는가 (공고 2.2-5) ====== */
group('지각 경계와 제출 글이 맞물린다 (공고 2.2-5)');
{
  // 정확히 300초는 지각이 아니므로 「제출」이고, 300초를 넘기면 「지각」이다.
  // 글에 적는 걸린 시간은 **버린 초**이고, 지각 판정은 **버리지 않은 경과**로 한다.
  const textFor = (ms, score, total) => {
    const started = new Date(0);
    const submitted = new Date(ms);
    return rules.isLateAt(started, submitted)
      ? codes.lateText(rules.elapsedSeconds(started, submitted))
      : codes.submittedText(score, total);
  };
  is('299.9초 → 제출', textFor(299_900, 5, 5).startsWith('제출'), true);
  is('300초 → 제출 (지각이 아니다)', textFor(300_000, 5, 5).startsWith('제출'), true);
  is('300.001초 → 지각', textFor(300_001, 5, 5).startsWith('지각'), true);
  is('300.7초 → 지각', textFor(300_700, 5, 5).startsWith('지각'), true);
  is('301초 → 지각', textFor(301_000, 5, 5).startsWith('지각'), true);
  is('315초 → 지각 (채점 프로그램의 정상 경로)', textFor(315_000, 5, 5).startsWith('지각'), true);
  // 300.7초의 글에는 **버린 초**가 적힌다 — 점수는 0이고 순위표에는 들어가지 않는다.
  is('300.7초 글의 초는 300', textFor(300_700, 5, 5), codes.lateText(300));
}


/* ====== H10 순위 매기기 (공고 2.3절 4번) ====== */
group('H10 순위 — 동점이면 걸린 시간, 둘 다 같으면 같은 순위 (공고 2.3-4)');
{
  const r = (rows) => ranking.ranked(rows).map((row) => `${row.rank}:${row.name}`);

  // TEST-PLAN H10 의 보기: 동점·동시간이 같은 순위이고 다음은 인원만큼 건너뛴다 (1, 1, 3).
  is(
    '동점·동시간 2명 → 1, 1, 3',
    r([
      { name: '가', score: 5, elapsed: 100 },
      { name: '나', score: 5, elapsed: 100 },
      { name: '다', score: 4, elapsed: 50 },
    ]),
    ['1:가', '1:나', '3:다'],
  );

  // dense_rank() 라면 1, 1, 2 가 된다. 그것이 아님을 못 박는다.
  is(
    '건너뛴다 — 1, 1, 2 가 아니다',
    ranking.ranked([
      { name: '가', score: 5, elapsed: 100 },
      { name: '나', score: 5, elapsed: 100 },
      { name: '다', score: 4, elapsed: 50 },
    ])[2].rank,
    3,
  );

  is(
    '3명이 같으면 다음은 4위',
    r([
      { name: '가', score: 5, elapsed: 10 },
      { name: '나', score: 5, elapsed: 10 },
      { name: '다', score: 5, elapsed: 10 },
      { name: '라', score: 5, elapsed: 11 },
    ]),
    ['1:가', '1:나', '1:다', '4:라'],
  );

  // 점수가 같으면 **걸린 시간이 짧은 쪽이 앞**이다.
  is(
    '동점이면 걸린 시간이 짧은 쪽이 앞',
    r([
      { name: '느림', score: 5, elapsed: 200 },
      { name: '빠름', score: 5, elapsed: 100 },
    ]),
    ['1:빠름', '2:느림'],
  );

  // 점수가 다르면 걸린 시간은 보지 않는다.
  is(
    '점수가 높은 쪽이 먼저 (시간이 길어도)',
    r([
      { name: '낮은점수', score: 1, elapsed: 1 },
      { name: '높은점수', score: 5, elapsed: 300 },
    ]),
    ['1:높은점수', '2:낮은점수'],
  );

  is('빈 순위표', ranking.ranked([]), []);
  is('한 명이면 1위', r([{ name: '혼자', score: 0, elapsed: 0 }]), ['1:혼자']);
  is(
    '0점끼리도 걸린 시간으로 가른다',
    r([
      { name: '늦음', score: 0, elapsed: 299 },
      { name: '이름', score: 0, elapsed: 5 },
    ]),
    ['1:이름', '2:늦음'],
  );

  // 같은 순위 안의 차례는 **이름**으로 정한다 — 들어온 순서에 따라 화면이 달라지지 않게.
  is(
    '같은 순위는 이름 순서로 선다',
    r([
      { name: '나중', score: 3, elapsed: 7 },
      { name: '가장먼저', score: 3, elapsed: 7 },
    ]),
    ['1:가장먼저', '1:나중'],
  );
  is(
    '들어온 순서를 뒤집어도 같은 결과',
    r([
      { name: '가장먼저', score: 3, elapsed: 7 },
      { name: '나중', score: 3, elapsed: 7 },
    ]),
    ['1:가장먼저', '1:나중'],
  );

  is('원본을 고치지 않는다', (() => {
    const rows = [
      { name: '가', score: 1, elapsed: 2 },
      { name: '나', score: 9, elapsed: 2 },
    ];
    ranking.ranked(rows);
    return rows.map((row) => row.name);
  })(), ['가', '나']);

  // 돌려주는 줄에 **이메일도 player_id 도 없다**(공고 2.3절 4번).
  is(
    '줄의 열이 rank·name·score·elapsed 넷뿐이다',
    Object.keys(ranking.ranked([{ name: '가', score: 1, elapsed: 2 }])[0]).sort(),
    ['elapsed', 'name', 'rank', 'score'],
  );

  // 순위가 **1부터 빠짐없이 올라가고** 줄 수를 넘지 않는다.
  let shapeOk = true;
  for (let trial = 0; trial < 200; trial += 1) {
    const rows = [];
    const n = 1 + (trial % 8);
    for (let i = 0; i < n; i += 1) {
      rows.push({ name: `이름${i}`, score: trial % 3, elapsed: (trial + i) % 4 });
    }
    const out = ranking.ranked(rows);
    if (out.length !== n) shapeOk = false;
    if (out[0].rank !== 1) shapeOk = false;
    for (let i = 0; i < out.length; i += 1) {
      if (out[i].rank < 1 || out[i].rank > n) shapeOk = false;
      if (i > 0 && out[i].rank < out[i - 1].rank) shapeOk = false;
      // 순위가 올라갔다면 **앞의 줄 수만큼** 올라가야 한다 (건너뛰기 규칙).
      if (i > 0 && out[i].rank !== out[i - 1].rank && out[i].rank !== i + 1) shapeOk = false;
    }
  }
  is('순위는 1부터 시작해 줄어들지 않고, 올라갈 때는 인원만큼 건너뛴다 (200번)', shapeOk, true);
}

/* ====== 순위표에 숫자만 들어가는가 (공고 2.6.8) ====== */
group('rank·score·elapsed 는 숫자다 (공고 2.6.8)');
{
  const row = ranking.ranked([{ name: '가', score: 3, elapsed: 125 }])[0];
  is('rank 가 숫자', typeof row.rank, 'number');
  is('score 가 숫자', typeof row.score, 'number');
  is('elapsed 가 숫자', typeof row.elapsed, 'number');
  // 「3점」·「3/5」 같은 글이 끼어들 자리가 없다 — 화면이 이 값을 그대로 쓴다.
  is('score 를 글로 바꾸면 단위가 붙지 않는다', String(row.score), '3');
  is('elapsed 를 글로 바꾸면 단위가 붙지 않는다', String(row.elapsed), '125');
}
/* ====== H13 AI 응답 검사 (공고 2.5절, 2.6.4항) ====== */
group('H13 AI 응답은 믿지 않는다 — 검사를 통과한 것만 초안이 된다 (공고 2.5절, DESIGN 12.4)');
{
  const ok = {
    body: '수도는 어디인가',
    choices: ['가', '나', '다', '라'],
    correct_choice: 2,
    criterion: '',
    evidence: '수도는 서울이다.',
    evidence_source: '교과서 12쪽',
  };
  const only = (over) => aiDraft.toDraft({ ...ok, ...over });

  // ── 통과하는 꼴 ─────────────────────────────────────────────
  is('바른 초안은 통과', only({}) !== null, true);
  is('정답 번호가 그대로 온다', only({}).correctChoice, 2);
  is('선택지 4개가 그대로 온다', only({}).choices, ['가', '나', '다', '라']);
  is('본문과 선택지의 앞뒤 공백을 뗀다', aiDraft.toDraft({
    ...ok, body: '  수도는 어디인가 ', choices: [' 가', '나 ', '다', '라'],
  }), {
    body: '수도는 어디인가', choices: ['가', '나', '다', '라'], correctChoice: 2,
    criterion: '', evidence: '수도는 서울이다.', evidenceSource: '교과서 12쪽',
  });
  // 모델이 `"2"` 로 돌려주는 일이 흔하다 — 숫자 글자도 받는다.
  is('정답 번호가 글자 "3" 이어도 받는다', only({ correct_choice: '3' }).correctChoice, 3);
  is('낙타 이름 correctChoice 도 받는다', aiDraft.toDraft({
    body: 'ㄱ', choices: ['가', '나', '다', '라'], correctChoice: 4,
  }).correctChoice, 4);
  is('두 이름이 함께 오면 밑줄 꼴이 이긴다 (지시가 요구하는 이름)',
    only({ correct_choice: 2, correctChoice: 4 }).correctChoice, 2);
  is('밑줄 꼴이 없을 때만 낙타 이름을 본다',
    only({ correct_choice: undefined, correctChoice: 4 }).correctChoice, 4);
  // 기준·근거·출처는 **저장을 막지 않는다.** 그것은 승인 경로가 본다(공고 2.5절 3번).
  is('근거가 비어도 저장은 된다 (승인에서 막는다)', only({ evidence: '' }) !== null, true);
  is('기준·출처가 아예 없어도 저장은 된다', aiDraft.toDraft({
    body: 'ㄱ', choices: ['가', '나', '다', '라'], correct_choice: 1,
  }), {
    body: 'ㄱ', choices: ['가', '나', '다', '라'], correctChoice: 1,
    criterion: '', evidence: '', evidenceSource: '',
  });

  // ── 막히는 꼴 ───────────────────────────────────────────────
  is('선택지가 3개면 버린다 (4지선다, 공고 2.2-1)', only({ choices: ['가', '나', '다'] }), null);
  is('선택지가 5개면 버린다', only({ choices: ['가', '나', '다', '라', '마'] }), null);
  is('빈 선택지가 있으면 버린다', only({ choices: ['가', '', '다', '라'] }), null);
  is('공백뿐인 선택지도 버린다', only({ choices: ['가', '  ', '다', '라'] }), null);
  is('선택지가 글이 아니면 버린다', only({ choices: ['가', 2, '다', '라'] }), null);
  is('선택지가 배열이 아니면 버린다', only({ choices: '가나다라' }), null);
  is('본문이 비면 버린다', only({ body: '   ' }), null);
  is('본문이 없으면 버린다', only({ body: undefined }), null);
  is('정답 번호 0 은 버린다', only({ correct_choice: 0 }), null);
  is('정답 번호 5 는 버린다 (1~4, 공고 2.7.3)', only({ correct_choice: 5 }), null);
  is('정답 번호 2.5 는 버린다', only({ correct_choice: 2.5 }), null);
  is('정답 번호가 없으면 버린다', only({ correct_choice: undefined }), null);
  is('정답 번호가 "둘" 이면 버린다', only({ correct_choice: '둘' }), null);
  is('초안이 글이면 버린다', aiDraft.toDraft('문항 5개'), null);
  is('초안이 null 이면 버린다', aiDraft.toDraft(null), null);
  is('초안이 배열이면 버린다', aiDraft.toDraft([ok]), null);
  // 모델이 승인 여부를 정하지 못한다 — `approved` 는 초안에 아예 없다(DESIGN 12.4 ②).
  is('모델이 보낸 approved 는 초안에 들어오지 않는다',
    Object.keys(only({ approved: true })).includes('approved'), false);
  is('모델이 보낸 id·contest_id 도 들어오지 않는다',
    Object.keys(only({ id: 'x', contest_id: 'y' })).sort(),
    ['body', 'choices', 'correctChoice', 'criterion', 'evidence', 'evidenceSource']);

  // ── JSON 꺼내기 ─────────────────────────────────────────────
  const wrapped = JSON.stringify({ questions: [ok] });
  is('그냥 JSON', aiDraft.readDrafts(wrapped).length, 1);
  is('코드 울타리를 떼고 읽는다', aiDraft.readDrafts('```json\n' + wrapped + '\n```').length, 1);
  is('앞뒤 군말이 붙어도 읽는다', aiDraft.readDrafts('네, 만들었습니다:\n' + wrapped + '\n감사합니다').length, 1);
  is('배열만 와도 읽는다', aiDraft.readDrafts(JSON.stringify([ok])).length, 1);
  is('questions 가 아닌 drafts·items 도 읽는다',
    aiDraft.readDrafts(JSON.stringify({ items: [ok] })).length, 1);
  is('JSON 이 아니면 빈 배열', aiDraft.readDrafts('초안을 만들 수 없습니다'), []);
  is('글이 아니면 빈 배열', aiDraft.readDrafts(null), []);
  is('빈 글이면 빈 배열', aiDraft.readDrafts('   '), []);
  is('questions 가 배열이 아니면 빈 배열',
    aiDraft.readDrafts(JSON.stringify({ questions: '없음' })), []);
  // **쓸 수 있는 것만 저장하고, 하나도 없을 때만 실패다**(DESIGN 16판).
  const mixed = JSON.stringify({ questions: [ok, { ...ok, choices: ['가'] }, { ...ok, body: '' }, ok] });
  is('넷 가운데 둘만 쓸 수 있으면 둘을 돌려준다', aiDraft.readDrafts(mixed).length, 2);
  // TEST-PLAN H13 은 **다섯** 가운데 둘을 적는다(기본 수가 5다). 그 문장을 그대로 받친다.
  const mixed5 = JSON.stringify({
    questions: [ok, { ...ok, choices: ['가'] }, { ...ok, body: '' }, { ...ok, correct_choice: 5 }, ok],
  });
  is('다섯 가운데 둘만 쓸 수 있으면 둘을 돌려준다 (TEST-PLAN H13)',
    aiDraft.readDrafts(mixed5).length, 2);
  is('하나도 쓸 수 없으면 빈 배열',
    aiDraft.readDrafts(JSON.stringify({ questions: [{ body: '' }, { choices: [] }] })), []);
  // 수가 모자란 것은 실패가 아니고, 많으면 앞에서 자른다.
  is('기본 수는 5 (공고 2.2-3 의 최소 승인 문항)', aiDraft.DRAFT_COUNT, 5);
  is('5개보다 많이 오면 5개만 쓴다',
    aiDraft.readDrafts(JSON.stringify({ questions: [ok, ok, ok, ok, ok, ok, ok] })).length, 5);
  is('2개만 와도 2개를 쓴다 (수가 모자란 것은 실패가 아니다)',
    aiDraft.readDrafts(JSON.stringify({ questions: [ok, ok] })).length, 2);

  // ── OpenRouter 응답 모양 ────────────────────────────────────
  is('choices[0].message.content 를 꺼낸다',
    aiDraft.readCompletion({ choices: [{ message: { content: '가' } }] }), '가');
  is('choices 가 비면 null', aiDraft.readCompletion({ choices: [] }), null);
  is('choices 가 없으면 null', aiDraft.readCompletion({ error: { message: '키가 틀렸다' } }), null);
  is('응답이 글이면 null', aiDraft.readCompletion('가'), null);
  is('응답이 null 이면 null', aiDraft.readCompletion(null), null);
  is('content 가 글이 아니면 null',
    aiDraft.readCompletion({ choices: [{ message: { content: { text: '가' } } }] }), null);

  // ── 자료 다듬기 ─────────────────────────────────────────────
  is('자료의 앞뒤 공백을 뗀다', aiDraft.prepareSource('  자료  '), { text: '자료', truncated: false });
  is('빈 자료는 빈 글', aiDraft.prepareSource('   '), { text: '', truncated: false });
  const long = 'ㄱ'.repeat(aiDraft.SOURCE_MAX_CHARS + 10);
  is('상한을 넘으면 자르고 알린다', aiDraft.prepareSource(long).truncated, true);
  is('자른 길이는 상한과 같다', aiDraft.prepareSource(long).text.length, aiDraft.SOURCE_MAX_CHARS);
  is('상한과 꼭 같으면 자르지 않는다',
    aiDraft.prepareSource('ㄱ'.repeat(aiDraft.SOURCE_MAX_CHARS)).truncated, false);

  // ── 프롬프트 ────────────────────────────────────────────────
  const messages = aiDraft.buildMessages('자료 내용', 5);
  is('지시와 자료를 따로 보낸다', messages.map((m) => m.role), ['system', 'user']);
  is('자료는 사용자 몫에만 들어간다', messages[1].content.includes('자료 내용'), true);
  is('지시에는 자료가 섞이지 않는다', messages[0].content.includes('자료 내용'), false);
  // 자료를 **데이터로만** 쓰라고 못 박는다. 다만 본래의 방어는 위의 형식 검사다.
  is('자료 안의 지시를 따르지 말라고 적는다', messages[0].content.includes('따르지 않는다'), true);
  is('4지선다를 적는다', messages[0].content.includes('정확히 4개'), true);
  is('근거는 자료에서 그대로 따오라고 적는다', messages[0].content.includes('그대로 따온'), true);
}

console.log(`\n===== 통과 ${pass} · 실패 ${fail} =====`);
if (fail) {
  console.log('실패한 것: ' + fails.join(' / '));
  process.exit(1);
}
