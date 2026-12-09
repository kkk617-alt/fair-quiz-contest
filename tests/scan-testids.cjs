/** M9 · 공고 2.6.11항 — 표지 45개가 제 화면에 있는지 기계로 대조한다. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ls = (p, re) => execFileSync('git', ['ls-files', p], { cwd: ROOT, encoding: 'utf8' })
  .trim().split('\n').filter((f) => re.test(f));

let fails = 0;
const say = (ok, line) => { if (!ok) fails += 1; console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${line}`); };

// ── 단일 출처 ────────────────────────────────────────────────────
const src = read('lib/testids.ts');
const entries = [...src.matchAll(/^\s{2}(\w+):\s*'([^']+)',/gm)].map((m) => [m[1], m[2]]);
console.log(`\n① lib/testids.ts — 상수 ${entries.length}개`);
say(entries.length === 45, `상수가 45개인가 (${entries.length}개)`);
const values = entries.map(([, v]) => v);
say(new Set(values).size === values.length, `값이 모두 다른가 (고유 ${new Set(values).size}개)`);
say(values.every((v) => /^[a-z0-9-]+$/.test(v)), '값이 모두 소문자·숫자·붙임표뿐인가');

// ── 화면이 쓰는 표지 ─────────────────────────────────────────────
const UI = [...ls('app', /\.tsx$/)];
const used = new Map();
for (const f of UI) {
  const s = read(f);
  for (const m of s.matchAll(/TESTID\.(\w+)/g)) {
    if (!used.has(m[1])) used.set(m[1], new Set());
    used.get(m[1]).add(f);
  }
}
console.log(`\n② 화면 ${UI.length}개가 쓰는 상수 ${used.size}개`);
const names = entries.map(([k]) => k);
const unused = names.filter((n) => !used.has(n));
const unknown = [...used.keys()].filter((n) => !names.includes(n));
say(unknown.length === 0, `testids.ts 에 없는 이름을 쓰는 자리 ${unknown.length}개 → ${JSON.stringify(unknown)}`);
say(unused.length === 0, `어느 화면도 쓰지 않는 상수 ${unused.length}개 → ${JSON.stringify(unused)}`);

// ── 화면에 문자열을 직접 박은 자리가 없다 (CLAUDE.md 2절) ────────
console.log('\n③ 화면이 표지 문자열을 직접 박지 않는다 (단일 출처)');
const literal = [];
for (const f of UI) {
  for (const m of read(f).matchAll(/data-testid=["'][^"']+["']/g)) literal.push(`${f}: ${m[0]}`);
}
say(literal.length === 0, `문자열을 직접 박은 자리 ${literal.length}개 → ${JSON.stringify(literal)}`);

// ── result 표지의 첫 낱말 (공고 2.6.6항) ─────────────────────────
console.log('\n④ result 의 첫 낱말 — 네 가지만 예약어다 (CLAUDE.md 2절)');
const codes = read('lib/result-codes.ts');
const texts = [...codes.matchAll(/^\s*'([a-z0-9-]+)':\s*'([^']*)'/gm)].map((m) => [m[1], m[2]]);
console.log(`     결과 글 ${texts.length}개`);
const RESERVED = ['제출', '지각', '막힘', '실패'];
let bad = [];
for (const [code, text] of texts) {
  const first = (text.match(/^[^\s:,.·—]+/) || [''])[0];
  const isReserved = RESERVED.includes(first);
  const kind = code.startsWith('blocked') ? '막힘'
    : code.startsWith('failed') ? '실패'
    : code === 'late' ? '지각'
    : code === 'submitted' ? '제출' : null;
  if (kind === null && isReserved) bad.push(`${code} → 「${first}」`);
  if (kind !== null && first !== kind) bad.push(`${code} → 「${first}」 (기대 ${kind})`);
}
say(bad.length === 0, `첫 낱말이 어긋난 결과 ${bad.length}개 → ${JSON.stringify(bad)}`);

console.log(`\n===== 표지 대조 — 실패 ${fails}건 =====`);
process.exit(fails ? 1 : 0);
