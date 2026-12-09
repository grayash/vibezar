import { mountLayout, h, preview, catName, toast, lightDismissFallback, share, setMeta, icon } from './common.js';
import { CONFIG } from './config.js';
import { getCatalog, getItem, requestPurchase, purchases } from './store.js';
import { won } from './analyze.js';

mountLayout();
const catalog = await getCatalog();
const id = new URLSearchParams(location.search).get('id');
const item = id ? await getItem(id) : null;
const main = document.getElementById('main');

if (!item) {
  main.replaceChildren(h('div', { class: 'empty-state' },
    h('h1', {}, '상품을 찾을 수 없어요'), h('p', { class: 'field' }, h('a', { href: 'browse.html' }, '둘러보기로 돌아가기'))));
} else {
  const cname = catName(catalog, item.category);
  const path = `item.html?id=${encodeURIComponent(item.id)}`;
  setMeta({
    title: `${item.title} — ${cname} | Vibezar`,
    description: `${item.summary} · ${cname} · ${won(item.price)}`,
    path,
    // 예시 상품은 실제 판매 상품이 아니므로 구조화 데이터를 넣지 않는다
    jsonld: item.sample ? null : {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Product', name: item.title, description: item.summary, category: cname,
          keywords: (item.tags || []).join(', '), url: `${CONFIG.domain}/${path}`,
          brand: { '@type': 'Brand', name: item.seller || CONFIG.siteName },
          offers: { '@type': 'Offer', price: item.price, priceCurrency: CONFIG.currency, availability: 'https://schema.org/InStock', url: `${CONFIG.domain}/${path}` } },
        { '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: '둘러보기', item: `${CONFIG.domain}/browse.html` },
          { '@type': 'ListItem', position: 2, name: cname, item: `${CONFIG.domain}/browse.html?cat=${item.category}` },
          { '@type': 'ListItem', position: 3, name: item.title }] }
      ]
    }
  });
  const lic = catalog.licenses.find((l) => l.id === item.license);
  const already = () => purchases().some((p) => p.itemId === item.id);
  const buyBtn = h('button', { type: 'button', class: 'btn primary block' }, already() ? '구매 요청 완료' : '구매하기');
  if (already()) buyBtn.disabled = true;

  main.replaceChildren(h('div', { class: 'detail' },
    h('div', { class: 'stack' },
      h('nav', { class: 'breadcrumb', 'aria-label': '현재 위치' }, h('ol', {},
        h('li', {}, h('a', { href: 'browse.html' }, '둘러보기')),
        h('li', {}, h('a', { href: `browse.html?cat=${item.category}` }, cname)))),
      h('h1', {}, item.title, item.sample ? h('span', { class: 'badge sample' }, ' 예시') : null),
      h('p', { class: 'muted' }, item.summary),
      (() => { const p = preview(item, { large: true }); p.classList.add('large'); return p; })(),
      item.previewNote ? h('p', { class: 'muted small' }, item.previewNote) : null,
      h('ul', { class: 'tags', 'aria-label': '태그' }, (item.tags || []).map((t) => h('li', {}, t)))
    ),
    h('aside', { class: 'panel buy-box', 'aria-label': '구매' },
      h('p', { class: 'price' }, won(item.price)),
      h('dl', { class: 'spec' },
        h('dt', {}, '판매자'), h('dd', {}, item.seller || '-'),
        h('dt', {}, '사용 범위'), h('dd', {}, lic ? `${lic.name} — ${lic.desc}` : '-'),
        h('dt', {}, '구성'), h('dd', {}, `파일 ${item.stats?.files ?? '-'}개${item.stats?.lines ? ` · 코드 ${item.stats.lines.toLocaleString()}줄` : ''}`),
        item.imageSource ? [h('dt', {}, '이미지 출처'), h('dd', {}, item.imageSource)] : null,
        h('dt', {}, '등록일'), h('dd', {}, item.createdAt)),
      buyBtn,
      h('button', { type: 'button', class: 'btn ghost block field', onclick: share }, '이 상품 공유하기'),
      h('p', { class: 'muted small field' }, '모든 상품은 등록 때 비밀키 노출 검사를 거쳐요.'))
  ));

  const dlg = document.getElementById('buy-dialog');
  lightDismissFallback(dlg);
  buyBtn.addEventListener('click', () => {
    document.getElementById('buy-text').textContent = `「${item.title}」을(를) ${won(item.price)}에 구매 요청할까요?`;
    dlg.showModal();
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'ok') return;
    requestPurchase(item);
    buyBtn.textContent = '구매 요청 완료';
    buyBtn.disabled = true;
    toast('구매 요청을 내 보관함에 담았어요');
  });
}
