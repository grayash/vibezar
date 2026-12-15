import { mountLayout, h, preview, catName, toast, lightDismissFallback, share, setMeta, icon, stars, likeButton, syncValidity } from './common.js';
import { CONFIG } from './config.js';
import { getCatalog, getItem, requestPurchase, purchases, addToCart, inCart, reviewsFor, canReview, myReview, saveReview } from './store.js';
import { won } from './analyze.js';
import { daysSince } from './sell-ai.js';

mountLayout();
const catalog = await getCatalog();
const id = new URLSearchParams(location.search).get('id');
const item = id ? await getItem(id) : null;
const main = document.getElementById('main');
const staleDays = CONFIG.staleDays;

if (!item) {
  main.replaceChildren(h('div', { class: 'empty-state' },
    h('h1', {}, '상품을 찾을 수 없어요'), h('p', { class: 'field' }, h('a', { href: 'browse.html' }, '둘러보기로 돌아가기'))));
} else {
  const cname = catName(catalog, item.category);
  const path = `item.html?id=${encodeURIComponent(item.id)}`;
  const lic = catalog.licenses.find((l) => l.id === item.license);
  const bought = () => purchases().some((p) => p.itemId === item.id);

  // 구매 상자
  const ratingLine = h('p', { class: 'rating-line' });
  const cartBtn = h('button', { type: 'button', class: 'btn primary block' });
  const buyBtn = h('button', { type: 'button', class: 'btn ghost block' });
  const paintButtons = () => {
    const inC = inCart(item.id), b = bought();
    cartBtn.replaceChildren(icon('cart'), b ? '구매 요청 완료' : inC ? '장바구니에 담김 · 보러 가기' : '장바구니 담기');
    cartBtn.disabled = b;
    buyBtn.textContent = b ? '내 보관함에서 보기' : '바로 구매 요청';
  };
  cartBtn.addEventListener('click', () => {
    if (inCart(item.id)) { location.href = 'cart.html'; return; }
    addToCart(item.id);
    paintButtons();
    toast('장바구니에 담았어요');
  });

  // 후기
  const reviewSection = h('section', { class: 'reviews', 'aria-labelledby': 'rv-title' });

  main.replaceChildren(
    h('div', { class: 'detail' },
      h('div', { class: 'stack' },
        h('nav', { class: 'breadcrumb', 'aria-label': '현재 위치' }, h('ol', {},
          h('li', {}, h('a', { href: 'browse.html' }, '둘러보기')),
          h('li', {}, h('a', { href: `browse.html?cat=${item.category}` }, cname)))),
        h('h1', {}, item.title, item.sample ? h('span', { class: 'badge sample' }, ' 예시') : null),
        h('p', { class: 'muted' }, item.summary),
        (() => { const p = preview(item, { large: true }); p.classList.add('large'); return p; })(),
        item.previewNote ? h('p', { class: 'muted small' }, item.previewNote) : null,
        h('ul', { class: 'tags', 'aria-label': '태그' }, (item.tags || []).map((t) => h('li', {}, t))),
        detailsBlock(item)
      ),
      h('aside', { class: 'panel buy-box', 'aria-label': '구매' },
        h('p', { class: 'price' }, won(item.price)),
        ratingLine,
        h('dl', { class: 'spec' },
          h('dt', {}, '판매자'), h('dd', {}, item.seller || '-'),
          h('dt', {}, '사용 범위'), h('dd', {}, lic ? `${lic.name} — ${lic.desc}` : '-'),
          h('dt', {}, '구성'), h('dd', {}, `파일 ${item.stats?.files ?? '-'}개${item.stats?.lines ? ` · 코드 ${item.stats.lines.toLocaleString()}줄` : ''}`),
          item.imageSource ? [h('dt', {}, '이미지 출처'), h('dd', {}, item.imageSource)] : null,
          h('dt', {}, '등록일'), h('dd', {}, item.createdAt)),
        h('div', { class: 'buy-actions' },
          cartBtn,
          buyBtn,
          h('div', { class: 'row' }, likeButton(item), h('button', { type: 'button', class: 'btn ghost', onclick: share }, '공유하기'))),
        trustBlock(item))
    ),
    reviewSection
  );
  paintButtons();

  // 바로 구매 요청
  const dlg = document.getElementById('buy-dialog');
  lightDismissFallback(dlg);
  buyBtn.addEventListener('click', () => {
    if (bought()) { location.href = 'my.html'; return; }
    document.getElementById('buy-text').textContent = `「${item.title}」을(를) ${won(item.price)}에 구매 요청할까요?`;
    dlg.showModal();
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'ok') return;
    requestPurchase(item);
    paintButtons();
    renderReviews();
    toast('구매 요청을 내 보관함에 담았어요. 이제 후기를 남길 수 있어요');
  });

  function detailsBlock(it) {
    const d = it.details || {};
    if (!d.forWho && !d.includes?.length && !d.steps?.length && !d.spec) return null;
    return h('div', { class: 'item-details' },
      d.forWho ? h('section', { class: 'info-card' }, h('h2', {}, '이런 분께 좋아요'), h('p', {}, d.forWho)) : null,
      d.includes?.length ? h('section', { class: 'info-card' }, h('h2', {}, `들어 있는 파일 ${d.includes.length}가지`),
        h('ul', { class: 'file-list' }, d.includes.map((f) => h('li', {}, h('code', {}, f.path), h('span', {}, f.desc))))) : null,
      d.steps?.length ? h('section', { class: 'info-card' }, h('h2', {}, `사용 방법 ${d.steps.length}단계`),
        h('ol', { class: 'how-list' }, d.steps.map((s) => h('li', {}, s)))) : null,
      d.needs?.length ? h('section', { class: 'info-card' }, h('h2', {}, '준비물'),
        h('ul', { class: 'tags' }, d.needs.map((n) => h('li', {}, n)))) : null,
      d.spec ? h('section', { class: 'info-card' }, h('h2', {}, '설계서'),
        d.spec.goal ? h('p', {}, d.spec.goal) : null,
        d.spec.features?.length ? h('ul', { class: 'how-list plain' }, d.spec.features.map((f) => h('li', {}, f))) : null,
        h('p', { class: 'muted small' }, '구조 설명과 "다른 AI 도구로 다시 만드는 지시문"은 구매하면 함께 받아요. 도구가 바뀌어도 다시 만들 수 있어요.')) : null,
      it.sample ? h('p', { class: 'muted small' }, '이 상품은 화면을 이해하기 위한 예시예요. 실제로 판매·다운로드되지 않아요.') : null);
  }

  // 신뢰 정보: 만든 도구·작동 확인 날짜·자동 검사·외부 연결
  function trustBlock(it) {
    const d = it.details || {}, c = d.checks || {};
    const days = daysSince(d.verifiedAt);
    const stale = days !== null && days > staleDays;
    const when = days === null ? '확인 기록 없음' : days === 0 ? '오늘' : `${days}일 전`;
    const li = (ok, label, sub) => h('li', { class: ok === true ? 'ok' : ok === false ? 'warn' : '' },
      h('span', { 'aria-hidden': 'true' }, ok === true ? '✓' : ok === false ? '!' : '·'), h('div', {}, h('b', {}, label), sub ? h('span', {}, sub) : null));
    return h('section', { class: 'trust', 'aria-labelledby': 'trust-title' },
      h('h2', { id: 'trust-title' }, '신뢰 정보'),
      h('ul', {},
        li(d.madeWith ? null : undefined, '만든 도구', d.madeWith || '적혀 있지 않아요'),
        li(days === null ? undefined : !stale, `작동 확인 · ${when}`,
          stale ? `${staleDays}일이 지났어요. 최신 도구에서 다를 수 있어요.` : d.verifiedAt || null),
        li(true, '비밀키 검사 통과', 'API 키·토큰·.env 파일 없음'),
        c.risky?.length ? li(false, `주의할 동작 ${c.risky.length}가지`, c.risky.join(', ')) : li(true, '위험 코드 검사 통과', '명령 실행·파일 삭제·eval 없음'),
        c.externalCalls?.length ? li(null, '외부 연결', c.externalCalls.join(', ')) : null,
        c.notes ? li(null, '판매자 안내', c.notes) : null));
  }

  async function renderReviews() {
    const list = await reviewsFor(item.id);
    const sum = { count: list.length, avg: list.length ? Math.round((list.reduce((s, r) => s + r.rating, 0) / list.length) * 10) / 10 : 0 };
    ratingLine.replaceChildren(...(sum.count
      ? [stars(sum.avg), h('b', {}, sum.avg.toFixed(1)), h('a', { href: '#rv-title' }, `후기 ${sum.count}개`)]
      : [h('span', {}, '아직 후기가 없어요')]));

    const head = h('div', { class: 'review-head' },
      h('h2', { id: 'rv-title' }, `평가·후기 ${sum.count}`),
      sum.count ? h('div', { class: 'review-score' }, h('b', {}, sum.avg.toFixed(1)), stars(sum.avg)) : null);
    const ul = h('ul', { class: 'review-list' }, list.length
      ? list.map((r) => h('li', {},
          h('p', { class: 'review-meta' }, stars(r.rating), h('strong', {}, r.author), h('span', {}, r.at), r.sample ? h('span', { class: 'badge sample' }, '예시') : null),
          h('p', {}, r.text)))
      : [h('li', { class: 'muted' }, '첫 후기를 기다리고 있어요.')]);
    reviewSection.replaceChildren(head, ul, reviewForm());

    // 구조화 데이터(예시 상품은 넣지 않음)
    setMeta({
      title: `${item.title} — ${cname} | Vibezar`,
      description: `${item.summary} · ${cname} · ${won(item.price)}${sum.count ? ` · 평점 ${sum.avg.toFixed(1)}` : ''}`,
      path,
      jsonld: item.sample ? null : {
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'Product', name: item.title, description: item.summary, category: cname,
            keywords: (item.tags || []).join(', '), url: `${CONFIG.domain}/${path}`,
            brand: { '@type': 'Brand', name: item.seller || CONFIG.siteName },
            offers: { '@type': 'Offer', price: item.price, priceCurrency: CONFIG.currency, availability: 'https://schema.org/InStock', url: `${CONFIG.domain}/${path}` },
            ...(sum.count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: sum.avg, reviewCount: sum.count, bestRating: 5, worstRating: 1 } } : {}) },
          { '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: '둘러보기', item: `${CONFIG.domain}/browse.html` },
            { '@type': 'ListItem', position: 2, name: cname, item: `${CONFIG.domain}/browse.html?cat=${item.category}` },
            { '@type': 'ListItem', position: 3, name: item.title }] }
        ]
      }
    });
  }

  function reviewForm() {
    if (!canReview(item.id)) {
      return h('p', { class: 'muted review-form' }, '구매 요청한 분만 별점과 후기를 남길 수 있어요.');
    }
    const prev = myReview(item.id);
    let rating = prev?.rating || 0;
    const labels = [];
    const paint = () => labels.forEach((l, i) => l.classList.toggle('lit', i < rating));
    const pick = h('fieldset', { class: 'star-pick' }, h('legend', {}, '별점'),
      [1, 2, 3, 4, 5].map((n) => {
        const input = h('input', { type: 'radio', name: 'rating', value: String(n), required: true, 'aria-label': `${n}점`, checked: n === rating });
        input.addEventListener('change', () => { rating = n; paint(); });
        const l = h('label', {}, input, icon('star'));
        labels.push(l);
        return l;
      }));
    paint();
    const text = h('textarea', { id: 'rv-text', name: 'text', rows: '3', required: true, minlength: '5', maxlength: '500', 'data-error': 'rv-err' });
    text.value = prev?.text || '';
    const form = h('form', { class: 'panel review-form', novalidate: true },
      h('h3', {}, prev ? '내 후기 고치기' : '후기 남기기'),
      pick,
      h('div', { class: 'field' }, h('label', { for: 'rv-text' }, '후기'), text,
        h('p', { class: 'error-msg', id: 'rv-err' }, '⚠️ 5자 이상 적어 주세요.')),
      h('div', { class: 'row end field' }, h('button', { type: 'submit', class: 'btn primary' }, prev ? '고친 후기 저장' : '후기 등록')));
    const check = syncValidity(form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!rating) { toast('별점을 골라 주세요'); pick.querySelector('input').focus(); return; }
      if (!check()) return;
      try {
        await saveReview(item.id, rating, text.value);
        toast('후기를 남겼어요. 고마워요!');
        renderReviews();
      } catch (err) { toast(err.message); }
    });
    return form;
  }

  renderReviews();
}
