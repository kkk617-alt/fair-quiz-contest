'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * 남은 시간과 화면 이탈 기록 (DESIGN 9.4절·9.5절).
 *
 * **시각의 기준은 서버다** (공고 2.2절 5번). 서버가 내려준 `serverNowIso` 와 브라우저 시계의
 * 차이를 기억해 그 차이만큼 보정한 시각으로 남은 시간을 그리고, 30초마다
 * `GET /api/attempts/[id]/clock` 으로 다시 맞춘다. 브라우저 시계를 바꿔도 **판정은
 * 달라지지 않는다** — 지각은 제출 때 DB 안의 `now() - started_at` 으로 정해진다.
 * 여기 보이는 숫자는 안내일 뿐이다.
 *
 * **남은 시간이 0이 되어도 아무것도 없애지 않는다.** 문항·선택지·제출 단추는 그대로 두고
 * 글귀만 바뀐다. 채점 프로그램이 시작 뒤 약 315초에 이 화면에서 답을 고르고 제출하기
 * 때문이다(공고 2.2절 5번 12/04 보완, 2.6.10항).
 */

const RESYNC_MS = 30_000;

type Props = {
  attemptId: string;
  startedAtIso: string;
  serverNowIso: string;
  limitSeconds: number;
  initialLeaveCount: number;
};

export function AttemptClock({
  attemptId,
  startedAtIso,
  serverNowIso,
  limitSeconds,
  initialLeaveCount,
}: Props) {
  /** 서버 시각 − 브라우저 시각. 처음 그릴 때는 `null` 이라 숫자를 쓰지 않는다. */
  const offsetRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [leaveCount, setLeaveCount] = useState(initialLeaveCount);

  /* ---- 남은 시간 ---- */
  useEffect(() => {
    const startedAt = new Date(startedAtIso).getTime();
    const serverNow = new Date(serverNowIso).getTime();
    if (Number.isNaN(startedAt) || Number.isNaN(serverNow)) return;

    // 서버가 이 화면을 그린 순간을 기준으로 차이를 잡는다.
    offsetRef.current = serverNow - Date.now();

    const tick = () => {
      const offset = offsetRef.current ?? 0;
      setElapsed(Math.floor((Date.now() + offset - startedAt) / 1000));
    };
    tick();

    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtIso, serverNowIso]);

  /* ---- 서버 시각으로 다시 맞춘다 ---- */
  useEffect(() => {
    let cancelled = false;

    const resync = async () => {
      try {
        const response = await fetch(`/api/attempts/${attemptId}/clock`, { cache: 'no-store' });
        if (!response.ok) return;
        const body: unknown = await response.json();
        if (cancelled || typeof body !== 'object' || body === null) return;
        const serverNow = (body as { server_now?: unknown }).server_now;
        if (typeof serverNow !== 'string') return;
        const parsed = new Date(serverNow).getTime();
        if (!Number.isNaN(parsed)) offsetRef.current = parsed - Date.now();
      } catch {
        // 못 맞췄으면 지금 차이를 그대로 쓴다. 화면의 숫자는 안내일 뿐이다.
      }
    };

    const timer = window.setInterval(resync, RESYNC_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [attemptId]);

  /* ---- 화면 이탈 기록 ---- */
  useEffect(() => {
    // 「이미 벗어난 상태」를 들고 있다가 **돌아온 뒤 다시 벗어날 때만** 보낸다.
    // `visibilitychange` 와 `blur` 가 거의 동시에 오는 경우를 한 번으로 센다(DESIGN 9.5절).
    let away = false;
    let cancelled = false;

    const report = async () => {
      try {
        const response = await fetch(`/api/attempts/${attemptId}/leave`, {
          method: 'POST',
          cache: 'no-store',
          // 탭을 옮기는 중에도 요청이 끊기지 않게 한다. 본문은 **보내지 않는다** —
          // 몇 번인지는 서버가 정한다.
          keepalive: true,
        });
        if (!response.ok || cancelled) return;
        const body: unknown = await response.json();
        const next = (body as { leave_count?: unknown }).leave_count;
        if (typeof next === 'number') setLeaveCount(next);
      } catch {
        // 기록하지 못했다. 막지 않는다(공고 2.2절 8번은 기록만 요구한다).
      }
    };

    const onLeave = () => {
      if (away) return;
      away = true;
      void report();
    };
    const onReturn = () => {
      away = false;
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onLeave();
      else onReturn();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onLeave);
    window.addEventListener('focus', onReturn);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onLeave);
      window.removeEventListener('focus', onReturn);
    };
  }, [attemptId]);

  const remaining = elapsed === null ? null : limitSeconds - elapsed;
  // 이 값은 **안내용**이다. 지각 판정은 DB 가 버리지 않은 경과로 한다(`> 300`).
  // 화면의 숫자는 1초 눈금(`Math.floor`)이라 `<= 0` 으로도 `< 0` 으로도 **경계를 정확히
  // 가릴 수 없다** — 정확히 300초는 지각이 아니고, 300.7초는 지각인데 둘 다 `0` 으로
  // 보인다. 그래서 비교를 고치는 대신 **글에서 단정을 뺐다**
  // 〔2026-12-09 고침, 고치기 전 판은 커밋 `f392ab2`〕.
  const over = remaining !== null && remaining <= 0;

  return (
    <div className="clock">
      <p className={over ? 'clock-over' : 'clock-left'} role="status">
        {remaining === null
          ? '남은 시간을 서버 시각으로 맞추고 있습니다…'
          : over
            ? '제한 시간 300초가 끝나갑니다. 지금 낸 답은 지각으로 처리될 수 있습니다(판정은 서버 시각으로 합니다). 문항과 제출 단추는 그대로 쓸 수 있습니다.'
            : `남은 시간 ${Math.floor(remaining / 60)}분 ${remaining % 60}초 (서버 시각 기준)`}
      </p>
      <p className="muted">
        응시 화면을 {leaveCount}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.
      </p>
    </div>
  );
}
