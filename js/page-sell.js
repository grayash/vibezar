import { mountLayout, h, toast, syncValidity } from './common.js';
import { getCatalog, listItems, createItem } from './store.js';
import { analyzeFiles, recommendPrice, won, thumbnail } from './analyze.js';
import { CONFIG } from './config.js';
import { loadPromptData, buildPrompt, parseAnswer, todayISO } from './sell-ai.js';

mountLayout();
const [catalog, promptData] = await Promise.all([getCatalog(), loadPromptData()]);
const $ = (id) => document.getElementById(id);
let report = null;
let files = [];
let ai = null; // 추천 프롬프트로 받아온 정보

// ── 단계 이동(브라우저 뒤로 가기와 연결) ──
const sections = [$('step1'), $('step2'), $('step3'), $('step4')];
function goto(n, push = true) {
  if (n > 2 && !report) n = 2;
  sections.forEach((s, i) => (s.hidden = i !== n - 1));
  [...$('steps').children].forEach((li, i) => (i === n - 1 ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current')));
  if (push) history.pushState({ step: n }, '', `sell.html#step${n}`);
  sections[n - 1].querySelector('h2, input, button')?.scrollIntoView({ block: 'nearest' });
}
history.replaceState({ step: 1 }, '', 'sell.html');
window.addEventListener('popstate', (e) => goto(e.state?.step || 1, false));
$('back0').addEventListener('click', () => goto(1));
$('back1').addEventListener('click', () => history.back());
$('back2').addEventListener('click', () => history.back());

// ── 1단계: 추천 프롬프트 ──
const promptText = buildPrompt(promptData, catalog);
$('prompt-intro').textContent = promptData.intro;
$('prompt-text').textContent = promptText;
$('copy-prompt').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(promptText); toast('프롬프트를 복사했어요. AI 도구에 붙여 넣으세요'); }
  catch { document.querySelector('.prompt-view').open = true; toast('복사가 막혀 있어요. 펼친 내용을 직접 복사해 주세요'); }
});
let parseTimer;
$('ai-answer').addEventListener('input', () => { clearTimeout(parseTimer); parseTimer = setTimeout(readAnswer, 250); });
function readAnswer() {
  const raw = $('ai-answer').value.trim();
  const status = $('ai-status'), list = $('ai-got');
  ai = null;
  $('next1').disabled = true;
  list.replaceChildren();
  if (!raw) { status.textContent = ''; return; }
  try {
    const r = parseAnswer(raw, catalog);
    ai = r.data;
    const ok = r.got.filter((g) => g.ok).length;
    status.textContent = `${r.got.length}개 중 ${ok}개 항목을 받아 왔어요.` + (r.warnings.length ? ' ' + r.warnings.join(' ') : '');
    status.classList.toggle('warn', r.warnings.length > 0);
    list.replaceChildren(...r.got.map((g) => h('li', { class: g.ok ? 'ok' : 'miss' },
      h('span', { 'aria-hidden': 'true' }, g.ok ? '✓' : '–'), h('span', {}, g.label),
      h('span', { class: 'visually-hidden' }, g.ok ? ' 받음' : ' 없음'))));
    $('next1').disabled = false;
  } catch (err) {
    status.textContent = err.message;
    status.classList.add('warn');
  }
}
$('next1').addEventListener('click', () => goto(2));
$('skip1').addEventListener('click', () => { ai = null; goto(2); });

// ── 1단계: 파일 받기 ──
const drop = $('drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
drop.addEventListener('drop', async (e) => {
  e.preventDefault();
  const list = await filesFromDrop(e.dataTransfer);
  handle(list);
});
$('files').addEventListener('change', (e) => handle([...e.target.files]));
$('folder').addEventListener('change', (e) => handle([...e.target.files]));

async function filesFromDrop(dt) {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...dt.files];
  const out = [];
  const walk = (entry, path) => new Promise((res) => {
    if (entry.isFile) entry.file((f) => { Object.defineProperty(f, 'webkitRelativePath', { value: path + f.name }); out.push(f); res(); }, res);
    else {
      const reader = entry.createReader();
      const readAll = () => reader.readEntries(async (batch) => {
        if (!batch.length) return res();
        for (const b of batch) await walk(b, path + entry.name + '/');
        readAll();
      }, res);
      readAll();
    }
  });
  for (const en of entries) await walk(en, '');
  return out;
}

