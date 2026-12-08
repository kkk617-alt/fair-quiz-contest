import 'server-only';

/**
 * 보낸 양식에서 글을 꺼낸다 (DESIGN 8.2절 공통 규칙).
 *
 * `FormData.get()` 은 글이 아니라 **파일**을 돌려줄 수도 있다. 그때 `String(...)` 을 씌우면
 * `"[object File]"` 라는 글이 조용히 DB 에 들어간다. 그래서 글이 아니면 **받지 않는다.**
 *
 * 다듬기(`trim`)는 여기서 하지 않는다. 자료(`source_text`)는 글자 하나까지 그대로 두어야
 * 승인 조건 ②의 「자료 안에 그대로 있다」가 뜻대로 동작한다(공고 2.5절 3번).
 */
export function formText(form: FormData, name: string): string | null {
  const value = form.get(name);
  if (value === null) return '';
  return typeof value === 'string' ? value : null;
}
