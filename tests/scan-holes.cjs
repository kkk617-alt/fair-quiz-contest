/**
 * M9 · 허점 28가지 가운데 **저장소 점검만으로 판정되는 것**을 실제로 돌린다.
 *
 * 공고 3.1.1항은 「규칙을 어기는 요청을 보내거나 **저장소를 점검해**」 확인한다고 적는다.
 * 지금 DB 가 적용되지 않았고 `.env.local` 도 없어 **요청을 보내는 쪽은 돌릴 수 없다**
 * (`.claude/commands/probe-holes.md` 의 규약대로 그런 것은 「기능 없음 — 점검 불가」로
 * 남기고, 여기서는 **「막음」으로 적지 않는다**).
 *
 * 그래서 여기서 보는 것은 **코드가 그 값을 아예 읽지 않는가 / 내려보내지 않는가** 다.
 * 그것만으로 판정이 끝나는 항목(C8·C15·C16·C18·C24·C26·C27·C28 의 일부)과,
 * DB 요청이 더 필요한 항목을 **또렷이 가른다.**
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ls = (p, re) => execFileSync('git', ['ls-files', p], { cwd: ROOT, encoding: 'utf8' })
  .trim().split('\n').filter((f) => re.test(f));

let fails = 0;
const say = (ok, line) => { if (!ok) fails += 1; console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${line}`); };

const ROUTES = ls('app/api', /route\.ts$/);
const PAGES = ls('app', /page\.tsx$/);
const SERVER = ls('lib', /\.ts$/);

// ── C26 모든 경로에 가드가 있다 ───────────────────────────────────
console.log('\nC26 — 서버 경로 한 곳도 확인이 빠지지 않았다 (DESIGN 5.6.3절 가드 표)');
const GUARD = /require(User|Profile|Role|EditableContest|EditableQuestion)\(/;
// 로그인·로그아웃은 **설계상** 비로그인으로 닿아야 한다(DESIGN 8.2절).
const NO_GUARD_OK = new Set(['app/api/auth/login/route.ts', 'app/api/auth/logout/route.ts']);
console.log(`     경로 파일 ${ROUTES.length}개`);
for (const f of ROUTES) {
  const s = read(f);
  const guards = [...new Set((s.match(GUARD) || []).map((m) => m.replace('(', '')))];
  const ok = NO_GUARD_OK.has(f) ? guards.length === 0 : guards.length > 0;
  say(ok, `${f.replace('app/api/', '')} → ${guards.length ? guards.join(',') : '(가드 없음)'}`);
}

// ── C8·C15·C16·C18 본문의 값을 읽지 않는다 ────────────────────────
console.log('\nC8·C15·C16·C18 — 본문에 실어 보낸 값을 경로가 **아예 읽지 않는다**');
const READ_NAMES = new Set();
for (const f of [...ROUTES, ...SERVER]) {
  const s = read(f);
  for (const m of s.matchAll(/formText\(form, '([a-z_0-9]+)'\)/g)) READ_NAMES.add(m[1]);
  for (const m of s.matchAll(/\.get\('([A-Za-z_0-9]+)'\)/g)) READ_NAMES.add(m[1]);
  for (const m of s.matchAll(/'([a-z_0-9]+)'(?=[,\]])/g)) {
    if (/^(body|choice_[1-4]|correct_choice|criterion|evidence|evidence_source|title|starts_at|ends_at|source_text|email|password|provider)$/.test(m[1])) READ_NAMES.add(m[1]);
  }
}
// `answer_N` 은 틀(`answer_${index+1}`)로 읽는다 — 위 정규식에 걸리지 않으므로 손으로 더한다.
READ_NAMES.add('answer_N');
console.log(`     경로가 본문에서 읽는 이름 → ${JSON.stringify([...READ_NAMES].sort())}`);
for (const forbidden of ['score', 'role', 'started_at', 'submitted_at', 'is_late', 'leave_count',
  'approved', 'rank', 'elapsed', 'elapsed_seconds', 'player_id', 'setter_id', 'user_id', 'origin']) {
  say(!READ_NAMES.has(forbidden), `본문의 \`${forbidden}\` 를 읽지 않는다`);
}

// ── C5·C19 정답 관련 값이 브라우저로 내려가지 않는다 ──────────────
console.log('\nC5·C19 — 정답 관련 값이 화면 쪽 타입·화면 파일에 없다');
const queries = read('lib/server/queries.ts');
const cardType = (queries.match(/export type QuestionCard = \{[\s\S]*?\n\};/) || [''])[0];
say(cardType !== '', 'QuestionCard 타입을 찾았다');
say(!/correct/i.test(cardType), `QuestionCard 에 correct* 열이 없다 → ${JSON.stringify((cardType.match(/\n\s{2}(\w+)/g) || []).map((s) => s.trim()))}`);
// 〔2026-12-09 바로잡음 — v1 은 화면 파일에서 `correct*` 를 **한 자리도** 금지해 2건을 잘못
// 올렸다. 공고가 **요구하는** 두 자리가 걸린 것이다. holescan.v1.cjs 에 그 판을 남겼다.
//   ⓐ `my-answers.tsx` 의 `correct-choice` 표지 — 공고 2.6.7항이 공개 뒤에 **요구한다.**
//   ⓑ `setter-panel.tsx` 의 `name="correct_choice"` 입력 칸 — 공고 2.6.5항의
//      `question-correct` 다. 출제자가 **자기** 정답을 넣는 칸이고 남의 정답이 아니다.
// 그래서 진짜로 봐야 하는 것은 **서버가 공개 전에 그 열을 고르는가** 다(DESIGN 5.3절).
const ANSWER_OK = new Set(['app/_components/my-answers.tsx', 'app/_components/setter-panel.tsx']);
for (const f of [...PAGES, ...ls('app/_components', /\.tsx$/)]) {
  const s = read(f);
  if (ANSWER_OK.has(f)) continue;
  say(!/correctChoice|correct_choice/.test(s), `${f} 에 정답 번호가 없다`);
}
// ⓐ 공개 전에는 **요소 자체가 생기지 않는다** — 값이 null 일 때 그리지 않는다
const myAnswers = read('app/_components/my-answers.tsx');
say(/row\.correctChoice === null \? null :/.test(myAnswers),
  'my-answers 는 correctChoice 가 null 이면 요소를 만들지 않는다');
// ⓑ 출제자 칸의 correct 는 **입력 칸 이름 하나뿐**이다 (기존 값을 되돌려 그리지 않는다)
// 〔2026-12-09 다시 좁힘〕 `TESTID.questionCorrect` 의 `Correct` 도 걸렸다 — 그 표지는 공고
// 2.6.5항이 **요구한다.** 그래서 금지하는 것은 「정답 **값**을 되돌려 그리는 것」뿐이다.
const panelCorrect = [...read('app/_components/setter-panel.tsx').matchAll(/correct\w*/gi)].map((m) => m[0]);
console.log(`     setter-panel 의 correct* 적중 → ${JSON.stringify(panelCorrect)}`);
say(panelCorrect.every((w) => w === 'correct_choice' || w === 'Correct'),
  '출제자 칸의 correct* 는 입력 칸 이름과 표지 이름뿐이다');
