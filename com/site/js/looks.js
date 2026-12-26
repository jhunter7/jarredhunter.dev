import { $, h, fill, root, store, calm } from './dom.js';
import { redrawSeal } from './seal.js';

export const LOOKS = [['banknote', 'Banknote'], ['ultraviolet', 'Ultraviolet'], ['blueprint', 'Blueprint'], ['print', 'Print shop'], ['console', 'Console']];
const dark = globalThis.matchMedia?.('(prefers-color-scheme:dark)');
const changed = new Set();
export const onLook = fn => changed.add(fn); // canvases read their colours once, so they redraw here

function apply(key) {
  root.dataset.look = key;
  for (const b of $('looks').children) b.setAttribute('aria-pressed', b.dataset.k === key);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--field').trim();
  redrawSeal();
  for (const fn of changed) fn();
}

// The new look spreads out from the swatch that was pressed.
export function setLook(key, from) {
  store.set('jh-look', key);
  if (key === root.dataset.look) return;
  if (!document.startViewTransition || calm() || document.hidden) return apply(key);
  const r = from?.getBoundingClientRect(), cx = r ? r.left + r.width / 2 : innerWidth / 2, cy = r ? r.top + r.height / 2 : 0;
  const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
  document.startViewTransition(() => apply(key)).ready.then(() => {
    root.animate({ clipPath: [`circle(0 at ${cx}px ${cy}px)`, `circle(${far}px at ${cx}px ${cy}px)`] },
      { duration: 520, easing: 'cubic-bezier(.3,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => { /* a second press skips the first animation */ });
}

export default function start() {
  fill($('looks'), LOOKS.map(([k, n]) => h('button', { type: 'button', 'data-k': k, title: n, 'aria-label': `${n} look`, onclick: e => setLook(k, e.currentTarget) }, h('i'))));
  dark.addEventListener('change', () => { if (!store.get('jh-look')) apply(dark.matches ? 'ultraviolet' : 'banknote'); });
  apply(root.dataset.look);
}
