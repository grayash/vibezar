// 데이터 저장소 — 체험 모드(이 브라우저 localStorage)와 Supabase 모드를 같은 함수로 감싼다.
// 현재 MVP는 체험 모드만 구현. Supabase 연결 시 같은 함수 이름으로 교체한다(supabase/schema.sql 참고).
import { CONFIG } from './config.js';

const KEY = { items: 'vm.items', purchases: 'vm.purchases', feedback: 'vm.feedback', me: 'vm.me', cart: 'vm.cart', likes: 'vm.likes', reviews: 'vm.reviews' };

const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
};

let catCache, sampleCache, reviewCache;
const base = new URL('../data/', import.meta.url);

export async function getCatalog() {
  if (!catCache) catCache = await (await fetch(new URL('categories.json', base))).json();
  return catCache;
}

async function samples() {
  if (!sampleCache) sampleCache = (await (await fetch(new URL('sample-items.json', base))).json()).items;
  return sampleCache;
}

export function me() {
  let m = read(KEY.me, null);
  if (!m) {
    m = { id: 'u-' + crypto.randomUUID().slice(0, 8), nickname: '' };
    write(KEY.me, m);
  }
  return m;
}
export function setNickname(name) {
  const m = me();
  m.nickname = name.trim().slice(0, 20);
  write(KEY.me, m);
  return m;
}

export async function listItems({ category = '', q = '', sort = 'new' } = {}) {
  const all = [...read(KEY.items, []), ...(await samples())];
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let list = all.filter((it) =>
    (!category || it.category === category) &&
    words.every((w) => [it.title, it.summary, ...(it.tags || [])].join(' ').toLowerCase().includes(w))
  );
  const by = {
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price
  }[sort] || (() => 0);
  return list.sort(by);
}

export async function getItem(id) {
  return (await listItems()).find((it) => it.id === id) || null;
}

export function createItem(data) {
  const items = read(KEY.items, []);
  const item = {
    ...data,
    id: 'my-' + crypto.randomUUID().slice(0, 8),
    sample: false,
    sellerId: me().id,
    seller: me().nickname || '나',
    createdAt: new Date().toISOString().slice(0, 10)
  };
  items.unshift(item);
  if (!write(KEY.items, items)) throw new Error('저장 공간이 부족해요. 미리보기 이미지를 줄여 주세요.');
  return item;
}

export function deleteMyItem(id) {
  write(KEY.items, read(KEY.items, []).filter((it) => it.id !== id));
}

export function myItems() {
  const uid = me().id;
  return read(KEY.items, []).filter((it) => it.sellerId === uid);
}

export function requestPurchase(item) {
  const list = read(KEY.purchases, []);
  if (list.some((p) => p.itemId === item.id)) return false;
  list.unshift({ itemId: item.id, title: item.title, price: item.price, status: '결제 대기', at: new Date().toISOString().slice(0, 10) });
  write(KEY.purchases, list);
  return true;
}

export function purchases() { return read(KEY.purchases, []); }

export function sendFeedback(text) {
  const list = read(KEY.feedback, []);
  list.push({ text: text.slice(0, 1000), at: new Date().toISOString() });
  write(KEY.feedback, list);
}

export function resetAll() {
  Object.values(KEY).forEach((k) => { try { localStorage.removeItem(k); } catch {} });
}

// ── 장바구니 ── 상품 id 목록만 저장하고, 보여 줄 때 최신 상품 정보로 다시 찾는다
export const cartIds = () => read(KEY.cart, []);
export function inCart(id) { return cartIds().includes(id); }
export function addToCart(id) {
  const ids = cartIds();
  if (ids.includes(id)) return false;
  write(KEY.cart, [id, ...ids]);
  notify();
  return true;
}
export function removeFromCart(id) { write(KEY.cart, cartIds().filter((x) => x !== id)); notify(); }
export async function cartItems() {
  const all = await listItems();
  return cartIds().map((id) => all.find((it) => it.id === id)).filter(Boolean);
}
export async function checkoutCart() {
  const items = await cartItems();
  let n = 0;
  for (const it of items) if (requestPurchase(it)) n++;
  write(KEY.cart, []);
  notify();
  return n;
}

// ── 좋아요 ──
const likedIds = () => read(KEY.likes, []);
export function isLiked(id) { return likedIds().includes(id); }
export function toggleLike(id) {
  const ids = likedIds();
  const on = !ids.includes(id);
  write(KEY.likes, on ? [id, ...ids] : ids.filter((x) => x !== id));
  return on;
}
export function likeCount(item) { return (item.likes || 0) + (isLiked(item.id) ? 1 : 0); }
export async function likedItems() {
  const all = await listItems();
  return likedIds().map((id) => all.find((it) => it.id === id)).filter(Boolean);
}

// ── 평가·후기 ── 예시 후기(data/sample-reviews.json) + 이 브라우저에서 쓴 후기
async function sampleReviews() {
  if (!reviewCache) {
    try { reviewCache = (await (await fetch(new URL('sample-reviews.json', base))).json()).reviews; }
    catch { reviewCache = []; }
  }
  return reviewCache;
}
export async function reviewsFor(id) {
  const mine = read(KEY.reviews, []).filter((r) => r.itemId === id);
  const samples = (await sampleReviews()).filter((r) => r.itemId === id);
  return [...mine, ...samples];
}
export async function ratingSummary(id) {
  const list = await reviewsFor(id);
  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;
  return { count: list.length, avg: Math.round(avg * 10) / 10 };
}
export async function allRatings() {
  const map = {};
  for (const r of [...read(KEY.reviews, []), ...(await sampleReviews())]) {
    const m = (map[r.itemId] ||= { sum: 0, count: 0 });
    m.sum += r.rating; m.count++;
  }
  for (const k in map) map[k] = { count: map[k].count, avg: Math.round((map[k].sum / map[k].count) * 10) / 10 };
  return map;
}
export const canReview = (id) => purchases().some((p) => p.itemId === id);
export const myReview = (id) => read(KEY.reviews, []).find((r) => r.itemId === id && r.authorId === me().id) || null;
export function saveReview(id, rating, text) {
  const list = read(KEY.reviews, []).filter((r) => !(r.itemId === id && r.authorId === me().id));
  list.unshift({ itemId: id, rating: Math.min(5, Math.max(1, rating | 0)), text: text.trim().slice(0, 500),
    author: me().nickname || '구매자', authorId: me().id, at: new Date().toLocaleDateString('sv-SE') });
  write(KEY.reviews, list);
}

// 장바구니 개수 같은 공통 표시를 갱신하라는 신호
function notify() { window.dispatchEvent(new CustomEvent('vz:cart')); }

export const fee = (price) => Math.round(price * CONFIG.platformFeeRate);
