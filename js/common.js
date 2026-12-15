// 공통 요소: 머리말·꼬리말, 공유 버튼, 의견 보내기, 카드·미리보기 그리기
import { CONFIG } from './config.js';
import { sendFeedback, cartIds, isLiked, toggleLike, likeCount, mode } from './store.js';
import { won } from './analyze.js';
import { daysSince } from './sell-ai.js';

// 안전한 요소 생성 — 사용자 입력은 항상 textContent로만 넣는다(innerHTML 사용 안 함)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

// 머리말·꼬리말은 HTML에 정적으로 들어 있다(검색엔진이 링크를 읽을 수 있게). 여기서는 동작만 붙인다.
export function mountLayout() {
  {
    const msg = {
      shared: ['베타', ' · 좋아요·후기·등록은 익명 계정으로 서버에 저장돼 모두에게 보여요. 결제는 아직 진행되지 않아요. '],
      readonly: ['베타', ' · 상품·후기는 서버에서 불러오고, 좋아요·장바구니·후기 쓰기는 지금은 이 브라우저에만 저장돼요. 결제는 아직 진행되지 않아요. '],
      demo: ['체험 모드', ' · 등록·구매 기록은 이 브라우저에만 저장되고 결제는 아직 진행되지 않아요. ']
    }[mode()];
    const banner = h('p', { class: 'demo-banner' }, h('strong', {}, msg[0]), msg[1], h('a', { href: 'privacy.html' }, '개인정보 처리 안내'));
    const slot = document.getElementById('demo-slot');
    if (slot) slot.append(banner); else document.querySelector('.site-header')?.after(banner);
  }
  const badge = document.getElementById('cart-count');
  const paintCart = () => { const n = cartIds().length; if (badge) { badge.textContent = n; badge.hidden = !n; } };
  paintCart();
  window.addEventListener('vz:cart', paintCart);
  window.addEventListener('vz:error', (e) => toast(e.detail));
  window.addEventListener('storage', paintCart);
  document.getElementById('share-btn')?.addEventListener('click', share);
  document.getElementById('feedback-btn')?.addEventListener('click', openFeedback);
  document.body.append(feedbackDialog(), h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }));
}

// 선 아이콘(img/icons.svg 스프라이트)
const SVG = 'http://www.w3.org/2000/svg';
export function icon(id) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `img/icons.svg#${id}`);
  svg.append(use);
  return svg;
}

