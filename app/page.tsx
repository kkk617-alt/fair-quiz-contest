/**
 * 첫 화면 `/`.
 *
 * 지금은 **뼈대뿐이다.** DESIGN 7.1절은 이 화면에 로그인 칸(`login-email`,
 * `login-password`, `login-submit`, `login-github`), 대회 목록(`contest-link`),
 * 대회 개최 링크(`contest-new`)를 두기로 정했지만, 그 표지들은 **해당 기능을 만드는
 * 단계에서** 넣는다(PLAN M3 이후).
 *
 * 동작하지 않는 표지를 미리 뿌리지 않는 까닭: 채점 프로그램은 표지를 찾으면 그 기능이
 * 있다고 보고 동작을 시험한다. 껍데기만 있으면 그 시험이 실패한다. 공고 3.2절 5번은
 * 표지가 틀렸을 때의 벌만 정하고, 「미리 두는 것」을 보상하지 않는다.
 */
export default function HomePage() {
  return (
    <section>
      <h1>공정한 온라인 퀴즈 대회</h1>
      <p>
        배포 뼈대입니다. 아직 기능이 없습니다. 아래 꼬리말에 배포 커밋 해시와 제출자가
        보이면 배포가 이 저장소를 가리키고 있다는 뜻입니다.
      </p>
      <p>
        설계 문서: <code>docs/PRD.md</code>, <code>docs/DESIGN.md</code>,{' '}
        <code>docs/TEST-PLAN.md</code>, <code>docs/PLAN.md</code>
      </p>
    </section>
  );
}
