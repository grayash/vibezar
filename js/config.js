// 사이트 공통 설정 — 문구·주소는 여기서만 바꾼다
export const CONFIG = {
  siteName: 'Vibezar',
  tagline: 'AI로 만든 개발 결과물을 사고파는 바이브 코딩 마켓',
  domain: 'https://vibezar.com',
  // 의견 받기: 비워 두면 사이트 안의 의견 보내기 창을 쓴다
  feedbackUrl: '',
  // Supabase 연결 정보 — 비어 있으면 '체험 모드'(이 기기 브라우저에만 저장)
  // 공개용(publishable) 키 — 브라우저에 노출돼도 되는 키이며, 데이터 보호는 DB의 행 단위 보안 규칙(RLS)이 맡는다
  supabaseUrl: 'https://qdwuilyhdmsqzuozsuyd.supabase.co',
  supabaseKey: 'sb_publishable_CnZQYYQ-a45Hjx-Zevcf2g_9yBcpA0y',
  staleDays: 90, // 작동 확인 후 이 날짜가 지나면 '오래됨' 표시
  platformFeeRate: 0.15,
  currency: 'KRW',
  maxFileSizeMB: 20,
  maxFiles: 300
};

export const isDemo = () => !CONFIG.supabaseUrl || !CONFIG.supabaseKey;
