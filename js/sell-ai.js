// 판매 전 추천 프롬프트 — 문구는 data/sell-prompt.json, 여기서는 채우기·답변 읽기만 한다.
const base = new URL('../data/', import.meta.url);

let cache;
export async function loadPromptData() {
  if (!cache) cache = await (await fetch(new URL('sell-prompt.json', base))).json();
  return cache;
}

export const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function buildPrompt(data, catalog) {
  const cats = catalog.categories.map((c) => `${c.id}(${c.name})`).join(', ');
  return data.prompt.join('\n').replaceAll('{{CATEGORIES}}', cats).replaceAll('{{TODAY}}', todayISO());
}

// ── 답변 읽기: 코드 블록·앞뒤 말이 섞여도 JSON 부분만 찾아 검증한다 ──
const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v, n, max) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

function extractJSON(raw) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf('{'), end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('답변에서 { … } 형식의 정보를 찾지 못했어요. AI 답변 전체를 그대로 붙여 넣어 주세요.');
  try { return JSON.parse(body.slice(start, end + 1)); }
  catch { throw new Error('답변 형식이 조금 깨져 있어요. AI에게 "JSON만 다시 보내 줘"라고 요청한 뒤 붙여 넣어 주세요.'); }
}

export function parseAnswer(raw, catalog) {
  const j = extractJSON(String(raw || ''));
  const catIds = catalog.categories.map((c) => c.id);
  const date = str(j.verifiedAt, 10);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && date <= todayISO() ? date : '';
  const s = j.spec || {}, sec = j.security || {};
  const out = {
    title: str(j.title, 40),
    summary: str(j.summary, 80),
    category: catIds.includes(j.category) ? j.category : '',
    tags: arr(j.tags, 6, 20),
    madeWith: str(j.madeWith, 60),
    verifiedAt: validDate,
    forWho: str(j.forWho, 160),
    includes: (Array.isArray(j.includes) ? j.includes : [])
      .map((f) => ({ path: str(f?.path, 120), desc: str(f?.desc, 120) })).filter((f) => f.path).slice(0, 12),
    steps: arr(j.steps, 8, 160),
    needs: arr(j.needs, 8, 60),
    spec: { goal: str(s.goal, 300), features: arr(s.features, 10, 120), structure: text(s.structure, 1200), rebuild: text(s.rebuild, 2000) },
    security: {
      secretsFound: arr(sec.secretsFound, 10, 120),
      externalCalls: arr(sec.externalCalls, 10, 120),
      risky: arr(sec.risky, 10, 160),
      notes: str(sec.notes, 300)
    }
  };
  // 받아온 항목 목록(화면에 보여 줄 용도)
  const got = [
    ['상품 이름', out.title], ['한 줄 소개', out.summary], ['분야', out.category], ['태그', out.tags.length && `${out.tags.length}개`],
    ['만든 도구', out.madeWith], ['작동 확인 날짜', out.verifiedAt], ['이런 분께', out.forWho],
    ['파일 설명', out.includes.length && `${out.includes.length}개`], ['사용 방법', out.steps.length && `${out.steps.length}단계`],
    ['준비물', out.needs.length && `${out.needs.length}개`], ['설계서', out.spec.goal || out.spec.rebuild ? '있음' : ''],
    ['외부 연결', `${out.security.externalCalls.length}곳`]
  ];
  const warnings = [];
  if (j.category && !out.category) warnings.push('분야 id를 알아보지 못해 자동 분류를 쓸게요.');
  if (j.verifiedAt && !out.verifiedAt) warnings.push('작동 확인 날짜 형식이 맞지 않아요. 등록할 때 직접 골라 주세요.');
  if (out.security.secretsFound.length) warnings.push(`AI가 비밀값이 든 파일을 찾았어요: ${out.security.secretsFound.join(', ')} — 지우거나 가린 뒤 파일을 올려 주세요.`);
  return { data: out, got: got.map(([k, v]) => ({ label: k, ok: !!v, value: v || '' })), warnings };
}

// 확인한 지 며칠 지났는지
export function daysSince(date) {
  if (!date) return null;
  return Math.max(0, Math.floor((Date.parse(todayISO()) - Date.parse(date)) / 86400000));
}
