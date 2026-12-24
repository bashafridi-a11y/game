import { cursorCanvas, type CursorTool } from './cursors';
import { manualPages, pageText, type Block, type Page } from './manualData';
import { h, isOpen, closeModal, openModal } from './modal';

/**
 * The in-game manual: a window with a page list, a search box and the
 * selected page. Opens from the start screen, the Help button, the game
 * menu and the help key; pauses the game while open.
 */
export function toggleManual(page?: string): void {
  if (isOpen('manual') && !page) closeModal('manual');
  else openManual(page);
}

export function openManual(pageId = 'start'): void {
  const pages = manualPages(); // rebuilt each time so key bindings are current
  const win = h('div', 'window manual');
  const head = h('div', 'window-head');
  head.append(h('div', 'window-title', 'Nations Through Fire · Manual'));
  const search = h('input', 'manual-search');
  search.type = 'search';
  search.placeholder = 'Search the manual…';
  const close = h('button', 'window-close', '✕');
  close.title = 'Close (Esc)';
  close.addEventListener('click', () => closeModal('manual'));
  head.append(search, close);
  const body = h('div', 'manual-body');
  const nav = h('div', 'manual-nav');
  const content = h('div', 'manual-content');
  body.append(nav, content);
  win.append(head, body);

  let current = pages.find((p) => p.id === pageId) ?? pages[0];
  const show = (p: Page, query = '') => {
    current = p;
    for (const b of nav.querySelectorAll('button')) b.classList.toggle('active', (b as HTMLElement).dataset.page === p.id);
    content.replaceChildren(...renderPage(p, query));
    content.scrollTop = 0;
  };
  const listNav = (list: Page[], query: string) => {
    nav.replaceChildren();
    for (const p of list) {
      const b = h('button', 'manual-tab', p.title);
      b.dataset.page = p.id;
      b.addEventListener('click', () => show(p, query));
      nav.append(b);
    }
    if (!list.length) nav.append(h('div', 'manual-none', 'No pages match.'));
  };
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    const hits = q ? pages.filter((p) => pageText(p).toLowerCase().includes(q)) : pages;
    listNav(hits, q);
    if (hits.length) show(hits.includes(current) ? current : hits[0], q);
    else content.replaceChildren(h('p', 'manual-p', `Nothing found for “${search.value}”.`));
  });
  listNav(pages, '');
  show(current);
  openModal('manual', win);
  search.focus({ preventScroll: true });
}

function mark(text: string, q: string): Node[] {
  if (!q) return [document.createTextNode(text)];
  const out: Node[] = [];
  const low = text.toLowerCase();
  let i = 0;
  for (;;) {
    const j = low.indexOf(q, i);
    if (j < 0) break;
    out.push(document.createTextNode(text.slice(i, j)), h('mark', undefined, text.slice(j, j + q.length)));
    i = j + q.length;
  }
  out.push(document.createTextNode(text.slice(i)));
  return out;
}

function renderPage(p: Page, q: string): HTMLElement[] {
  const out: HTMLElement[] = [h('h2', 'manual-h1', p.title)];
  for (const b of p.blocks) out.push(renderBlock(b, q));
  return out;
}

function renderBlock(b: Block, q: string): HTMLElement {
  if ('h' in b) {
    const e = h('h3', 'manual-h');
    e.append(...mark(b.h, q));
    return e;
  }
  if ('p' in b) {
    const e = h('p', 'manual-p');
    e.append(...mark(b.p, q));
    return e;
  }
  if ('list' in b) {
    const ul = h('ul', 'manual-list');
    for (const t of b.list) {
      const li = h('li');
      li.append(...mark(t, q));
      ul.append(li);
    }
    return ul;
  }
  if ('keys' in b) {
    const t = h('table', 'manual-keys');
    for (const [k, v] of b.keys) {
      const tr = h('tr');
      const th = h('th');
      th.append(h('kbd', undefined, k));
      const td = h('td');
      td.append(...mark(v, q));
      tr.append(th, td);
      t.append(tr);
    }
    return t;
  }
  if ('cursors' in b) {
    const wrap = h('div', 'manual-cursors');
    for (const [tool, v] of b.cursors) {
      const item = h('div', 'manual-cursor');
      const img = h('img');
      img.src = cursorCanvas(tool as CursorTool, 72).toDataURL();
      img.alt = tool;
      const span = h('span');
      span.append(...mark(v, q));
      item.append(img, span);
      wrap.append(item);
    }
    return wrap;
  }
  const t = h('table', 'manual-table');
  const head = h('tr');
  for (const c of b.table.head) head.append(h('th', undefined, c));
  t.append(head);
  for (const r of b.table.rows) {
    const tr = h('tr');
    for (const c of r) {
      const td = h('td');
      td.append(...mark(c, q));
      tr.append(td);
    }
    t.append(tr);
  }
  const wrap = h('div', 'manual-table-wrap');
  wrap.append(t);
  return wrap;
}
