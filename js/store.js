// 데이터 저장소 — 세 가지 방식을 같은 함수 이름으로 감싼다.
//  shared   : Supabase에서 읽고 쓰기(익명 로그인 사용, 보안은 DB 행 단위 규칙 RLS가 맡음)
//  readonly : 상품·후기는 Supabase에서 읽고, 좋아요·장바구니·구매·후기 쓰기는 이 브라우저에 저장
//  demo     : 모두 이 브라우저(localStorage)에 저장
// 화면 코드는 동기 함수(isLiked, cartIds 등)를 그대로 쓰도록, 시작할 때 내 데이터를 메모리에 불러 둔다.
import { CONFIG } from './config.js';

const KEY = { items: 'vm.items', purchases: 'vm.purchases', feedback: 'vm.feedback', me: 'vm.me', cart: 'vm.cart', likes: 'vm.likes', reviews: 'vm.reviews' };
const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const today = () => new Date().toLocaleDateString('sv-SE');
const base = new URL('../data/', import.meta.url);

// ── 연결 ──
let sb = null;
let uid = null;
let MODE = 'demo';
const mine = { likes: new Set(), likedAtLoad: new Set(), cart: [], purchases: [], reviews: [], items: [], nickname: '' };

if (CONFIG.supabaseUrl && CONFIG.supabaseKey && window.supabase) {
  try {
    sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'vz-auth' }
    });
    // 서버에 닿는지 먼저 확인(미리보기 환경처럼 외부 접속이 막히면 체험 모드로)
    const ping = await Promise.race([
      sb.from('items').select('id').limit(1),
      new Promise((r) => setTimeout(() => r({ error: new Error('시간 초과') }), 5000))]);
    if (ping.error) { sb = null; throw ping.error; }
    MODE = 'readonly';
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      // 익명 로그인이 꺼져 있으면 10분 동안은 다시 시도하지 않는다(페이지마다 실패 요청을 보내지 않도록)
      const off = Number(read('vz.anonOff', 0));
      if (Date.now() - off < 10 * 60 * 1000) throw new Error('익명 로그인 꺼짐(잠시 후 다시 확인)');
      const r = await sb.auth.signInAnonymously();
      if (r.error) { write('vz.anonOff', Date.now()); throw r.error; }
      session = r.data.session;
    }
    uid = session.user.id;
    await loadMine();
    MODE = 'shared';
  } catch (e) {
    console.info('[Vibezar] 공유 쓰기 비활성 — 읽기 전용으로 동작:', e?.message || e);
    uid = null;
  }
}
export const mode = () => MODE;

async function loadMine() {
  const [likes, cart, buys, revs, prof, items] = await Promise.all([
    sb.from('likes').select('item_id'),
    sb.from('cart_items').select('item_id, created_at').order('created_at', { ascending: false }),
    sb.from('purchases').select('item_id, amount, status, created_at, items(title)').order('created_at', { ascending: false }),
    sb.from('reviews').select('*').eq('user_id', uid),
    sb.from('profiles').select('nickname').eq('id', uid).maybeSingle(),
    sb.from('items').select('*').eq('seller_id', uid).order('created_at', { ascending: false })
  ]);
  for (const r of [likes, cart, buys, revs, prof, items]) if (r.error) throw r.error;
  mine.likes = new Set(likes.data.map((r) => r.item_id));
  mine.likedAtLoad = new Set(mine.likes);
  mine.cart = cart.data.map((r) => r.item_id);
  mine.purchases = buys.data.map((p) => ({ itemId: p.item_id, title: p.items?.title || '', price: p.amount, status: '결제 대기', at: p.created_at.slice(0, 10) }));
  mine.reviews = revs.data.map(fromReview);
  mine.nickname = prof.data?.nickname || '';
  mine.items = items.data.map(fromRow);
}

// 서버 쓰기는 화면을 먼저 바꾸고 뒤에서 보낸다. 실패하면 알린다.
function push(promise, msg = '저장하지 못했어요. 잠시 후 다시 해 주세요') {
  Promise.resolve(promise).then((r) => { if (r?.error) throw r.error; })
    .catch((e) => { console.warn('[Vibezar]', e); window.dispatchEvent(new CustomEvent('vz:error', { detail: msg })); });
}

