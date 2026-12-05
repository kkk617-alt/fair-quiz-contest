import type { NextConfig } from 'next';

// DESIGN 3.1절: Node.js 런타임을 쓴다(Edge 아님). secret 키를 쓰는 서버 클라이언트와
// 시각 처리를 단순하게 두기 위한 결정이다.
const nextConfig: NextConfig = {
  // 타입 오류를 빌드에서 무시하지 않는다. 공고 3.2절 5번의 표지 철자 사고와
  // 서버 전용 모듈의 클라이언트 유출(DESIGN 5.5절)을 빌드 단계에서 잡으려면 켜 두어야 한다.
  typescript: { ignoreBuildErrors: false },
  // Next.js 16은 빌드 중 ESLint 실행을 더 이상 하지 않는다(`eslint` 설정 키가 없어졌다).
  // 그래서 린트는 `npm run lint`로 따로 돌린다.
};

export default nextConfig;
