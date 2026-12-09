import { mountLayout, h, toast, lightDismissFallback } from './common.js';
import { me, setNickname, myItems, purchases, deleteMyItem, resetAll, likedItems, toggleLike, cartIds } from './store.js';
import { won } from './analyze.js';

mountLayout();
const form = document.getElementById('nick-form');
form.nick.value = me().nickname;
form.addEventListener('submit', (e) => { e.preventDefault(); setNickname(form.nick.value); toast('저장했어요'); });

async function render() {
  const liked = await likedItems();
  document.getElementById('my-likes').replaceChildren(...(liked.length ? liked.map((it) =>
    h('li', {}, h('a', { href: `item.html?id=${encodeURIComponent(it.id)}` }, it.title),
      h('span', { class: 'row' }, h('b', {}, won(it.price)),
        h('button', { type: 'button', class: 'btn ghost small', onclick: () => { toggleLike(it.id); render(); toast('좋아요를 취소했어요'); } }, '취소'))))
    : [h('li', { class: 'muted' }, h('span', {}, '아직 좋아요한 결과물이 없어요.'), h('a', { href: 'browse.html' }, '둘러보기'))]));
  const items = myItems();
  document.getElementById('my-items').replaceChildren(...(items.length ? items.map((it) =>
    h('li', {},
      h('a', { href: `item.html?id=${encodeURIComponent(it.id)}` }, it.title),
      h('span', { class: 'row' }, h('b', {}, won(it.price)),
        h('button', { type: 'button', class: 'btn ghost small', onclick: () => { deleteMyItem(it.id); render(); toast('내렸어요'); } }, '내리기'))))
    : [h('li', { class: 'muted' }, h('span', {}, '아직 등록한 상품이 없어요.'), h('a', { href: 'sell.html' }, '판매 등록하기'))]));
  const buys = purchases();
  document.getElementById('my-buys').replaceChildren(...(buys.length ? buys.map((p) =>
    h('li', {}, h('a', { href: `item.html?id=${encodeURIComponent(p.itemId)}` }, p.title),
      h('span', { class: 'muted small' }, `${won(p.price)} · ${p.status}`)))
    : [h('li', { class: 'muted' }, h('span', {}, '구매 요청한 상품이 없어요.'), cartIds().length ? h('a', { href: 'cart.html' }, `장바구니 ${cartIds().length}개 보기`) : null)]));
}
render();

const dlg = document.getElementById('reset-dialog');
lightDismissFallback(dlg);
document.getElementById('reset-btn').addEventListener('click', () => dlg.showModal());
dlg.addEventListener('close', async () => {
  if (dlg.returnValue !== 'ok') return;
  await resetAll();
  form.nick.value = '';
  render();
  toast('모두 지웠어요');
});
