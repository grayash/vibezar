import { mountLayout, card } from './common.js';
import { getCatalog, listItems, allRatings } from './store.js';

mountLayout();
const catalog = await getCatalog();
const [items, ratings] = await Promise.all([listItems({ sort: 'new' }), allRatings()]);

// 새로 올라온 분야별 추천 — 분야를 자동으로 돌아가며 최신 결과물 4개씩 보여 준다
const ROTATE_MS = 7000;
const cats = catalog.categories.filter((c) => items.some((it) => it.category === c.id));
const tabs = [...document.querySelectorAll('#rec-tabs [role="tab"]')];
const grid = document.getElementById('latest');
const more = document.getElementById('rec-more');
const panel = document.getElementById('rec-panel');
const toggle = document.getElementById('rec-toggle');
const bar = document.getElementById('rec-progress');
const section = document.getElementById('rec');
bar.style.setProperty('--rec-ms', `${ROTATE_MS}ms`);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let userPaused = reduced; // 움직임 줄이기 설정이면 처음부터 멈춤
let hoverPaused = false;
let timer = null;
// 방문할 때마다 다른 분야부터 시작
let index = Math.floor(Math.random() * cats.length);

function show(i, { focus = false, announce = false } = {}) {
  index = (i + cats.length) % cats.length;
  const cat = cats[index];
  tabs.forEach((t) => {
    const on = t.dataset.cat === cat.id;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on) {
      if (focus) t.focus();
      t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }
  });
  panel.setAttribute('aria-labelledby', `tab-${cat.id}`);
  panel.setAttribute('aria-live', announce ? 'polite' : 'off');
  const list = items.filter((it) => it.category === cat.id).slice(0, 4);
  grid.replaceChildren(...list.map((it) => card(it, catalog, ratings)));
  more.href = `browse.html?cat=${cat.id}`;
  more.firstChild.textContent = `${cat.name} 더 보기`;
  restart();
}

function running() { return !userPaused && !hoverPaused && !document.hidden; }
function restart() {
  clearTimeout(timer);
  bar.classList.remove('run');
  if (!running()) return;
  void bar.offsetWidth; // 진행 막대 애니메이션을 처음부터 다시
  bar.classList.add('run');
  timer = setTimeout(() => show(index + 1), ROTATE_MS);
}

tabs.forEach((t) => {
  if (!cats.some((c) => c.id === t.dataset.cat)) t.hidden = true;
  t.addEventListener('click', () => show(cats.findIndex((c) => c.id === t.dataset.cat), { announce: true }));
});
document.getElementById('rec-tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (step) { e.preventDefault(); show(index + step, { focus: true, announce: true }); }
  if (e.key === 'Home') { e.preventDefault(); show(0, { focus: true, announce: true }); }
  if (e.key === 'End') { e.preventDefault(); show(cats.length - 1, { focus: true, announce: true }); }
});

function paintToggle() {
  toggle.setAttribute('aria-pressed', String(userPaused));
  toggle.setAttribute('aria-label', userPaused ? '자동 전환 다시 시작' : '자동 전환 멈춤');
  toggle.querySelector('use').setAttribute('href', `img/icons.svg#${userPaused ? 'play' : 'pause'}`);
}
toggle.addEventListener('click', () => { userPaused = !userPaused; paintToggle(); restart(); });

// 마우스를 올리거나 키보드로 들어오면 잠시 멈춤
section.addEventListener('pointerenter', () => { hoverPaused = true; restart(); });
section.addEventListener('pointerleave', () => { hoverPaused = section.contains(document.activeElement); restart(); });
section.addEventListener('focusin', () => { hoverPaused = true; restart(); });
section.addEventListener('focusout', (e) => { if (!section.contains(e.relatedTarget)) { hoverPaused = false; restart(); } });
document.addEventListener('visibilitychange', restart);

paintToggle();
show(index);