// ── 변환 ──
function fromRow(r) {
  return {
    id: r.id, sample: r.is_sample, sellerId: r.seller_id, seller: r.seller_name || '판매자',
    title: r.title, summary: r.summary, description: r.description, category: r.category, tags: r.tags || [],
    license: r.license, price: r.price, imageSource: r.image_source, stats: r.stats || {}, preview: r.preview || {},
    details: r.details || {}, previewNote: r.details?.previewNote, likes: r.base_likes, createdAt: r.created_at
  };
}
const fromReview = (r) => ({ itemId: r.item_id, rating: r.rating, text: r.body, author: r.author, at: r.created_at, sample: r.is_sample, authorId: r.user_id });

// ── 분류·예시 데이터 ──
let catCache, sampleCache, reviewCache, remoteItems, remoteStats;
export async function getCatalog() {
  if (!catCache) catCache = await (await fetch(new URL('categories.json', base))).json();
  return catCache;
}
async function samples() {
  if (!sampleCache) sampleCache = (await (await fetch(new URL('sample-items.json', base))).json()).items;
  return sampleCache;
}
async function sampleReviews() {
  if (!reviewCache) {
    try { reviewCache = (await (await fetch(new URL('sample-reviews.json', base))).json()).reviews; } catch { reviewCache = []; }
  }
  return reviewCache;
}
async function stats() {
  if (!remoteStats) {
    const { data, error } = await sb.rpc('item_stats');
    remoteStats = {};
    if (!error) for (const s of data) remoteStats[s.item_id] = s;
  }
  return remoteStats;
}

// ── 나 ──
export function me() {
  if (MODE === 'shared') return { id: uid, nickname: mine.nickname };
  let m = read(KEY.me, null);
  if (!m) { m = { id: 'u-' + crypto.randomUUID().slice(0, 8), nickname: '' }; write(KEY.me, m); }
  return m;
}
export function setNickname(name) {
  const nick = name.trim().slice(0, 20);
  if (MODE === 'shared') {
    mine.nickname = nick;
    push(sb.from('profiles').upsert({ id: uid, nickname: nick }));
    return me();
  }
  const m = me(); m.nickname = nick; write(KEY.me, m); return m;
}

// ── 상품 ──
export async function listItems({ category = '', q = '', sort = 'new' } = {}) {
  let all;
  if (sb) {
    if (!remoteItems) {
      const [{ data, error }, st] = await Promise.all([
        sb.from('items').select('*').eq('status', 'live').order('created_at', { ascending: false }), stats()]);
      if (error) { console.warn('[Vibezar] 상품을 불러오지 못해 예시 파일로 대신해요', error); remoteItems = await samples(); }
      else {
        // 서버의 예시 상품에 신뢰 정보가 아직 없으면 예시 파일 내용으로 채운다
        const local = Object.fromEntries((await samples()).map((s) => [s.id, s.details || {}]));
        remoteItems = data.map((r) => {
          const it = { ...fromRow(r), likes: st[r.id]?.likes ?? r.base_likes };
          if (it.sample && local[it.id]) it.details = { ...local[it.id], ...it.details, ...(it.details.verifiedAt ? {} : local[it.id]) };
          return it;
        });
      }
    }
    all = [...(MODE === 'shared' ? [] : read(KEY.items, [])), ...remoteItems];
  } else {
    all = [...read(KEY.items, []), ...(await samples())];
  }
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = all.filter((it) => (!category || it.category === category) &&
    words.every((w) => [it.title, it.summary, it.details?.madeWith || '', ...(it.tags || [])].join(' ').toLowerCase().includes(w)));
  const by = { new: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)), checked: (a, b) => String(b.details?.verifiedAt || '').localeCompare(String(a.details?.verifiedAt || '')), low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price }[sort] || (() => 0);
  return list.sort(by);
}
export async function getItem(id) { return (await listItems()).find((it) => it.id === id) || null; }

