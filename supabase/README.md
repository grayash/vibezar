# Supabase (프로젝트 vibezar · 서울 ap-northeast-2 · ref qdwuilyhdmsqzuozsuyd)

- 스키마·보안 규칙: 마이그레이션 `vibezar_core_schema` (아래 schema.sql과 같은 내용)
- 예시 데이터: seed.sql (상품 24개·후기 12개, 모두 is_sample = true)
- 브라우저에는 공개용(publishable) 키만 둔다. service_role 키는 절대 코드에 넣지 않는다.
- 쓰기(좋아요·장바구니·구매 요청·후기·상품 등록)는 익명 로그인 사용자 본인 행만 RLS로 허용.
  → 대시보드 Authentication › Sign In / Providers 에서 "Allow anonymous sign-ins"를 켜야 공유 쓰기가 동작한다.
  꺼져 있으면 사이트는 자동으로 '읽기 전용'(쓰기는 브라우저 저장)으로 동작한다.
- item_stats() 는 SECURITY DEFINER 로 좋아요 수·평점 집계만 공개한다(개별 사용자 정보 없음). 보안 점검 경고 2건은 의도된 것.