const IGNORE = /(^|\/)(node_modules|\.git|dist|build|\.next|__pycache__)\//;
async function handle(list) {
  const status = $('file-status');
  list = list.filter((f) => !IGNORE.test(f.webkitRelativePath || f.name) && !/(^|\/)\.DS_Store$/.test(f.name));
  if (!list.length) { status.textContent = '올릴 파일이 없어요.'; return; }
  if (list.length > CONFIG.maxFiles) { status.textContent = `파일이 너무 많아요(${list.length}개). ${CONFIG.maxFiles}개 이하로 골라 주세요.`; return; }
  const big = list.find((f) => f.size > CONFIG.maxFileSizeMB * 1024 * 1024);
  if (big) { status.textContent = `「${big.name}」이(가) ${CONFIG.maxFileSizeMB}MB보다 커요.`; return; }
  status.textContent = `파일 ${list.length}개 분석 중…`;
  files = list;
  report = await analyzeFiles(list, catalog);
  status.textContent = '';
  showReport();
  goto(3);
}

// ── 3단계: 자동 검사 결과 ──
function showReport() {
  const r = report;
  const cat = catalog.categories.find((c) => c.id === r.category);
  const rows = [];
  const blocked = r.secrets.length || r.envFiles.length;

  rows.push(row(cat ? cat.icon : '❓', '분류',
    cat ? `${cat.name}로 분류했어요 (확신도 ${r.confidence}%)` : '분류할 단서가 부족해요. 다음 단계에서 직접 골라 주세요.',
    r.ranked.length > 1 ? `다른 후보: ${r.ranked.slice(1).map(([id]) => catalog.categories.find((c) => c.id === id).name).join(', ')}` : null));
  rows.push(row('📦', '구성', `파일 ${r.fileCount}개 · ${r.totalBytes < 1048576 ? Math.max(1, Math.round(r.totalBytes / 1024)) + 'KB' : (r.totalBytes / 1048576).toFixed(1) + 'MB'} · 코드 ${r.lines.toLocaleString()}줄 · 이미지 ${r.images.length}개`));
  if (r.tags.length) rows.push(row('🏷️', '감지한 기술', r.tags.join(', ')));

  if (blocked) {
    const lines = [
      ...r.envFiles.map((p) => `${p} — 환경 변수(.env) 파일`),
      ...r.secrets.map((s) => `${s.path} ${s.line}번째 줄 — ${s.label}`)
    ];
    const li = row('⛔', '비밀값이 들어 있어요', '아래 항목을 지우거나 가린 뒤 다시 올려 주세요. 판매하면 다른 사람이 내 계정을 쓸 수 있어요.', lines.slice(0, 8).join('\n'));
    li.classList.add('bad');
    rows.push(li);
  } else {
    rows.push(row('🛡️', '비밀키 검사 통과', 'API 키·토큰·비밀번호·.env 파일이 발견되지 않았어요.'));
  }
  if (r.risky.length) {
    const li = row('⚠️', `주의할 동작 ${r.risky.length}곳`, '판매는 할 수 있지만, 상세 페이지에 구매자용 안내로 표시돼요.',
      r.risky.slice(0, 6).map((x) => `${x.path} ${x.line}번째 줄 — ${x.label}`).join('\n'));
    li.classList.add('warn');
    rows.push(li);
  } else {
    rows.push(row('✅', '위험 코드 검사 통과', '명령 실행·파일 삭제·eval 같은 동작이 발견되지 않았어요.'));
  }
  if (ai?.security.externalCalls.length) rows.push(row('🌐', '외부 연결 (AI 정리)', ai.security.externalCalls.join(', ')));
  $('results').replaceChildren(...rows);
  $('next2').disabled = !!blocked;
  $('next2').textContent = blocked ? '비밀값을 지운 뒤 진행할 수 있어요' : '다음';
}

function row(icon, title, text, sub) {
  return h('li', {},
    h('span', { class: 'ico', 'aria-hidden': 'true' }, icon),
    h('div', {}, h('strong', {}, title), h('p', {}, text), sub ? h('p', { class: 'muted small', style: null }, ...sub.split('\n').flatMap((l, i) => i ? [h('br'), l] : [l])) : null));
}

$('next2').addEventListener('click', () => { fillForm(); goto(4); });

// ── 4단계: 상품 정보·가격 ──
const form = $('step4');
form.verifiedAt.max = todayISO();
const validateAll = syncValidity(form);

$('category').append(...catalog.categories.map((c) => h('option', { value: c.id }, `${c.icon} ${c.name}`)));
$('licenses').append(...catalog.licenses.map((l, i) =>
  h('label', {}, h('input', { type: 'radio', name: 'license', value: l.id, checked: i === 1, required: true }),
    h('span', {}, h('b', {}, l.name), ' — ', l.desc))));
$('sources').append(...catalog.imageSources.map((s) =>
  h('label', {}, h('input', { type: 'radio', name: 'imageSource', value: s.id }), h('span', {}, s.name))));
$('sources').addEventListener('change', () => { $('ai-tool-field').hidden = form.imageSource.value !== 'ai'; });