export async function createItem(data) {
  const id = 'my-' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  const item = { ...data, id, sample: false, sellerId: me().id, seller: me().nickname || '판매자', createdAt: today(), likes: 0, details: { ...(data.details || {}), previewNote: data.previewNote } };
  if (MODE === 'shared') {
    const { error } = await sb.from('items').insert({
      id, seller_id: uid, seller_name: item.seller, title: item.title, summary: item.summary, category: item.category,
      tags: item.tags, license: item.license, price: item.price, image_source: item.imageSource, stats: item.stats,
      preview: item.preview, details: item.details
    });
    if (error) throw new Error('등록하지 못했어요. 입력값을 확인하거나 잠시 후 다시 해 주세요.');
    mine.items.unshift(item);
    remoteItems = null;
    return item;
  }
  const items = read(KEY.items, []);
  items.unshift(item);
  if (!write(KEY.items, items)) throw new Error('저장 공간이 부족해요. 미리보기 이미지를 줄여 주세요.');
  return item;
}
export function deleteMyItem(id) {
  if (MODE === 'shared') {
    mine.items = mine.items.filter((it) => it.id !== id);
    remoteItems = null;
    push(sb.from('items').delete().eq('id', id));
    return;
  }
  write(KEY.items, read(KEY.items, []).filter((it) => it.id !== id));
}
export function myItems() {
  if (MODE === 'shared') return mine.items;
  const id = me().id;
  return read(KEY.items, []).filter((it) => it.sellerId === id);
}

// ── 구매 요청 ──
export function purchases() { return MODE === 'shared' ? mine.purchases : read(KEY.purchases, []); }
export function requestPurchase(item) {
  if (purchases().some((p) => p.itemId === item.id)) return false;
  const rec = { itemId: item.id, title: item.title, price: item.price, status: '결제 대기', at: today() };
  if (MODE === 'shared') {
    mine.purchases.unshift(rec);
    push(sb.from('purchases').insert({ item_id: item.id, buyer_id: uid, amount: item.price }), '구매 요청을 저장하지 못했어요');
    return true;
  }
  const list = read(KEY.purchases, []); list.unshift(rec); write(KEY.purchases, list);
  return true;
}

// ── 의견 ──
export function sendFeedback(text) {
  if (MODE === 'shared') { push(sb.from('feedback').insert({ user_id: uid, body: text.slice(0, 1000) })); return; }
  const list = read(KEY.feedback, []); list.push({ text: text.slice(0, 1000), at: new Date().toISOString() }); write(KEY.feedback, list);
}

// ── 장바구니 ──
export const cartIds = () => (MODE === 'shared' ? mine.cart : read(KEY.cart, []));
export function inCart(id) { return cartIds().includes(id); }
export function addToCart(id) {
  if (inCart(id)) return false;
  if (MODE === 'shared') { mine.cart.unshift(id); push(sb.from('cart_items').insert({ user_id: uid, item_id: id })); }
  else write(KEY.cart, [id, ...read(KEY.cart, [])]);
  notify();
  return true;
}
export function removeFromCart(id) {
  if (MODE === 'shared') { mine.cart = mine.cart.filter((x) => x !== id); push(sb.from('cart_items').delete().eq('item_id', id)); }
  else write(KEY.cart, read(KEY.cart, []).filter((x) => x !== id));
  notify();
}
export async function cartItems() {
  const all = await listItems();
  return cartIds().map((id) => all.find((it) => it.id === id)).filter(Boolean);
}
export async function checkoutCart() {
  const items = await cartItems();
  let n = 0;
  for (const it of items) if (requestPurchase(it)) n++;
  if (MODE === 'shared') { mine.cart = []; push(sb.from('cart_items').delete().eq('user_id', uid)); }
  else write(KEY.cart, []);
  notify();
  return n;
}

// ── 좋아요 ──
const likedIds = () => (MODE === 'shared' ? [...mine.likes] : read(KEY.likes, []));
export function isLiked(id) { return MODE === 'shared' ? mine.likes.has(id) : read(KEY.likes, []).includes(id); }
export function toggleLike(id) {
  const on = !isLiked(id);
  if (MODE === 'shared') {
    if (on) { mine.likes.add(id); push(sb.from('likes').insert({ user_id: uid, item_id: id })); }
    else { mine.likes.delete(id); push(sb.from('likes').delete().eq('item_id', id)); }
  } else {
    const ids = read(KEY.likes, []);
    write(KEY.likes, on ? [id, ...ids] : ids.filter((x) => x !== id));
  }
  return on;
}
// 서버 집계(item.likes)에는 불러올 때의 내 좋아요가 들어 있으므로 그 뒤 바뀐 만큼만 더하고 뺀다
export function likeCount(item) {
  const now = isLiked(item.id) ? 1 : 0;
  const atLoad = MODE === 'shared' ? (mine.likedAtLoad.has(item.id) ? 1 : 0) : 0;
  return Math.max(0, (item.likes || 0) - atLoad + now);
}
export async function likedItems() {
  const all = await listItems();
  return likedIds().map((id) => all.find((it) => it.id === id)).filter(Boolean);
}