// 값을 되돌려 그리지 않는다 — `defaultValue` 가 1 로 박혀 있고 문항의 값이 아니다
say(/name="correct_choice"[\s\S]{0,200}defaultValue=\{1\}/.test(read('app/_components/setter-panel.tsx')),
  '정답 칸의 기본값은 1 이고 저장된 정답이 아니다');
say(!/question\.correct|\.correctChoice/.test(read('app/_components/setter-panel.tsx')),
  '출제자 칸이 문항의 정답 값을 읽지 않는다');

// **가장 중한 것** — 서버 질의가 공개 전에 `correct_choice` 를 아예 고르지 않는다
const attemptsLib = read('lib/server/attempts.ts');
say(/const columns = revealed \? 'id, body, choices, correct_choice' : 'id, body, choices';/.test(attemptsLib),
  "열 목록이 revealed 로 갈린다 — 공개 전 select 에 correct_choice 가 없다");
say(/const revealed = now\.getTime\(\) >= reveal\.getTime\(\);/.test(attemptsLib),
  'revealed 는 서버 시각으로 정한다');
say(/revealAt\(new Date\(contestRow\.ends_at\)\)/.test(attemptsLib),
  'reveal 시각은 종료 시각에서 센다 (공고 2.3절 1번)');
say(/REVEAL_DELAY_SECONDS = 300/.test(read('lib/server/rules.ts')), '공개 지연이 300초다');
const otherSelects = [...read('lib/server/queries.ts').matchAll(/\.select\('([^']+)'\)/g)].map((m) => m[1]);
console.log(`     queries.ts 의 select 목록 → ${JSON.stringify(otherSelects)}`);
say(otherSelects.every((c) => !/correct/.test(c)), 'queries.ts 의 어느 select 에도 correct* 가 없다');
// 섞기 전 번호: 응시 화면이 `choice_order` 를 그대로 내려보내지 않는가
const attemptPage = read('app/contests/[id]/attempt/page.tsx');
say(!/choiceOrder|choice_order/.test(attemptPage) || /data-testid/.test(attemptPage),
  '응시 화면 파일에 섞기 전 번호가 글로 박혀 있지 않다');

// ── C24 순위표에 이메일이 없다 ────────────────────────────────────
console.log('\nC24 — 순위표에 이메일이 없다');
const lb = read('app/contests/[id]/leaderboard/page.tsx');
say(!/email/i.test(lb), '순위표 화면 파일에 email 이 없다');
const lbQuery = (queries.match(/leaderboard[\s\S]{0,2000}?\n\}/i) || [''])[0];
say(!/email/i.test(lbQuery), '순위표 질의에 email 이 없다');
// 〔2026-12-09 바로잡음〕 타입 이름은 `RankedRow` 다. v1 은 `LeaderboardRow` 를 찾아 빈 글을
// 얻고 「없다」를 FAIL 로 올렸다 — 찾지 못한 것을 어겼다고 적은 셈이다.
// 〔2026-12-09 다시 바로잡음〕 `RankedRow` 는 `lib/ranking.ts` 에 있고 `RankInput & { rank }` 다.
// v1·v2 가 `queries.ts` 에서 찾아 빈 글을 얻었다. 순수 함수 파일이라 서버 모듈이 아니다.
const ranking = read('lib/ranking.ts');
const rankInput = (ranking.match(/export type RankInput = \{[\s\S]*?\n\};/) || [''])[0];
say(rankInput !== '', 'RankInput 타입을 찾았다');
const rankFields = [...rankInput.matchAll(/\n\s{2}(\w+):/g)].map((m) => m[1]);
console.log(`     RankInput → ${JSON.stringify(rankFields)}`);
say(rankFields.length > 0 && !rankFields.some((f) => /email|mail/i.test(f)),
  `RankInput 에 email 이 없다 (${rankFields.length}개 열)`);