// 동적 페이지(상세·분야)의 제목·설명·canonical·구조화 데이터를 바꾼다
export function setMeta({ title, description, path, jsonld }) {
  if (title) {
    document.title = title;
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', title);
  }
  if (description) {
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]'])
      document.querySelector(sel)?.setAttribute('content', description);
  }
  if (path != null) {
    const url = `${CONFIG.domain}/${path}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  }
  if (jsonld) {
    document.getElementById('ld-dynamic')?.remove();
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.id = 'ld-dynamic';
    s.textContent = JSON.stringify(jsonld);
    document.head.append(s);
  }
}

export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

export async function share() {
  const data = { title: document.title, text: CONFIG.tagline, url: location.href };
  try {
    if (navigator.share) { await navigator.share(data); return; }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try { await navigator.clipboard.writeText(location.href); toast('주소를 복사했어요'); }
  catch { toast('주소창의 주소를 복사해 공유해 주세요'); }
}

// 의견 보내기 — 네이티브 <dialog> + 바깥 클릭으로 닫기
function feedbackDialog() {
  const dlg = h('dialog', { id: 'feedback', closedby: 'any', 'aria-labelledby': 'fb-title' });
  const form = h('form', { method: 'dialog', class: 'stack' },
    h('h2', { id: 'fb-title' }, '의견 보내기'),
    h('p', { class: 'muted' }, '불편한 점이나 있으면 좋을 기능을 알려 주세요. 이름·연락처는 적지 않아도 돼요.'),
    h('label', { for: 'fb-text' }, '의견'),
    h('textarea', { id: 'fb-text', name: 'text', rows: '5', required: true, maxlength: '1000' }),
    h('div', { class: 'row end' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '닫기'),
      h('button', { type: 'submit', class: 'btn primary', value: 'send' }, '보내기'))
  );
  form.addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'send') return;
    sendFeedback(form.text.value);
    form.reset();
    toast('의견 고마워요!');
  });
  dlg.append(form);
  lightDismissFallback(dlg);
  return dlg;
}

export function openFeedback() {
  if (CONFIG.feedbackUrl) { window.open(CONFIG.feedbackUrl, '_blank', 'noopener'); return; }
  document.getElementById('feedback').showModal();
}

// Safari 등 closedby 미지원 브라우저용 바깥 클릭 닫기
export function lightDismissFallback(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right;
    if (!inside) dialog.close();
  });
}

export function catName(catalog, id) {
  return catalog.categories.find((c) => c.id === id)?.name || '기타';
}

export function preview(item, { large = false } = {}) {
  const p = item.preview || {};
  if (p.type === 'image' && p.src?.startsWith('data:image/')) {
    return h('div', { class: 'preview image' }, h('img', { src: p.src, alt: `${item.title} 미리보기`, loading: 'lazy', width: '480', height: '300' }));
  }
  if (p.type === 'swatch') {
    return h('div', { class: 'preview swatch', 'aria-label': '색 구성 미리보기', role: 'img' },
      (p.colors || []).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)).map((c) => { const s = h('span'); s.style.background = c; return s; }));
  }
  if (p.type === 'code' && !large) return cover(item);
  if (p.type === 'code') {
    const lines = (p.text || '').split('\n');
    return h('div', { class: 'preview code' },
      h('span', { class: 'lang' }, p.lang || 'code'),
      h('pre', { tabindex: large ? '0' : null }, h('code', {}, (large ? lines : lines.slice(0, 6)).join('\n'))));
  }
  return h('div', { class: 'preview empty' }, '미리보기 없음');
}

// 상품마다 고유한 표지: id에서 색을 뽑고, 분야 아이콘과 코드 첫 줄을 얹는다
export function hueOf(id) {
  let x = 0;
  for (const ch of String(id)) x = (x * 31 + ch.codePointAt(0)) >>> 0;
  return x % 360;
}
function cover(item) {
  const hue = hueOf(item.id);
  const el = h('div', { class: 'preview cover' },
    h('span', { class: 'cover-lang' }, item.preview?.lang || 'code'),
    h('span', { class: 'cover-icon', 'aria-hidden': 'true' }, icon(item.category)),
    h('pre', { 'aria-hidden': 'true' }, (item.preview?.text || '').split('\n').slice(0, 4).join('\n')));
  el.style.setProperty('--h', hue);
  return el;
}

export function stars(avg) {
  const wrap = h('span', { class: 'stars', role: 'img', 'aria-label': `5점 만점에 ${avg}점` });
  for (let i = 1; i <= 5; i++) {
    const s = icon('star');
    if (avg >= i - 0.25) s.classList.add('on'); else if (avg >= i - 0.75) s.classList.add('half');
    wrap.append(s);
  }
  return wrap;
}

export function likeButton(item, { withCount = true, cls = '' } = {}) {
  const label = () => (isLiked(item.id) ? '좋아요 취소' : '좋아요');
  const count = h('span', { class: 'like-count' }, withCount ? String(likeCount(item)) : '');
  const btn = h('button', { type: 'button', class: `like-btn ${cls}`.trim(), 'aria-pressed': String(isLiked(item.id)), 'aria-label': `${label()} · ${item.title}` },
    icon('heart'), count);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const on = toggleLike(item.id);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', `${label()} · ${item.title}`);
    if (withCount) count.textContent = String(likeCount(item));
    toast(on ? '좋아요한 결과물에 담았어요' : '좋아요를 취소했어요');
  });
  return btn;
}

function checkLine(item) {
  const d = item.details || {}, days = daysSince(d.verifiedAt);
  if (days === null) return null;
  const stale = days > CONFIG.staleDays;
  return h('p', { class: 'card-check' + (stale ? ' stale' : '') },
    stale ? `작동 확인 ${days}일 전 · 오래됨` : `✓ 작동 확인 ${days ? days + '일 전' : '오늘'}`, d.madeWith ? ` · ${d.madeWith}` : '');
}

export function card(item, catalog, ratings = {}) {
  const seller = item.seller || '판매자';
  return h('li', { class: 'card' },
    h('a', { href: `item.html?id=${encodeURIComponent(item.id)}`, class: 'card-link' },
      preview(item),
      h('div', { class: 'card-body' },
        h('p', { class: 'card-cat' }, icon(item.category), catName(catalog, item.category), item.sample ? h('span', { class: 'badge sample' }, '예시') : null),
        h('h3', {}, item.title),
        h('p', { class: 'card-sum' }, item.summary),
        checkLine(item),
        ratings[item.id] ? h('p', { class: 'card-rating' }, stars(ratings[item.id].avg), h('b', {}, ratings[item.id].avg.toFixed(1)), h('span', {}, `후기 ${ratings[item.id].count}`)) : h('p', { class: 'card-rating muted' }, '아직 후기가 없어요'),
        h('div', { class: 'card-foot' },
          h('span', { class: 'seller' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, [...seller.replace(/^예시\s*/, '')].slice(-1)[0] || 'V'), h('span', {}, seller)),
          h('span', { class: 'card-price' }, won(item.price)))
      )
    ),
    likeButton(item, { cls: 'on-card' })
  );
}

// :user-invalid 상태와 aria-invalid·aria-describedby를 맞춘다(Modern Web Guidance)
export function syncValidity(form) {
  const link = (el, shown) => {
    const id = el.dataset.error;
    if (!id) return;
    const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== id);
    if (shown) ids.push(id);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
  };
  const update = (el) => {
    let bad = false;
    try { bad = el.matches(':user-invalid'); } catch { bad = el.dataset.touched === '1' && !el.checkValidity(); }
    el.setAttribute('aria-invalid', bad ? 'true' : 'false');
    link(el, bad);
  };
  const fields = form.querySelectorAll('input, select, textarea');
  fields.forEach((el) => {
    el.setAttribute('aria-invalid', 'false');
    ['blur', 'input', 'change'].forEach((ev) => el.addEventListener(ev, () => { el.dataset.touched = '1'; update(el); }));
  });
  return () => {
    fields.forEach((el) => { el.dataset.touched = '1'; update(el); });
    const first = [...fields].find((el) => !el.checkValidity());
    if (first) first.focus();
    return !first;
  };
}
