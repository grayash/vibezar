import { mountLayout, card } from './common.js';
import { getCatalog, listItems } from './store.js';

mountLayout();
const catalog = await getCatalog();
const items = await listItems({ sort: 'new' });
document.getElementById('latest').append(...items.slice(0, 8).map((it) => card(it, catalog)));
