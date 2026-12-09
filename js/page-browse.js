import { mountLayout, card, h } from './common.js';
import { getCatalog, listItems } from './store.js';

mountLayout();
const catalog = await getCatalog();
const form = document.getElementById('filters');
const params = new URLSearchParams(location.search);
const state = { cat: params.get('cat') || '', q: params.get('q') || '', sort: params.get('sort') || 'new' };
form.q.value = state.q; form.sort.value = state.sort; form.cat.value = state.cat;

const chips = document.getElementById('chips');
const chipLink = (id, label) => h('a', { href: '#', 'data-cat': id, 'aria-current': state.cat === id ? 'true' : null }, label);
chips.append(chipLink('', '전체'), ...catalog.categories.map((c) => chipLink(c.id, `${c.icon} ${c.name}`)));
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
  document.getElementById('title').textContent = cat ? cat.name : '둘러보기';
  document.title = `${cat ? cat.name : '둘러보기'} — 바이브마켓`;
  const items = await listItems({ category: state.cat, q: state.q, sort: state.sort });
  document.getElementById('count').textContent = `${items.length}개 상품`;
  const list = document.getElementById('list');
  list.replaceChildren(...(items.length ? items.map((it) => card(it, catalog))
    : [h('li', { class: 'empty-state' }, '조건에 맞는 상품이 없어요. 검색어를 바꿔 보세요.')]));
}
render(false);