function fillForm() {
  form.category.value = ai?.category || report.category || catalog.categories[0].id;
  const tags = [...new Set([...(ai?.tags || []), ...report.tags])].slice(0, 6);
  if (!form.tags.value) form.tags.value = tags.join(', ');
  if (ai) {
    const set = (el, v) => { if (v && !el.value) el.value = v; };
    set(form.title, ai.title); set(form.summary, ai.summary); set(form.madeWith, ai.madeWith);
    set(form.forWho, ai.forWho); set(form.steps, ai.steps.join('\n')); set(form.needs, ai.needs.join(', '));
    if (ai.verifiedAt) form.verifiedAt.value = ai.verifiedAt;
    const extra = [ai.includes.length && `파일 설명 ${ai.includes.length}개`, (ai.spec.goal || ai.spec.rebuild) && '설계서'].filter(Boolean);
    $('extra-note').textContent = extra.length ? `AI가 정리한 ${extra.join('·')}도 함께 등록돼요.` : '';
    $('more-state').textContent = '— AI가 채웠어요';
  }
  if (!form.verifiedAt.value) form.verifiedAt.value = todayISO();
  const hasImages = report.images.length > 0;
  $('image-source').hidden = !hasImages;
  form.querySelectorAll('[name=imageSource]').forEach((r) => (r.required = hasImages));
  updatePrice();
}

async function updatePrice() {
  const cat = catalog.categories.find((c) => c.id === form.category.value);
  const similar = (await listItems({ category: cat.id })).map((it) => it.price);
  const rec = recommendPrice(report, cat, similar);
  $('price-basis').textContent = rec.basis;
  const pick = $('price-pick');
  const opts = [['빠른 판매', rec.low], ['추천', rec.mid], ['프리미엄', rec.high]];
  pick.replaceChildren(...opts.map(([label, v]) =>
    h('button', { type: 'button', 'aria-pressed': 'false', 'data-v': v }, h('small', {}, label), won(v))));
  setPrice(rec.mid);
}
function setPrice(v) {
  form.price.value = v;
  [...$('price-pick').children].forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === Number(v))));
  showMoney();
}
function showMoney() {
  const p = Number(form.price.value) || 0;
  const fee = Math.round(p * CONFIG.platformFeeRate);
  $('money').replaceChildren(
    h('dt', {}, `수수료 (${CONFIG.platformFeeRate * 100}%)`), h('dd', {}, won(fee)),
    h('dt', {}, '판매 1건당 내 수익'), h('dd', {}, won(p - fee)));
}
$('price-pick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setPrice(b.dataset.v); });
form.price.addEventListener('input', () => { setPrice(form.price.value); });
form.category.addEventListener('change', updatePrice);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (form.verifiedAt.value > todayISO()) form.verifiedAt.setCustomValidity('미래 날짜'); else form.verifiedAt.setCustomValidity('');
  if (!validateAll()) { toast('빠진 항목을 확인해 주세요'); return; }
  const src = catalog.imageSources.find((s) => s.id === form.imageSource?.value);
  let preview = report.previewCode ? { type: 'code', ...report.previewCode } : { type: 'none' };
  if (report.images.length && (!report.previewCode || form.category.value === 'image-asset')) {
    try { preview = { type: 'image', src: await thumbnail(report.images[0]) }; } catch { /* 미리보기 생략 */ }
  }
  try {
    const item = await createItem({
      title: form.title.value.trim(),
      summary: form.summary.value.trim(),
      category: form.category.value,
      tags: form.tags.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6),
      license: form.license.value,
      price: Number(form.price.value),
      imageSource: src ? (src.id === 'ai' && form.aiTool.value.trim() ? `AI 생성 (${form.aiTool.value.trim()})` : src.name) : null,
      stats: { files: report.fileCount, lines: report.lines },
      preview,
      previewNote: '미리보기는 원본 일부이며, 비밀값처럼 보이는 부분은 자동으로 가렸어요.',
      details: {
        madeWith: form.madeWith.value.trim(),
        verifiedAt: form.verifiedAt.value,
        forWho: form.forWho.value.trim(),
        steps: form.steps.value.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 8),
        needs: form.needs.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
        includes: ai?.includes || [],
        spec: ai && (ai.spec.goal || ai.spec.rebuild) ? ai.spec : null,
        checks: {
          secrets: 'pass',
          risky: report.risky.map((x) => x.label).filter((v, i, a) => a.indexOf(v) === i),
          externalCalls: ai?.security.externalCalls || [],
          notes: ai?.security.notes || '',
          at: todayISO()
        }
      }
    });
    files = []; report = null;
    location.href = `item.html?id=${encodeURIComponent(item.id)}`;
  } catch (err) {
    toast(err.message);
  }
});
