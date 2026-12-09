import { mountLayout, h, preview, catName, toast, lightDismissFallback } from './common.js';
import { getCatalog, cartItems, removeFromCart, checkoutCart } from './store.js';
import { won } from './analyze.js';

mountLayout();
const catalog = await getCatalog();
const list = document.getElementById('cart-list');
const sum = document.getElementById('cart-sum');

async function render() {
  const items = await cartItems();
  sum.hidden = !items.length;
  if (!items.length) {
    list.replaceChildren(h('li', { class: 'empty-state' },
      h('span', {}, '장바구니가 비어 있어요. '), h('a', { href: 'browse.html' }, '결과물 둘러보기')));
    return;
  }
  list.replaceChildren(...items.map((it) => h('li', {},
    preview(it),
    h('div', {},
      h('p', { class: 'muted small' }, catName(catalog, it.category), it.sample ? h('span', { class: 'badge sample' }, ' 예시') : null),
      h('h2', {}, h('a', { href: `item.html?id=${encodeURIComponent(it.id)}` }, it.title))),
    h('div', { class: 'cart-side' },
      h('span', { class: 'price' }, won(it.price)),
      h('button', { type: 'button', class: 'btn ghost small', 'aria-label': `${it.title} 빼기`,
        onclick: () => { removeFromCart(it.id); render(); toast('장바구니에서 뺐어요'); } }, '빼기')))));
  document.getElementById('sum-count').textContent = `${items.length}개`;
  document.getElementById('sum-total').textContent = won(items.reduce((s, it) => s + it.price, 0));
}
render();

const dlg = document.getElementById('checkout-dialog');
lightDismissFallback(dlg);
document.getElementById('checkout').addEventListener('click', async () => {
  const items = await cartItems();
  document.getElementById('co-text').textContent = `${items.length}개, 합계 ${won(items.reduce((s, it) => s + it.price, 0))}을 구매 요청해요.`;
  dlg.showModal();
});
dlg.addEventListener('close', async () => {
  if (dlg.returnValue !== 'ok') return;
  const n = await checkoutCart();
  await render();
  toast(n ? `${n}개를 구매 요청했어요. 내 보관함에서 확인하세요` : '이미 구매 요청한 상품이에요');
});