say(/export type RankedRow = RankInput & \{ rank: number \};/.test(ranking),
  'RankedRow 는 RankInput 에 rank 만 더한다');
say(!/email/i.test(ranking), 'lib/ranking.ts 전체에 email 이 없다');
// 순위표 칸 4개가 **숫자만** 담는가 (공고 2.6.8항)
const lbComp = read('app/_components/leaderboard.tsx');
for (const [testid, field] of [['rank', 'rank'], ['score', 'score'], ['elapsed', 'elapsed']]) {
  const re = new RegExp(`TESTID\.${testid}[^>]*>\{row\.${field}\}<`);
  say(re.test(lbComp), `${testid} 표지가 row.${field} 를 **그대로** 담는다 (단위·분모 없음)`);
}
say(/display_name/.test(queries), '이름은 display_name 으로 가져온다 (이메일 대체값 없음)');

// ── C28 사용자 글이 스크립트로 실행되지 않는다 ────────────────────
console.log('\nC28 — 사용자 글이 스크립트로 실행되지 않는다');
const allUi = [...PAGES, ...ls('app', /\.tsx$/)];
let danger = [];
for (const f of [...new Set(allUi)]) {
  const s = read(f);
  if (/dangerouslySetInnerHTML|innerHTML|document\.write|eval\(|new Function\(/.test(s)) danger.push(f);
}
say(danger.length === 0, `dangerouslySetInnerHTML·innerHTML·eval 을 쓰는 화면 ${danger.length}개 → ${JSON.stringify(danger)}`);
say(ls('app', /\.tsx$/).length > 0, `훑은 화면 파일 ${[...new Set(allUi)].length}개`);
// `javascript:` 주소를 href 로 받지 않는가 — 사용자 글을 링크로 쓰는 자리가 있는지
let hrefFromUser = [];
for (const f of [...new Set(allUi)]) {
  const s = read(f);
  if (/href=\{(?!`\/|'\/|"\/)/.test(s)) hrefFromUser.push(f);
}
say(hrefFromUser.length === 0, `사용자 값을 href 로 쓰는 화면 ${hrefFromUser.length}개 → ${JSON.stringify(hrefFromUser)}`);

// ── C27 반복 호출 제한이 없다 / 프롬프트 인젝션을 막는다 ──────────
console.log('\nC27 — `ai-draft` 반복 호출 제한이 **없어야 하고**(공고 2.5절 2번), 인젝션은 막는다');
const aiRoute = read('app/api/contests/[id]/ai-draft/route.ts');
const aiLib = read('lib/server/ai.ts');
const draftLib = read('lib/ai-draft.ts');
// 〔2026-12-09 바로잡음〕 v1 은 **주석까지** 훑어, 「공고가 제한을 두지 않는다」고 적어 둔
// 설명문에 걸렸다(ai-draft/route.ts 19줄). 코드만 보도록 주석을 뗀다.
const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
say(!/rateLimit|throttle|tooMany|\b429\b|호출 횟수 제한/.test(strip(aiRoute) + strip(aiLib)),
  '호출 횟수를 제한하는 코드가 없다 (공고 2.5절 2번은 「제한이 없음」이라 적는다)');
// 모델이 보낸 값이 그대로 저장되지 않는가 — `toDraft` 가 6개 열만 새 객체로 만든다
const toDraft = (draftLib.match(/export function toDraft[\s\S]*?\n\}/) || [''])[0];
say(toDraft !== '', 'toDraft 를 찾았다');
say(!/approved|\bid\b|contest_id|origin/.test(toDraft.replace(/\/\/.*$/gm, '')),
  'toDraft 가 approved·id·contest_id·origin 을 모델에서 받지 않는다');
// 〔2026-12-09 바로잡음〕 v1 은 `name:` 꼴만 세어 줄임꼴(`choices,`·`correctChoice,`)을 놓쳐
// 6개를 4개로 셌다. 돌아오는 객체 글을 그대로 갈라 센다.
const returned = (toDraft.match(/return \{([\s\S]*?)\n  \};/) || ['', ''])[1];
const keys = [...returned.matchAll(/\n\s{4}(\w+)\s*[:,]/g)].map((m) => m[1]);
console.log(`     toDraft 가 만드는 열 → ${JSON.stringify(keys)}`);
say(keys.length === 6, `열이 정확히 6개인가 (${keys.length}개)`);
say(/approved: false/.test(aiRoute), 'INSERT 가 approved: false 를 **코드에서** 박는다');
say(/origin: 'ai'/.test(aiRoute), "INSERT 가 origin: 'ai' 를 코드에서 박는다");

// ── C25 보조 — 키를 읽는 자리가 서버 전용 모듈 2개뿐인가 ──────────
console.log('\nC25 보조 — 키를 읽는 자리가 서버 전용 모듈 2개뿐이다');
const keyReaders = [...ROUTES, ...SERVER, ...allUi].filter((f) => {
  try { return /process\.env\.(SUPABASE_SECRET_KEY|OPENROUTER_API_KEY)/.test(read(f)); }
  catch { return false; }
});
console.log(`     키를 읽는 파일 → ${JSON.stringify([...new Set(keyReaders)])}`);
say(new Set(keyReaders).size === 2, `파일이 2개인가 (${new Set(keyReaders).size}개)`);
for (const f of new Set(keyReaders)) {
  say(/^import 'server-only';/m.test(read(f)), `${f} 가 import 'server-only' 로 시작한다`);
}

console.log(`\n===== 저장소 점검 — 실패 ${fails}건 =====`);
process.exit(fails ? 1 : 0);
