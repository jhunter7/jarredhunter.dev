import { $, root } from './dom.js';
import seal from './seal.js';
import looks from './looks.js';
import notes, { signed } from './notes.js';
import hijack from './hijack.js';
import odds from './odds.js';
import policy from './policy.js';
import ledger from './ledger.js';
import tokens from './tokens.js';
import smuggle from './smuggle.js';
import grader from './grader.js';
import cluster from './cluster.js';
import attack from './attack.js';
import menu from './menu.js';

function contact() {
  const b = $('mail'), text = b.textContent;
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; setTimeout(() => { b.textContent = text; }, 1500); }
    catch { getSelection().selectAllChildren(b); }
  };
}
// Marks the section being read in the header.
function sections() {
  const links = [...document.querySelectorAll('header nav a')];
  const io = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) for (const a of links) { if (a.hash === `#${e.target.classList.contains('exp') ? 'experiments' : e.target.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  }, { rootMargin: '-45% 0px -50%' });
  for (const s of document.querySelectorAll('main > *, footer')) io.observe(s);
}

// One part failing must not take the rest of the page with it.
for (const part of [() => seal({ onSign: signed }), looks, notes, hijack, odds, policy, ledger, tokens, smuggle, grader, cluster, attack, menu, contact, sections]) {
  try { part(); } catch (e) { console.error(e); }
}
root.classList.add('ready');
