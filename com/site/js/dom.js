// Every element on the page is built here or in the HTML. Nothing is ever parsed from a string,
// which is what lets the server's policy switch HTML injection off (require-trusted-types-for).
export const $ = id => document.getElementById(id);
export const root = globalThis.document?.documentElement;
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const css = name => getComputedStyle(root).getPropertyValue(name).trim();

function build(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
export const h = (tag, props, ...kids) => build(document.createElement(tag), props, kids);
export const svg = (tag, props, ...kids) => build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, kids);
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat().filter(k => k != null && k !== false)); return el; };

// A row of buttons where exactly one is pressed.
export function segment(el, options, pick) {
  const press = key => { for (const b of el.children) b.setAttribute('aria-pressed', b.dataset.k === key); };
  fill(el, options.map(([k, label]) => h('button', { type: 'button', 'data-k': k, onclick() { press(k); pick(k); } }, label)));
  return press;
}

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode: it lasts for this visit */ } },
};

// Calls back with true while the element is on screen, false once it leaves or the tab is hidden.
export function whileVisible(el, fn) {
  let seen = false, on = false;
  const tell = () => { const now = seen && !document.hidden; if (now !== on) fn(on = now); };
  new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; tell(); }).observe(el);
  document.addEventListener('visibilitychange', tell);
}