// ── 평가·후기 ──
const localReviews = () => read(KEY.reviews, []);
export async function reviewsFor(id) {
  if (sb) {
    const { data, error } = await sb.from('reviews').select('*').eq('item_id', id).order('created_at', { ascending: false });
    const remote = error ? [] : data.map(fromReview);
    const local = MODE === 'shared' ? [] : localReviews().filter((r) => r.itemId === id);
    const myId = me().id;
    return [...local, ...remote].sort((a, b) => (b.authorId === myId) - (a.authorId === myId) || (a.sample - b.sample) || String(b.at).localeCompare(String(a.at)));
  }
  return [...localReviews().filter((r) => r.itemId === id), ...(await sampleReviews()).filter((r) => r.itemId === id)];
}
export async function ratingSummary(id) {
  const list = await reviewsFor(id);
  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;
  return { count: list.length, avg: Math.round(avg * 10) / 10 };
}
export async function allRatings() {
  const acc = {};
  const add = (id, sum, count) => { const m = (acc[id] ||= { sum: 0, count: 0 }); m.sum += sum; m.count += count; };
  if (sb) {
    for (const s of Object.values(await stats())) if (s.rating_count) add(s.item_id, Number(s.rating_avg) * s.rating_count, Number(s.rating_count));
    if (MODE !== 'shared') for (const r of localReviews()) add(r.itemId, r.rating, 1);
  } else {
    for (const r of [...localReviews(), ...(await sampleReviews())]) add(r.itemId, r.rating, 1);
  }
  const out = {};
  for (const k in acc) out[k] = { count: acc[k].count, avg: Math.round((acc[k].sum / acc[k].count) * 10) / 10 };
  return out;
}
export const canReview = (id) => purchases().some((p) => p.itemId === id);
export function myReview(id) {
  if (MODE === 'shared') return mine.reviews.find((r) => r.itemId === id) || null;
  return localReviews().find((r) => r.itemId === id && r.authorId === me().id) || null;
}
export async function saveReview(id, rating, text) {
  const rec = { itemId: id, rating: Math.min(5, Math.max(1, rating | 0)), text: text.trim().slice(0, 500), author: me().nickname || '구매자', authorId: me().id, at: today() };
  if (MODE === 'shared') {
    const prev = myReview(id);
    const row = { item_id: id, user_id: uid, rating: rec.rating, body: rec.text, author: rec.author };
    const { error } = prev
      ? await sb.from('reviews').update({ rating: row.rating, body: row.body, author: row.author }).eq('item_id', id).eq('user_id', uid)
      : await sb.from('reviews').insert(row);
    if (error) throw new Error('후기를 저장하지 못했어요. 잠시 후 다시 해 주세요.');
    mine.reviews = [rec, ...mine.reviews.filter((r) => r.itemId !== id)];
    remoteStats = null;
    return;
  }
  write(KEY.reviews, [rec, ...localReviews().filter((r) => !(r.itemId === id && r.authorId === me().id))]);
}

// ── 지우기 ──
export async function resetAll() {
  Object.values(KEY).forEach((k) => { try { localStorage.removeItem(k); } catch {} });
  if (MODE === 'shared') {
    await Promise.all([
      sb.from('likes').delete().eq('user_id', uid), sb.from('cart_items').delete().eq('user_id', uid),
      sb.from('reviews').delete().eq('user_id', uid)]);
    mine.likes.clear(); mine.cart = []; mine.reviews = [];
    notify();
  }
}

// 장바구니 개수 같은 공통 표시를 갱신하라는 신호
function notify() { window.dispatchEvent(new CustomEvent('vz:cart')); }

export const fee = (price) => Math.round(price * CONFIG.platformFeeRate);
