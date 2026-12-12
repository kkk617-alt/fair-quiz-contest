#!/usr/bin/env node
// 보고서의 「산문 문단」 수와 그 가운데 4문장 미만인 문단 수를 센다.
//
// 보고서 작성 지침 2.1절 「기타 사항」(인쇄 4쪽)이 문단 길이를 "4 ~ 8개 문장"으로 적는데,
// 그것을 얼마나 지켰는지 보고서 3.2.3절이 수치로 밝힌다. 그 수치를 누구나 다시 낼 수 있게
// 기준을 코드로 굳혀 둔 것이다. 〔2026-12-12 에 만들었다. 그 전에는 기준이 글로도 코드로도
// 남아 있지 않아 「116개 가운데 93개」라는 수치를 재현할 수 없었다〕
//
//   node scripts/count-paragraphs.mjs                  현재 작업 트리
//   node scripts/count-paragraphs.mjs --rev f06bb31    그 커밋
//   node scripts/count-paragraphs.mjs --detail         파일마다
//   node scripts/count-paragraphs.mjs --list           문단마다
//   node scripts/count-paragraphs.mjs --json           기계가 읽을 꼴
//
// 세는 기준 (보고서 3.2.3절의 곁글과 같다)
//
//   산문 문단 — 보고서 마크다운에서 빈 줄로 나뉜 덩어리 가운데 아래를 뺀 나머지.
//     제목(#) · 표 줄(|) · 인용(>) · 목록(- * + 또는 1.) · 코드 덩어리(```) ·
//     가로줄(---) · 그림 삽입(![) · 표와 그림의 설명(**표 N. · **그림 N.) · 〔 〕 곁글
//   문장 — 마침표·물음표·느낌표 뒤에 공백이나 줄 끝이 오는 자리. 그 사이에 닫는
//     ** 」 』 ” ’ 〕 ) ] 가 와도 한 문장으로 본다. 코드 조각 안의 마침표는 세지 않는다
//     (`docs/ER.md` 의 .md 따위). 코드 조각을 통째로 글자 하나로 바꾼 뒤 센다.

import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

// 보고서 파일은 재배치(d4e1b58)를 거치며 이름이 바뀌었다. 옛 이름도 함께 알아본다.
const 새판 = [
  "표제지.md",
  "00-목차.md",
  "01-제약.md",
  "02-서론.md",
  "03-본론-시스템과DB.md",
  "04-본론-시험과오류.md",
  "05-결론.md",
  "06-부록.md",
];
const 옛판 = [
  "표제지.md",
  "00-목차와-증거대응표.md",
  "01-서론.md",
  "02-본론-시스템과DB.md",
  "03-본론-시험과오류.md",
  "04-결론.md",
];

/** 빈 줄로 나눈 덩어리. 코드 덩어리는 통째로 버린다. */
export function 덩어리들(글) {
  const 줄들 = 글.replace(/\r\n/g, "\n").split("\n");
  const 결과 = [];
  let 모음 = [];
  let 코드안 = false;
  const 비우기 = () => {
    if (모음.length) 결과.push(모음.join("\n"));
    모음 = [];
  };
  for (const 줄 of 줄들) {
    if (/^```/.test(줄)) {
      코드안 = !코드안;
      비우기();
      continue;
    }
    if (코드안) continue;
    if (!줄.trim()) {
      비우기();
      continue;
    }
    모음.push(줄);
  }
  비우기();
  return 결과;
}

/** 이 덩어리가 「산문 문단」인가. */
export function 산문인가(덩어리) {
  const t = 덩어리.trim();
  if (!t) return false;
  if (/^#/.test(t)) return false; // 제목
  if (/^\|/.test(t)) return false; // 표
  if (/^>/.test(t)) return false; // 인용
  if (/^[-*+]\s/.test(t)) return false; // 글머리표 목록
  if (/^\d+\.\s/.test(t)) return false; // 번호 목록
  if (/^(-{3,}|_{3,}|\*{3,})$/.test(t)) return false; // 가로줄
  if (/^!\[/.test(t)) return false; // 그림 삽입
  if (/^〔/.test(t)) return false; // 곁글
  if (/^\*\*(표|그림) \d+\./.test(t)) return false; // 표·그림 설명
  return true;
}

/** 문단의 문장 수. */
export function 문장수(덩어리) {
  const 코드뺀 = 덩어리.replace(/`[^`]*`/g, "\u0001");
  return (코드뺀.match(/[.?!][*_`」』”’〕)\]]*(?=\s|$)/g) || []).length;
}

function 읽기(rev, 이름) {
  if (!rev) {
    const 길 = `report/${이름}`;
    return existsSync(길) ? readFileSync(길, "utf8") : null;
  }
  try {
    // 그 커밋에 없는 파일이면 git 이 stderr 로 떠드는데, 여기서는 「없음」일 뿐이다.
    return execFileSync("git", ["show", `${rev}:report/${이름}`], {
      encoding: "utf8",
      maxBuffer: 1 << 28,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

export function 집계(rev) {
  // 새 이름이 하나도 없으면 옛 이름으로 본다.
  let 차례 = 새판;
  const 새것 = 새판.filter((f) => 읽기(rev, f) !== null).length;
  if (새것 <= 1) 차례 = 옛판;

  const 문단들 = [];
  const 파일별 = [];
  for (const 이름 of 차례) {
    const 글 = 읽기(rev, 이름);
    if (글 === null) continue;
    let P = 0;
    let S = 0;
    for (const b of 덩어리들(글)) {
      if (!산문인가(b)) continue;
      const n = 문장수(b);
      P += 1;
      if (n < 4) S += 1;
      문단들.push({ 파일: 이름, 문장: n, 글: b.trim().replace(/\s+/g, " ") });
    }
    파일별.push({ 파일: 이름, 산문문단: P, 네문장미만: S });
  }
  return {
    대상: rev || "작업 트리",
    파일수: 파일별.length,
    산문문단: 문단들.length,
    네문장미만: 문단들.filter((p) => p.문장 < 4).length,
    파일별,
    문단들,
  };
}

const 인자 = process.argv.slice(2);
const 받기 = (이름) => {
  const i = 인자.indexOf(이름);
  return i >= 0 ? 인자[i + 1] : null;
};
const 결과 = 집계(받기("--rev"));

if (인자.includes("--json")) {
  const 내보낼 = { ...결과 };
  if (!인자.includes("--list")) delete 내보낼.문단들;
  console.log(JSON.stringify(내보낼, null, 2));
} else {
  console.log(`대상 ${결과.대상} · 파일 ${결과.파일수}개`);
  if (인자.includes("--detail")) {
    for (const f of 결과.파일별) {
      console.log(
        `  ${f.파일.padEnd(24)} 산문 ${String(f.산문문단).padStart(3)} · 4문장 미만 ${String(f.네문장미만).padStart(3)}`,
      );
    }
  }
  if (인자.includes("--list")) {
    for (const p of 결과.문단들) {
      console.log(`  ${p.문장}문장 [${p.파일}] ${p.글.slice(0, 70)}`);
    }
  }
  const 분포 = {};
  for (const p of 결과.문단들) 분포[p.문장] = (분포[p.문장] || 0) + 1;
  console.log(
    "  문장 수 분포 " +
      Object.keys(분포)
        .sort((a, b) => a - b)
        .map((k) => `${k}문장×${분포[k]}`)
        .join(" · "),
  );
  console.log(
    `  산문 문단 ${결과.산문문단}개 · 4문장 미만 ${결과.네문장미만}개`,
  );
}
