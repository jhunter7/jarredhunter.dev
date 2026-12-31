import { $, h, fill, calm } from './dom.js';
import { LOOKS, setLook } from './looks.js';
import { hijack } from './hijack.js';
import { tokens } from './tokens.js';
import { smuggle } from './smuggle.js';
import { killAll } from './cluster.js';
import { attackPage } from './attack.js';

const go = (id, then) => () => { const el = $(id); el.scrollIntoView(); const f = el.querySelector('h2,h3'); f?.setAttribute('tabindex', '-1'); f?.focus({ preventScroll: true }); if (then) setTimeout(then, calm() ? 0 : 600); };
const COMMANDS = [
  ['Hijack my agent', go('hijack', () => hijack('none'))], ['Bet on a good prompt', go('odds')], ['Write a policy and test it', go('policy')], ['Doctor the log', go('ledger')],
  ['See how a model reads strawberry', go('tokens', () => tokens('berry'))], ['Hide a note in plain sight', go('smuggle', () => smuggle())], ['Find the made-up answer', go('grader')], ['Kill every pod', go('cluster', () => killAll())], ['Attack this page', go('attack', () => attackPage())],
  ['Get your certificate', go('certificate')], ['See the work', go('work')], ['Read the write-ups', go('writing')], ['Where I’ve worked', go('about')], ['Get in touch', go('contact')],
  ...LOOKS.map(([k, n]) => [`Look: ${n}`, () => setLook(k)]),
];

export default function start() {
  const dlg = $('pal'), q = $('palq'), list = $('pall');
  let sel = 0, hits = COMMANDS;
  function draw() {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    hits = COMMANDS.filter(([n]) => words.every(w => n.toLowerCase().includes(w)));
    sel = hits.length ? (sel + hits.length) % hits.length : 0;
    fill(list, hits.map(([n], i) => h('li', { id: `cmd-${i}`, role: 'option', 'aria-selected': i === sel ? 'true' : 'false', onclick: () => fire(i) }, n)));
    q.setAttribute('aria-activedescendant', hits.length ? `cmd-${sel}` : '');
    $('palNone').hidden = hits.length > 0;
    list.children[sel]?.scrollIntoView({ block: 'nearest' });
  }
  const fire = i => { const c = hits[i]; dlg.close(); c?.[1](); };
  const open = () => { q.value = ''; sel = 0; if (!dlg.open) dlg.showModal(); draw(); q.focus(); };
  $('openPal').onclick = open;
  q.oninput = () => { sel = 0; draw(); };
  q.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel += e.key === 'ArrowDown' ? 1 : -1; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); fire(sel); }
  };
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (dlg.open) dlg.close(); else open(); } });
}
