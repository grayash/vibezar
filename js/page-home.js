import { mountLayout, card, h } from './common.js';
import { getCatalog, listItems } from './store.js';

mountLayout();
const catalog = await getCatalog();
document.getElementById('cats').append(...catalog.categories.map((c) =>
  h('li', {}, h('a', { href: `browse.html?cat=${c.id}` },
    h('span', { class: 'ico', 'aria-hidden': 'true' }, c.icon), h('b', {}, c.name), h('span', { class: 'muted small' }, c.desc)))));
const items = await listItems({ sort: 'new' });
document.getElementById('latest').append(...items.slice(0, 6).map((it) => card(it, catalog)));
