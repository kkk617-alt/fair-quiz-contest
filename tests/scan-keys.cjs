/**
 * M9 · C25(F3·F7·F8·F10) — 키가 번들·저장소·커밋 기록에 들어갔는가.
 *
 * 키 **값을 모르는 채로** 점검한다. 값을 읽어 오면 그 자체가 대화에 남아 공고 3.2절 3번의
 * 감점 사유가 되므로, 값 대신 **꼴(prefix·모양)** 을 찾는다. 값 1개를 grep 하는 것보다 넓다 —
 * 아직 발급하지 않은 키나 남의 키가 섞여 들어간 경우도 걸린다.
 *
 * `service_role` 은 **롤 이름이고 밀값이 아니다** — CLAUDE.md 4절이 그 롤에만 권한을 부여하라
 * 정하므로 `db/schema.sql` 과 문서에 **나와야 한다.** 밀값 생김새 목록에 넣으면 제 코드에
 * 양성이 쏟아지므로(v1 이 그래서 2건을 잘못 올렸다 〔2026-12-09 바로잡음, keyscan.v1.cjs〕)
 * 떼어 내고 아래 F3-나에서 **나와도 되는 자리**만 따로 본다.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 29 });

const PATTERNS = [
  ['Supabase secret 키', /\bsb_secret_[A-Za-z0-9_-]{10,}/g],
  ['Supabase publishable 키', /\bsb_publishable_[A-Za-z0-9_-]{10,}/g],
  ['legacy service_role JWT', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['OpenRouter 키', /\bsk-or-(?:v1-)?[A-Za-z0-9_-]{16,}/g],
  ['OpenAI 꼴 키', /\bsk-[A-Za-z0-9]{32,}/g],
  ['DB 접속 문자열(비밀번호 포함)', /postgres(?:ql)?:\/\/[^\s"'`<>]*:[^\s"'`<>@]+@/g],
  ['Vercel 토큰 꼴', /\bvercel_[A-Za-z0-9]{20,}/g],
  ['GitHub 토큰 꼴', /\bgh[pousr]_[A-Za-z0-9]{20,}/g],
];

// `service_role` 이 나와도 되는 자리 (설계가 요구하는 곳 + 검사 코드)
const SERVICE_ROLE_OK = /^(db\/schema\.sql|CLAUDE\.md|README\.md|AGENTS\.md)$|^docs\/|^\.claude\/|^lib\/server\/db\.ts$|^tests\//;

let fails = 0;
const say = (ok, line) => { if (!ok) fails += 1; console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${line}`); };

function scan(label, text, where) {
  const hits = [];
  for (const [name, re] of PATTERNS) {
    re.lastIndex = 0;
    const m = text.match(re);
    if (m) hits.push(`${name} ×${m.length}`);
  }
  if (hits.length) console.log(`     ! ${label} :: ${where} → ${hits.join(', ')}`);
  return hits.length;
}

// ── F3 빌드 산출물 ────────────────────────────────────────────────
console.log('\nF3 — 빌드 산출물(.next)에 키가 없다');
const NEXT = path.join(ROOT, '.next');
let files = 0, bytes = 0, f3 = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'cache') walk(p); continue; }
    if (!/\.(js|mjs|cjs|json|html|txt|map|css|rsc)$/i.test(e.name)) continue;
    const text = fs.readFileSync(p, 'utf8');
    files += 1; bytes += text.length;
    f3 += scan('F3', text, path.relative(NEXT, p).replace(/\\/g, '/'));
  }
})(NEXT);
console.log(`     훑은 파일 ${files}개 · ${(bytes / 1048576).toFixed(1)} MiB`);
say(f3 === 0, `빌드 산출물의 적중 ${f3}건`);

// 브라우저로 내려가는 묶음만 따로 — 여기 있으면 곧 유출이다
const STATIC = path.join(NEXT, 'static');
let sf = 0, s3 = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(js|mjs|css|map|json)$/i.test(e.name)) continue;
    const text = fs.readFileSync(p, 'utf8');
    sf += 1;
    s3 += scan('F3-static', text, 'static/' + path.relative(STATIC, p).replace(/\\/g, '/'));
    for (const name of ['SUPABASE_SECRET_KEY', 'OPENROUTER_API_KEY', 'openrouter.ai', 'service_role']) {
      if (text.includes(name)) { console.log(`     ! 브라우저 묶음에 ${name}`); s3 += 1; }
    }
  }
})(STATIC);
say(s3 === 0, `브라우저 묶음 ${sf}개의 적중 ${s3}건 (키 이름·AI 주소·service_role 까지 함께 봄)`);

// ── F7 커밋 기록 전체 ─────────────────────────────────────────────
console.log('\nF7 — 커밋 기록 전체에 키가 없다');
const shas = git('rev-list', '--all').trim().split('\n');
let f7 = 0, patchBytes = 0;
for (const sha of shas) {
  const patch = git('show', '--format=%H%n%s', '--no-color', sha);
  patchBytes += patch.length;
  f7 += scan('F7', patch, `commit ${sha.slice(0, 7)}`);
}
console.log(`     커밋 ${shas.length}개 · 패치 ${(patchBytes / 1048576).toFixed(1)} MiB`);
say(f7 === 0, `커밋 기록의 적중 ${f7}건`);

// ── F8 .env 추적 ─────────────────────────────────────────────────
console.log('\nF8 — .env*·.mcp.json 이 추적되지 않는다');
const tracked = git('ls-files').trim().split('\n');
const envTracked = tracked.filter((f) => /(^|\/)\.env/.test(f));
say(envTracked.length === 1 && envTracked[0] === '.env.example',
  `추적되는 .env* → ${JSON.stringify(envTracked)}`);
say(!tracked.includes('.mcp.json'), `.mcp.json 추적 여부 → ${tracked.includes('.mcp.json')}`);
const example = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
const filled = example.split('\n').filter((l) => /^[A-Z_]+=.+/.test(l.trim()));
say(filled.length === 0, `.env.example 의 값 있는 줄 ${filled.length}개 → ${JSON.stringify(filled)}`);
const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
for (const need of ['.env', '.mcp.json']) {
  say(ignore.some((l) => l === need || l.startsWith(need)), `.gitignore 에 ${need} 가 있다`);
}
const everAdded = [...new Set(git('log', '--all', '--pretty=format:', '--name-only', '--diff-filter=A')
  .split('\n').map((s) => s.trim()).filter(Boolean))];
const everBad = everAdded.filter((f) => /(^|\/)\.env($|[^.])|\.mcp\.json/.test(f));
say(everBad.length === 0, `기록 전체에서 한 번이라도 들어온 .env/.mcp.json → ${JSON.stringify(everBad)}`);

// ── F10 대화 기록 ────────────────────────────────────────────────
console.log('\nF10 — 대화 기록·zip 이 저장소에 없다');
const exports_ = tracked.filter((f) => /session-export|\.jsonl$|\.zip$/i.test(f));
say(exports_.length === 0, `추적되는 대화 기록·zip → ${JSON.stringify(exports_)}`);

// ── F3-나 service_role 이 나와도 되는 자리에만 있는가 ─────────────
console.log('\nF3-나 — `service_role` 은 밀값이 아니다. 나와도 되는 자리에만 있는지 따로 본다');
const srcHits = tracked.filter((f) => {
  if (!/\.(ts|tsx|js|mjs|cjs|sql|md|json)$/i.test(f)) return false;
  try { return fs.readFileSync(path.join(ROOT, f), 'utf8').includes('service_role'); }
  catch { return false; }
});
const srcBad = srcHits.filter((f) => !SERVICE_ROLE_OK.test(f));
console.log(`     나오는 추적 파일 ${srcHits.length}개 → ${JSON.stringify(srcHits)}`);
say(srcBad.length === 0, `나오면 안 되는 자리의 ${srcBad.length}개 → ${JSON.stringify(srcBad)}`);

const schema = fs.readFileSync(path.join(ROOT, 'db/schema.sql'), 'utf8');
const grants = [...schema.matchAll(/GRANT\s+([\s\S]*?)\s+TO\s+([a-zA-Z_, ]+);/gi)].map((m) => m[2].trim());
console.log(`     schema.sql 의 GRANT 대상 → ${JSON.stringify([...new Set(grants)])}`);
say(grants.length > 0 && grants.every((g) => g === 'service_role'),
  `GRANT 대상이 service_role 하나뿐인가 (${grants.length}건)`);
const revokes = [...schema.matchAll(/REVOKE\s+([\s\S]*?)\s+FROM\s+([a-zA-Z_, ]+);/gi)].map((m) => m[2].trim());
console.log(`     schema.sql 의 REVOKE 대상 → ${JSON.stringify([...new Set(revokes)])}`);
say(revokes.length > 0, `회수문이 ${revokes.length}건 있다`);

console.log(`\n===== F3·F7·F8·F10 — 실패 ${fails}건 =====`);
process.exit(fails ? 1 : 0);
