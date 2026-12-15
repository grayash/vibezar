# Vibezar (구 바이브마켓) — 프로젝트 설명서

## 목적
AI 바이브 코딩으로 만든 결과물(웹앱·AI 에이전트·게임·UI·자동화·이미지 에셋·이펙트·데이터셋)을 사고파는 마켓 MVP.
핵심 기능: ① 판매 등록(자동 분류·비밀키 검사·가격 추천) ② 둘러보기·미리보기·분야별 추천 ③ 구매(장바구니·구매 요청, 결제는 다음 단계) + 좋아요·별점·후기.

## 배포 주소
- 예정 도메인: https://vibezar.com (canonical·og·sitemap 모두 이 주소 기준, data/site.json의 domain)
- 현재 미리보기: Claude 아티팩트 「Vibezar — AI 바이브 코딩 마켓」(slug 7e69d9ad-5317-40db-9c7c-60a906667a20)

## 파일 구조
- src/*.html — 페이지 본문만. 직접 루트 HTML을 고치지 말고 여기 고친 뒤 `python3 tools/build.py`
- tools/build.py — 공통 head(SEO·og·CSP·JSON-LD)·머리말·꼬리말을 붙여 루트 HTML, sitemap.xml, robots.txt, manifest 생성
- data/site.json — 사이트 이름, 페이지별 제목·설명, 메뉴, FAQ (문구는 여기서만 수정)
- data/categories.json — 분야·라이선스·이미지 출처, data/sample-items.json — 예시 상품 24개(분야당 3개, 기본 좋아요 수 likes), data/sample-reviews.json — 예시 후기(모두 '예시' 표시)
- js/ — config.js(사이트 설정·Supabase 공개 키), common.js(공통 동작·카드·setMeta), store.js(저장소: shared/readonly/demo 3모드), page-*.js, vendor/supabase.js(supabase-js 2.120.0 UMD, CSP 때문에 직접 포함)
- supabase/ — README.md(설정 메모), seed.sql(예시 데이터)
- css/style.css — 디자인 토큰과 전체 스타일 (Tripo 스튜디오 참고: 어두운 무대 + 노란 강조, 알약형 메뉴)
- img/ — favicon.svg, icons.svg(선 아이콘 스프라이트), icon-192/512, apple-touch-icon, og.png

## 건드리면 안 되는 것
- localStorage 키(vm.items·purchases·feedback·me·cart·likes·reviews) — 바꾸면 기존 체험 기록이 사라짐
- CSP: 인라인 스크립트·인라인 style 속성 금지(JSON-LD 데이터 블록만 예외)
- 예시 상품은 구조화 데이터(Product)를 넣지 않음, sitemap에도 넣지 않음

## 현재 상태 (2026-12-09)
- 이름을 Vibezar로 변경, 도메인 vibezar.com 기준 SEO 구성(제목·설명·canonical·og·twitter·JSON-LD WebSite/Organization/FAQPage/CollectionPage/Product·BreadcrumbList, sitemap, robots, manifest, 404)
- Tripo 스타일 디자인 적용(다크 히어로+검색 카드, 칩, 둥근 갤러리 카드), 라이트/다크 모두 지원
- 남은 일: 도메인 구매·호스팅(정적 호스팅 + 404.html 지정), Google Search Console 등록·sitemap 제출, Supabase 연결, 결제(Stripe Connect)
- 2026-12-09 추가: 장바구니(cart.html), 좋아요(카드·상세, 내 보관함 목록), 별점·후기(구매 요청한 사람만 작성, 상세에 평균·목록), 상품별 개별 표지(상품 id로 색 결정 + 분야 아이콘), 홈 분야별 추천 자동 전환(7초, 멈춤 버튼·마우스/키보드 진입 시 멈춤·움직임 줄이기 설정 시 정지), 판매 안내 문구 간소화
- 2026-12-09 Supabase 연결: 프로젝트 vibezar(서울) 생성, 테이블 7개(profiles·items·likes·cart_items·purchases·reviews·feedback) 모두 RLS, 예시 상품 24·후기 12 시드. 익명 로그인이 꺼져 있어 현재 '읽기 전용' 모드(상품·후기·좋아요 수는 서버, 쓰기는 브라우저). 서버에 닿지 않으면(Claude 미리보기 등) 자동 체험 모드.
- 예시 상품에 상세 정보(이런 분께·들어 있는 파일·사용 방법·준비물) 추가, 상세 페이지에 카드로 표시
- 남은 일: 익명 로그인 켜기(사용자 승인 필요), 공개 임시 주소 배포(GitHub 저장소 생성이 자동 승인에서 막힘 → 사용자 승인 필요)

## 임시 공개 주소 (2026-12-09)
- https://grayash.github.io/vibezar/ (GitHub Pages, 저장소 grayash/vibezar, main 브랜치 루트)
- 서버 연결 확인됨(readonly 모드: 서버 목록 읽기, 좋아요·장바구니·후기는 브라우저 저장). 익명 로그인은 꺼 둠.
- 수정 후 `python3 tools/build.py` → 커밋 → `git push`로 반영.

## 2026-12-15 판매 전 추천 프롬프트 + 신뢰 정보
- 판매 등록이 4단계로 바뀜: ① AI 정보(추천 프롬프트 복사 → 판매자가 만든 AI 도구에 붙여 넣기 → 답변 붙여 넣기, 건너뛰기 가능) ② 파일 ③ 자동 검사 ④ 입력
- 프롬프트 문구: data/sell-prompt.json (분야 목록·오늘 날짜는 자동으로 채움). 답변 읽기·검증: js/sell-ai.js
- 받아오는 항목: 이름·소개·분야·태그·만든 도구·작동 확인 날짜·이런 분께·파일 설명·사용 방법·준비물·설계서(목표·기능·구조·다시 만드는 지시문)·보안(외부 연결·주의할 동작·안내)
- 자동 검사에 '위험 코드 검사'(eval·명령 실행·파일 삭제·원격 스크립트·쿠키 읽기) 추가 — 막지 않고 상세에 표시
- 상세 페이지 '신뢰 정보'(만든 도구·작동 확인·검사 결과·외부 연결), '설계서' 카드. 카드에 작동 확인 며칠 전 표시. 확인 후 90일(config.js staleDays) 지나면 '오래됨'
- 둘러보기 정렬에 '최근 작동 확인순'
- 새 정보는 items.details(jsonb)에 저장해 DB 구조 변경 없음
- 서버 예시 상품 갱신 SQL은 supabase/seed.sql 끝에 있음. 2026-12-15 Supabase 도구 인증 오류로 서버 반영 못 함 → 사이트가 예시 파일 내용으로 채워 보여 줌(store.js). 도구가 복구되면 seed.sql 끝부분 실행
- 다음 후보: 태그 '급상승' 칸, 업데이트 알림·업데이트 포함 판매
