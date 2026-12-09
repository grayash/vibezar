import { mountLayout, card, h, setMeta } from './common.js';
import { getCatalog, listItems, allRatings } from './store.js';

mountLayout();
const catalog = await getCatalog();
const ratings = await allRatings();
const form = document.getElementById('filters');
const params = new URLSearchParams(location.search);
const state = { cat: params.get('cat') || '', q: params.get('q') || '', sort: params.get('sort') || 'new' };
form.q.value = state.q; form.sort.value = state.sort; form.cat.value = state.cat;

const chips = document.getElementById('chips');
// 칩은 HTML에 정적 링크로 들어 있다(검색엔진용). 현재 분야만 표시하고 클릭은 페이지 안에서 처리한다.
chips.querySelectorAll('a[data-cat]').forEach((a) => (a.dataset.cat === state.cat ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
chips.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-cat]');
  if (!a) return;
  e.preventDefault();
  state.cat = a.dataset.cat;
  chips.querySelectorAll('a').forEach((x) => (x === a ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
  render(true);
});

let t;
form.q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { state.q = form.q.value; render(true); }, 250); });
form.sort.addEventListener('change', () => { state.sort = form.sort.value; render(true); });
form.addEventListener('submit', (e) => { e.preventDefault(); state.q = form.q.value; render(true); });
window.addEventListener('popstate', () => location.reload());

async function render(push) {
  if (push) {
    const p = new URLSearchParams();
    if (state.cat) p.set('cat', state.cat);
    if (state.q) p.set('q', state.q);
    if (state.sort !== 'new') p.set('sort', state.sort);
    history.replaceState(null, '', 'browse.html' + (p.size ? '?' + p : ''));
  }
  const cat = catalog.categories.find((c) => c.id === state.cat);
  const heading = cat ? `${cat.name} 결과물` : 'AI 개발 결과물 둘러보기';
  document.getElementById('title').textContent = heading;
  document.getElementById('page-desc').textContent = cat ? cat.desc : '웹앱, AI 에이전트, 게임, UI, 이미지 에셋까지 분야와 검색어로 찾아보세요.';
  setMeta({
    title: cat ? `${cat.name} — AI 바이브 코딩 결과물 | Vibezar` : 'AI 개발 결과물 둘러보기 — 웹앱·스킬·게임·에셋 | Vibezar',
    description: cat ? `${cat.desc}. Vibezar에서 AI로 만든 ${cat.name} 결과물을 미리보고 구매하세요.` : null,
    path: cat ? `browse.html?cat=${cat.id}` : 'browse.html'
  });
  const items = await listItems({ category: state.cat, q: state.q, sort: state.sort });
  document.getElementById('count').textContent = `${items.length}개 상품`;
  const list = document.getElementById('list');
  list.replaceChildren(...(items.length ? items.map((it) => card(it, catalog, ratings))
    : [h('li', { class: 'empty-state' }, '조건에 맞는 상품이 없어요. 검색어를 바꿔 보세요.')]));
}
render(false);
