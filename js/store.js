// 데이터 저장소 — 체험 모드(이 브라우저 localStorage)와 Supabase 모드를 같은 함수로 감싼다.
// 현재 MVP는 체험 모드만 구현. Supabase 연결 시 같은 함수 이름으로 교체한다(supabase/schema.sql 참고).
import { CONFIG } from './config.js';

const KEY = { items: 'vm.items', purchases: 'vm.purchases', feedback: 'vm.feedback', me: 'vm.me' };

const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
};

let catCache, sampleCache;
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

export const fee = (price) => Math.round(price * CONFIG.platformFeeRate);
