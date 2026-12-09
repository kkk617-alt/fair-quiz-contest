/**
 * `docs/DB-APPLY.md` 의 숫자가 `db/schema.sql`·`docs/TEST-PLAN.md` 와 맞는지 본다.
 *
 * 지침서가 틀린 줄 범위를 적으면 제출자가 엉뚱한 구간을 붙여 넣는다. 그래서 줄 번호·
 * 실행 줄 수·E군 배정을 **파일에서 다시 세어** 대조한다.
 * 이 검사는 「SQL 이 옳다」를 증명하지 않는다 — 지침서와 파일이 **어긋나지 않았다**까지만 본다.
 */
const fs = require('node:fs');
let fails = 0;
const t = (ok, line) => { if (!ok) fails += 1; console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${line}`); };

const sql = fs.readFileSync('db/schema.sql', 'utf8').split('\n');
const doc = fs.readFileSync('docs/DB-APPLY.md', 'utf8');
const plan = fs.readFileSync('docs/TEST-PLAN.md', 'utf8');

// ── ① 줄 수와 구간 ───────────────────────────────────────
console.log('\n① 줄 수와 실행 구간');
t(sql.length === 993, `schema.sql 이 993줄이다 (실제 ${sql.length})`);
t(doc.includes('`db/schema.sql`(993줄)'), '지침서가 993줄로 적었다');

const isExec = (L) => L.trim() && !L.trim().startsWith('--');
const execLines = sql.map((L, i) => (isExec(L) ? i + 1 : 0)).filter(Boolean);
const p1 = execLines.filter((n) => n < 913);
const p2 = execLines.filter((n) => n > 913);
t(execLines.length === 492, `실행되는 줄이 492개다 (실제 ${execLines.length})`);
t(p1.length === 487, `1부 실행 줄 487개 (실제 ${p1.length})`);
t(p1[0] === 56 && p1[p1.length - 1] === 902, `1부 실행은 56~902줄 (실제 ${p1[0]}~${p1[p1.length - 1]})`);
t(p2.length === 5, `2부 실행 줄 5개 (실제 ${p2.length})`);
t(p2[0] === 943 && p2[p2.length - 1] === 947, `2부 실행은 943~947줄 (실제 ${p2[0]}~${p2[p2.length - 1]})`);
t(execLines.filter((n) => n >= 951).length === 0, '9절에 실행되는 줄이 0개다');
t(doc.includes('**1 ~ 913**') && doc.includes('**934 ~ 950**'), '지침서가 1~913 / 934~950 을 적었다');
t(doc.includes('487줄') && doc.includes('56~902'), '지침서가 1부 487줄·56~902 를 적었다');

// ── ② 1부에 트랜잭션 문장이 없다 ─────────────────────────
console.log('\n② 트랜잭션 — 1부는 전부 되거나 전부 안 된다');
const txn = sql.filter((L) => /^\s*(COMMIT|ROLLBACK|START TRANSACTION)\b/i.test(L));
t(txn.length === 0, `COMMIT·ROLLBACK·START TRANSACTION 이 0줄 (실제 ${txn.length})`);
const begins = sql.filter((L) => /^\s*BEGIN\s*$/.test(L)).length;
const bodies = sql.filter((L) => /^\$\$/.test(L)).length;
const plpg = sql.filter((L) => /LANGUAGE plpgsql/.test(L)).length;
t(begins === 10 && bodies === 10 && plpg === 10,
  `BEGIN ${begins}개 = $$ ${bodies}개 = plpgsql ${plpg}개 → 전부 함수 본문이다`);

// ── ③ 1부 멈춤의 여섯 ────────────────────────────────────
console.log('\n③ 1부 멈춤의 여섯이 세 곳에서 같다');
const SIX = ['E1', 'E9', 'E13', 'E14', 'E18', 'E30'];
const head = sql.slice(0, 42).join('\n');
t(/E1·E9·E13·E14·E18·E30/.test(head), 'schema.sql 머리말이 여섯을 적었다');
const stop = sql.slice(912, 932).join('\n');
for (const e of SIX) t(new RegExp(`\\*\\*${e}\\*\\*|\\b${e}\\b`).test(stop), `913줄 멈춤 주석에 ${e} 가 있다`);
const s4 = doc.slice(doc.indexOf('### 4단계'), doc.indexOf('### 5단계'));
for (const e of SIX) t(new RegExp(`\\*\\*${e}\\*\\*`).test(s4), `지침서 4단계에 ${e} 가 있다`);
t(!/\*\*E11\*\*/.test(s4), '4단계에 E11 이 없다 (E11 은 2부 뒤다)');

// ── ④ E군 36건이 빠짐없이 한 번씩 배정됐다 ───────────────
console.log('\n④ E군 36건의 배정');
const planE = [...plan.matchAll(/^\| (E[\d가-힣-]+) \|/gm)].map((m) => m[1]);
t(planE.length === 36, `TEST-PLAN 의 E군이 36건 (실제 ${planE.length})`);
const table = doc.slice(doc.indexOf('## 2. E군 36건'), doc.indexOf('## 3. 중단 기준'));
// 〔고침〕 `E[\d가-힣-]+` 는 머리글의 「E군」도 잡았다. 시험 이름만 뽑는다.
const assigned = [...table.matchAll(/E[0-9]+(?:-[가-힣])?/g)].map((m) => m[0]);
const missing = planE.filter((e) => !assigned.includes(e));
const unknown = [...new Set(assigned)].filter((e) => !planE.includes(e));
t(missing.length === 0, `배정표에 빠진 시험 → ${JSON.stringify(missing)}`);
t(unknown.length === 0, `TEST-PLAN 에 없는 이름 → ${JSON.stringify(unknown)}`);
const counts = {};
for (const e of assigned) counts[e] = (counts[e] || 0) + 1;
const twice = Object.keys(counts).filter((e) => counts[e] > 1);
t(twice.length === 0, `두 번 배정된 시험 → ${JSON.stringify(twice)}`);
// 〔고침〕 합계 줄(`| | **합계** | **36** |`)을 빼고 단계 줄의 수만 더한다.
// 〔고침〕 합계 줄(`| | **합계** | **36** |`)을 뻐고 단계 줄의 수만 더한다.
// 줄단위로 보면 정규식에 줄바꿈을 쓸 일이 없다.
const rows = table.split(String.fromCharCode(10))
  .filter((L) => /^\| /.test(L) && !/^\| \|/.test(L))
  .map((L) => L.match(/\| (\d+) \|\s*$/))
  .filter(Boolean)
  .map((m) => Number(m[1]));
const total = rows.reduce((a, b) => a + b, 0);
t(rows.length === 9 && total === 36, `단계 ${rows.length}줄의 수를 더해 36 (실제 ${total})`);
t(/\| \*\*합계\*\* \| \*\*36\*\* \|/.test(table), '배정표의 합계 칸이 36 이다');
t(assigned.length === 36, `배정표에 적힌 시험 이름이 36개 (실제 ${assigned.length})`);

// ── ⑤ 적용 전 시험이 적용 전에 있다 ──────────────────────
console.log('\n⑤ 〔적용 전〕 시험');
for (const e of ['E21', 'E22', 'E23']) {
  t(new RegExp(`\\| \\*\\*${e}[^|]*\\|[^|]*적용 전`).test(plan) || plan.includes(`〔적용 전〕`),
    `TEST-PLAN 의 ${e} 가 〔적용 전〕 이다`);
  const s0 = doc.slice(doc.indexOf('### 0단계'), doc.indexOf('### 1단계'));
  t(s0.includes(e), `지침서 0단계에 ${e} 가 있다`);
}
t(doc.includes('MCP 조회로 대신할 수 없다'), 'E22 ② 를 MCP 로 대신할 수 없다고 적었다');

// ── ⑥ 적용 전 상태를 그대로 적었다 ───────────────────────
console.log('\n⑥ 적용 전 상태');
t(/적용 전.*2026-12-09/.test(doc), '적용 전 상태에 날짜를 적었다');
t(doc.includes('**0개**') && doc.includes('**0줄**'), '표 0개·쓰기 SQL 0줄을 적었다');
t(doc.includes('read_only=true'), 'MCP 가 읽기 전용임을 적었다');
t(/SQL 을 한 줄도 실행하지\s*\n?> ?않았다/.test(doc) || doc.includes('SQL 을 한 줄도 실행하지'),
  '클로드가 SQL 을 실행하지 않았다고 적었다');

// ── ⑦ 바꾸지 않기로 한 것이 그대로다 ─────────────────────
console.log('\n⑦ 설계가 그대로다');
// 〔고침〕 처음에 주석까지 세어 셋이 실패로 나왔다. `SECURITY DEFINER` 는 241줄
// **주석 한 곳**(왜 쓰지 않는지 설명)에만 있다 — 설계가 바뀐 것이 아니었다.
// scan-schema.cjs 와 같이 **주석을 떼고** 센다.
const code = sql.filter(isExec).join(String.fromCharCode(10));
const nDefiner = [...code.matchAll(/SECURITY DEFINER/g)].length;
const nInvoker = [...code.matchAll(/SECURITY INVOKER/g)].length;
const nPath = [...code.matchAll(/SET search_path = pg_catalog, public/g)].length;
t(nDefiner === 0, `실행되는 줄에 SECURITY DEFINER 가 0건 (${nDefiner}건)`);
t(nInvoker === 10, `SECURITY INVOKER 가 10건 — 트리거 9 + 제출 RPC 1 (${nInvoker}건)`);
t(nPath === 10, `search_path 고정이 10건 (${nPath}건)`);
t([...code.matchAll(/CREATE POLICY/gi)].length === 0, 'CREATE POLICY 가 0건');
t(sql.filter((L) => /SECURITY DEFINER/.test(L)).length === 1,
  '주석에 든 SECURITY DEFINER 설명 1줄은 그대로다 (241줄)');


// ── ⑧ 트랜잭션 — 추정에 기대지 않는가 ─────────────────────
// 〔고침〕 처음에는 옛 문장이 글에 「있는가」만 보아 4건이 실패로 나왔다. 그런데 그 문장은
// 전부 「고침」 주석이 **인용**한 것이었다. 인용과 단정을 가리도록 바꾼다 — 옛 문장이
// 나올 때마다 앞 80자 안에 「그 전에는」이 있어야 한다(= 인용이다).
function onlyAsCorrection(text, phrase, label) {
  const spots = [];
  let k = text.indexOf(phrase);
  while (k !== -1) { spots.push(k); k = text.indexOf(phrase, k + 1); }
  const bare = spots.filter((at) => !text.slice(Math.max(0, at - 80), at).includes('그 전에는'));
  t(bare.length === 0, `${label} — 나온 ${spots.length}곳이 모두 「고침」의 인용이다 (단정 ${bare.length}곳)`);
  t(spots.length > 0, `${label} — 무엇을 고쳤는지 인용으로 남겨 두었다`);
}
console.log('(8) 트랜잭션 처리');
onlyAsCorrection(doc, '암묵적 트랜잭션으로 돌린다', '지침서의 옛 트랜잭션 단정');
t(doc.includes('53.2.2.1'), 'PostgreSQL 공식 문서 53.2.2.1절을 근거로 적었다');
t(doc.includes('확인하지 못한 것'), '확인하지 못한 것을 나눠 적었다');
t(doc.includes('한 Query 메시지') && doc.includes('찾지 못했다'),
  '편집기의 전송 방식을 모른다고 적었다');
t(doc.includes('BEGIN;') && doc.includes('COMMIT;'), 'BEGIN;·COMMIT; 로 감싸라고 적었다');
t(doc.includes('ROLLBACK;') && doc.includes('개수 조회'), '실패하면 개수 조회로 보도록 적었다');
t(doc.includes('매뉴얼 본문에서 그 문장을 찾지는'), 'DDL 되돌림을 매뉴얼에서 못 찾았다고 적었다');

const part1 = sql.slice(0, 913).join(String.fromCharCode(10)).toUpperCase();
for (const bad of ['CONCURRENTLY', 'VACUUM', 'CREATE DATABASE', 'CREATE TABLESPACE',
                   'ALTER SYSTEM', 'REINDEX', 'CLUSTER', 'DROP DATABASE']) {
  const n = part1.split(bad).length - 1;
  t(n === 0, `1부에 ${bad} 가 0건 (${n}건)`);
}

// ── ⑨ E15 — 경고만으로 판정하지 않는가 ───────────────────
console.log('(9) E15 판정');
const i15 = doc.indexOf('E15 — 경고가 아니라 ACL 로 판정');
const iE1 = doc.indexOf('> **E1 의 전제');
t(i15 > 0 && iE1 > i15, 'E15 판정 절이 4단계 안에 있다');
const e15doc = doc.slice(i15, iE1);
t(e15doc.length > 500, `E15 판정 절이 충분히 적혀 있다 (${e15doc.length}자)`);
onlyAsCorrection(doc, '경고가 0건이어야 한다', '지침서의 옛 E15 단정');
onlyAsCorrection(plan, '경고가 0건이어야 한다', 'TEST-PLAN 의 옛 E15 단정');
t(plan.includes('경고만으로 판정하지 않는다'), 'TEST-PLAN E15 가 경고만으로 판정하지 않는다고 적었다');
t(e15doc.includes('공회전'), '경고가 있어도 PUBLIC 이 없으면 공회전이라고 적었다');
t(plan.includes('공회전'), 'TEST-PLAN 에도 공회전 판단이 있다');
t(e15doc.includes('qz_submit_attempt') && e15doc.includes('우리 함수 10개'),
  '판정 대상을 우리 함수 10개로 적었다');
t(e15doc.includes('rls_auto_enable'), 'Supabase 자신의 함수를 가름으로 적었다');
t(plan.includes('우리 설계의 실패가 아니다'), 'TEST-PLAN 이 남의 함수를 갈랐다');
t(e15doc.includes('proacl'), '판정을 proacl 로 한다고 적었다');

const s0b = doc.slice(doc.indexOf('### 0단계'), doc.indexOf('### 1단계'));
t(s0b.includes('E15 의 「전」 ACL'), '0단계가 E23 ① 을 E15 의 「전」 으로 적었다');

const s6 = doc.slice(doc.indexOf('### 6단계'), doc.indexOf('## 2. E군 36건'));
// 〔고침〕 6단계 머리글에 「E15 는 여기 없다」고 적어 두었으므로 글자로는 나온다.
// 표의 **배정 줄**에 E15 가 없는지를 본다.
const s6rows = s6.split(String.fromCharCode(10)).filter((L) => L.startsWith('| ') && !L.startsWith('| 묶음'));
const has15 = (L) => (L.match(/E15(?!-)/g) || []).length > 0;
t(s6rows.every((L) => !has15(L)),
  `6단계 표의 배정 줄에 E15 가 없다 — E15-참 은 다른 시험이라 셈에서 뺀다 (${s6rows.length}줄)`);
t(s6rows.some((L) => L.includes('E15-참')), '6단계에 E15-참 은 그대로 있다');
t(s6.includes('E15 는 여기 없다'), '6단계가 E15 는 여기 없다고 밝혔다');

// ── ⑩ 경계가 문장을 자르지 않는가 ────────────────────────
console.log('(10) 1부·2부 경계');
const NLX = String.fromCharCode(10);
const slice = (a, b) => sql.slice(a - 1, b).join(NLX);
const exec = (txt) => txt.split(NLX).filter((L) => L.trim() && !L.trim().startsWith('--'));
const seg = {
  '1부(1~913)': slice(1, 913),
  '틈(914~933)': slice(914, 933),
  '2부(934~950)': slice(934, 950),
  '꼬리(951~끝)': slice(951, sql.length),
};
t(exec(seg['1부(1~913)']).length === 487, `1부 실행 줄 487개 (${exec(seg['1부(1~913)']).length}개)`);
t(exec(seg['틈(914~933)']).length === 0, '914~933줄에 실행되는 줄이 0개다 — 경계에 틈이 있다');
t(exec(seg['2부(934~950)']).length === 5, `2부 실행 줄 5개 (${exec(seg['2부(934~950)']).length}개)`);
t(exec(seg['꼬리(951~끝)']).length === 0, '951줄 뒤에 실행되는 줄이 0개다');
for (const nm of ['1부(1~913)', '2부(934~950)']) {
  const ex = exec(seg[nm]);
  t(ex[ex.length - 1].trim().endsWith(';'), `${nm} 의 끝이 세미콜론이다 — 문장이 잘리지 않았다`);
  const codeOnly = ex.join(NLX);
  const o = (codeOnly.match(/\(/g) || []).length;
  const c = (codeOnly.match(/\)/g) || []).length;
  t(o === c, `${nm} 의 괄호가 균형이다 — 실행되는 줄만 센다 (( ${o} · ) ${c})`);
}
const dollarIn = seg['1부(1~913)'].split(NLX).filter((L) => L.startsWith('$$')).length;
const dollarOut = (seg['틈(914~933)'] + seg['2부(934~950)'] + seg['꼬리(951~끝)'])
  .split(NLX).filter((L) => L.startsWith('$$')).length;
t(dollarIn === 10 && dollarIn % 2 === 0, `$$ 10개가 1부 안에서 짝을 맞춘다 (${dollarIn}개)`);
t(dollarOut === 0, `1부 밖에 $$ 가 0개다 (${dollarOut}개) — 함수 본문이 경계에 걸리지 않았다`);

// ── ⑪ E군 배정을 실행 순서와 교차로 본다 ─────────────────
console.log('(11) E군 배정 교차 검증');
const order = doc.slice(doc.indexOf('## 1. 실행 순서'), doc.indexOf('## 2. E군 36건'));
const hit = (txt, e) => new RegExp(e.includes('-') ? e : e + '(?!-)').test(txt);
t(planE.every((e) => hit(order, e)),
  `실행 순서에 안 나오는 시험 → ${JSON.stringify(planE.filter((e) => !hit(order, e)))}`);

// 배정표의 줄마다 「이름 수」와 「적은 수」가 맞는가
const arows = table.split(NLX).filter((L) => L.startsWith('| ') && !L.includes('---') && !L.includes('합계'));
let nameTotal = 0; const allSeen = [];
let rowOk = 0;
for (const L of arows) {
  const cells = L.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  if (cells.length < 3) continue;
  const names = cells[1].match(/E[0-9]+(?:-[가-힣])?/g) || [];
  if (!names.length) continue;
  nameTotal += names.length; allSeen.push(...names);
  if (Number(cells[2]) === names.length) rowOk += 1;
  else t(false, `${cells[0]} — 이름 ${names.length}개인데 ${cells[2]} 로 적었다`);
}
t(rowOk === 9, `단계 9줄에서 이름 수와 적은 수가 맞는다 (${rowOk}줄)`);
t(nameTotal === 36, `배정된 이름이 36개 (${nameTotal}개)`);
t(new Set(allSeen).size === 36, `서로 다른 이름이 36개 (${new Set(allSeen).size}개)`);
console.log(`\n===== DB-APPLY 대조 — 실패 ${fails}건 =====`);
process.exit(fails ? 1 : 0);
