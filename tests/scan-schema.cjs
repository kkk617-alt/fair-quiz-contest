/**
 * M9 · DB 쪽 마지막 방어선이 `db/schema.sql` 에 실제로 적혀 있는가.
 *
 * **아직 적용하지 않은 글**을 읽는 것이므로, 「DB 가 막는다」는 증거가 아니다.
 * 적용한 뒤 실제 요청으로 확인해야 한다(C군). 여기서 보는 것은 **적을 것을 적었는가** 다 —
 * 빠진 것을 적용 전에 찾아 두려는 것이다.
 */
const fs = require('node:fs');
const s = fs.readFileSync(require('node:path').join(process.cwd(), 'db/schema.sql'), 'utf8');
// 주석을 뗀 판 — 설명문에 걸려 통과하는 일을 막는다
const code = s.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');

let fails = 0;
const say = (ok, line) => { if (!ok) fails += 1; console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${line}`); };

const TABLES = ['qz_profiles', 'qz_contests', 'qz_questions', 'qz_attempts', 'qz_responses'];

console.log('\n① 표 5개와 이름 (공고 2.7.2항·2.7.3항)');
for (const t of TABLES) {
  say(new RegExp(`CREATE TABLE (IF NOT EXISTS )?public\\.${t}\\b`).test(code), `${t} 를 만든다`);
}
const created = [...code.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?public\.(\w+)/g)].map((m) => m[1]);
say(created.length === 5 && created.every((t) => t.startsWith('qz_')),
  `만드는 표가 5개이고 모두 qz_ 로 시작 → ${JSON.stringify(created)}`);
say(!/CREATE (OR REPLACE )?VIEW/i.test(code), '뷰를 만들지 않는다 (DESIGN 금지)');

console.log('\n② RLS 를 켜고 정책을 **하나도** 만들지 않는다 (공고 2.7.1항, DESIGN 5.1절)');
for (const t of TABLES) {
  say(new RegExp(`ALTER TABLE public\\.${t}\\s+ENABLE ROW LEVEL SECURITY`).test(code), `${t} 의 RLS 를 켠다`);
}
const policies = [...code.matchAll(/CREATE POLICY/gi)];
say(policies.length === 0, `정책이 0개인가 (${policies.length}개)`);

console.log('\n③ 권한 — 회수한 뒤 service_role 에만 부여한다 (DESIGN 5.1절)');
const revokes = [...code.matchAll(/REVOKE\s+([\s\S]*?)\s+ON\s+([\s\S]*?)\s+FROM\s+([A-Za-z_, ]+);/gi)];
console.log(`     회수문 ${revokes.length}건`);
say(revokes.length > 0, '회수문이 있다');
say(revokes.every((m) => /PUBLIC|anon|authenticated/.test(m[3])),
  '회수 대상이 PUBLIC·anon·authenticated 다');
const grants = [...code.matchAll(/GRANT\s+([\s\S]*?)\s+ON\s+([\s\S]*?)\s+TO\s+([A-Za-z_, ]+);/gi)];
console.log(`     부여문 ${grants.length}건 → 대상 ${JSON.stringify([...new Set(grants.map((m) => m[3].trim()))])}`);
say(grants.length > 0 && grants.every((m) => m[3].trim() === 'service_role'),
  '부여 대상이 service_role 하나뿐이다');
// TRUNCATE 는 RLS 가 막지 못한다 — 회수가 유일한 방어다 (CLAUDE.md 4절)
const tableGrant = grants.filter((m) => /TABLE|qz_/.test(m[2]));
say(tableGrant.every((m) => !/TRUNCATE/i.test(m[1])), 'TRUNCATE 를 부여하지 않는다');
say(revokes.some((m) => /ALL/i.test(m[1])), '회수가 ALL 로 한 번에 끊는다');

console.log('\n④ 트리거 함수 9개가 붙어 있고 고정 설정이 그대로다 (CLAUDE.md 4절)');
for (let n = 1; n <= 9; n += 1) {
  const fn = [...code.matchAll(new RegExp(`CREATE OR REPLACE FUNCTION qz_internal\\.t${n}_(\\w+)\\(`, 'g'))];
  say(fn.length === 1, `t${n} 함수가 하나 있다`);
  const trg = [...code.matchAll(new RegExp(`CREATE OR REPLACE TRIGGER t${n}_\\w+`, 'g'))];
  say(trg.length === 1, `t${n} 트리거가 표에 붙어 있다`);
}
const invoker = [...code.matchAll(/SECURITY INVOKER/g)].length;
const definer = [...code.matchAll(/SECURITY DEFINER/g)].length;
const paths = [...code.matchAll(/SET search_path = pg_catalog, public/g)].length;
say(definer === 0, `SECURITY DEFINER 가 0건인가 (${definer}건)`);
say(invoker === 10, `SECURITY INVOKER 가 10건인가 — 트리거 9 + 제출 RPC 1 (${invoker}건)`);
say(paths === 10, `search_path 고정이 10건인가 (${paths}건)`);

console.log('\n⑤ public 에 둔 함수는 제출 RPC 하나뿐이고 EXECUTE 는 service_role 에만');
const pubFns = [...code.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)/g)].map((m) => m[1]);
say(pubFns.length === 1 && pubFns[0] === 'qz_submit_attempt', `public 함수 → ${JSON.stringify(pubFns)}`);
say(/REVOKE\s+(ALL|EXECUTE)[\s\S]{0,120}FUNCTION public\.qz_submit_attempt[\s\S]{0,80}FROM\s+(PUBLIC|[A-Za-z_, ]*PUBLIC)/i.test(code),
  '제출 RPC 의 EXECUTE 를 PUBLIC 에서 회수한다');
say(/GRANT EXECUTE ON FUNCTION public\.qz_submit_attempt[\s\S]{0,120}TO service_role/i.test(code),
  '제출 RPC 의 EXECUTE 를 service_role 에만 부여한다');

console.log('\n⑥ 허점별 DB 방어선이 적혀 있다');
say(/UNIQUE\s*\(\s*contest_id\s*,\s*player_id\s*\)/i.test(code),
  'C10 두 번 응시 → UNIQUE (contest_id, player_id)');
say(/CHECK[\s\S]{0,200}ends_at[\s\S]{0,120}starts_at/i.test(code) || /interval '6 minutes'|360/.test(code),
  'C23 대회 길이 → CHECK 가 있다');
say(/correct_choice[\s\S]{0,120}CHECK[\s\S]{0,60}BETWEEN 1 AND 4|correct_choice[\s\S]{0,160}>= 1[\s\S]{0,40}<= 4/i.test(code)
  || /correct_choice\s+(smallint|integer|int)[\s\S]{0,200}CHECK/i.test(code),
  'C19 정답 번호 → 1~4 CHECK 가 있다');
say(/GENERATED ALWAYS AS/i.test(code), 'C16 지각·걸린 시간 → 생성 열이 있다');
const generated = [...code.matchAll(/(\w+)[^\n]*GENERATED ALWAYS AS/gi)].map((m) => m[1]);
console.log(`     생성 열 → ${JSON.stringify(generated)}`);
say(generated.length >= 2, `생성 열이 2개 이상인가 (${generated.length}개)`);
say(/role[\s\S]{0,200}CHECK[\s\S]{0,80}'setter'[\s\S]{0,40}'player'/i.test(code)
  || /CREATE TYPE[\s\S]{0,80}role/i.test(code) || /role\s+text[\s\S]{0,200}IN \('setter', 'player'\)/i.test(code),
  'C6 역할 → setter·player 로 제한한다');
say(/qz_profiles[\s\S]{0,400}PRIMARY KEY/i.test(code), 'C9 역할 둘 갖기 → qz_profiles 에 기본 키가 있다');

console.log('\n⑦ 고정 열 23개가 그대로다 (공고 2.7.3항)');
// 〔2026-12-09 바로잡음 — v1 이 `qz_profiles.email` 과 `qz_contests.source_text` 를 고정 열로
// 적어 합계를 25로 세고 2건을 잘못 올렸다. schemascan.v1.cjs 에 그 판을 남겼다.〕
//   · `email` 은 **고정 열이 아니고 이 설계에는 열 자체가 없다** — 인증은 `auth.users` 가 하고,
//     공고 2.3절 4번이 순위표에서 이메일을 금지한다. `qz_` 표에 두지 않은 것이 맞다.
//   · `source_text` 는 공고 2.5절 4번이 「저장할 테이블과 열은 스스로 정함」이라 적는다.
// 바른 23개는 `db/schema.sql` 의 `-- 고정` 표시와 글자 단위로 같다(아래에서 함께 센다).
const FIXED = {
  qz_profiles: ['user_id', 'display_name', 'role'],
  qz_contests: ['id', 'setter_id', 'title', 'starts_at', 'ends_at'],
  qz_questions: ['id', 'contest_id', 'body', 'choices', 'correct_choice', 'approved'],
  qz_attempts: ['id', 'contest_id', 'player_id', 'started_at', 'submitted_at', 'score'],
  qz_responses: ['attempt_id', 'question_id', 'choice'],
};
let total = 0;
for (const [table, cols] of Object.entries(FIXED)) {
  const block = (code.match(new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?public\\.${table}[\\s\\S]*?\\n\\);`)) || [''])[0];
  const missing = cols.filter((c) => !new RegExp(`\\n\\s+${c}\\s`).test(block));
  total += cols.length;
  say(missing.length === 0, `${table} 의 고정 열 ${cols.length}개 → 빠진 것 ${JSON.stringify(missing)}`);
}
say(total === 23, `고정 열 합계가 23개인가 (${total}개)`);
// 스키마 글 자체의 `-- 고정` 표시와 수가 맞는가 — 둘이 어긋나면 어느 한쪽이 틀렸다
const marked = (s.match(/--\s*고정/g) || []).length;
say(marked === 23, `schema.sql 의 \`-- 고정\` 표시가 23개인가 (${marked}개)`);
// 이메일은 qz_ 표에 아예 없다 (공고 2.3절 4번)
say(!/\n\s+email\s/.test(code), 'qz_ 표 어디에도 email 열이 없다');
// `role` 을 다른 표로 옮기지 않았는가 (공고 2.7.3항)
const profileBlock = (code.match(/CREATE TABLE (?:IF NOT EXISTS )?public\.qz_profiles[\s\S]*?\n\);/) || [''])[0];
say(/\n\s+role\s/.test(profileBlock), 'role 이 qz_profiles 에 있다 (다른 표로 옮기지 않았다)');

console.log(`\n===== schema.sql 점검 — 실패 ${fails}건 =====`);
process.exit(fails ? 1 : 0);
