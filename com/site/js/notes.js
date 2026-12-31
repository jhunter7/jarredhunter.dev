import { $, h, fill, css, store, whileVisible } from './dom.js';
import { drawSeal, signature } from './seal.js';
import { hex } from './sha256.js';
import { onLook } from './looks.js';

export const EXPERIMENTS = [['hijack', 'Hijack my agent'], ['odds', 'Bet on a good prompt'], ['policy', 'Write the policy'], ['ledger', 'Doctor the log'], ['tokens', 'Read like a model'], ['smuggle', 'Smuggle a note'], ['grader', 'Fool the grader'], ['cluster', 'Break the cluster'], ['attack', 'Attack this page']];
let found = {};
try { found = JSON.parse(store.get('jh-notes')) || {}; } catch { /* unreadable notes start afresh */ }
let refresh = () => {};

/** Records what the visitor found. Kept in this browser only. */
export function note(id, text) {
  if (found[id] === text) return;
  found[id] = text; store.set('jh-notes', JSON.stringify(found)); refresh();
}
export const signed = () => refresh();

function wrap(x, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (x.measureText(next).width > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}
/** The certificate, drawn at 1600 by 1000 whatever size it is shown at. */
function certificate(cv) {
  const x = cv.getContext('2d'), W = cv.width = 1600, H = cv.height = 1000;
  const [field, ink, soft, accent, disp, wt] = ['--field', '--ink', '--soft', '--accent', '--disp', '--wt'].map(css);
  const list = EXPERIMENTS.filter(([id]) => found[id]), name = signature.name.trim() || 'Someone';
  x.fillStyle = field; x.fillRect(0, 0, W, H);
  x.strokeStyle = ink; x.lineWidth = 3; x.strokeRect(36, 36, W - 72, H - 72); x.lineWidth = 1; x.strokeRect(46, 46, W - 92, H - 92);
  // on its own layer, because some looks blend their inks and would blend with the paper too
  const layer = document.createElement('canvas'), z = layer.getContext('2d'); layer.width = layer.height = 780;
  z.translate(390, 390); drawSeal(z, 350, { bytes: signature.bytes }); x.drawImage(layer, 800, 110);
  x.fillStyle = ink; x.textBaseline = 'alphabetic';
  let big = 92; const upper = css('--case') === 'uppercase' ? name.toUpperCase() : name;
  do { x.font = `${wt} ${big -= 4}px ${disp}`; } while (x.measureText(upper).width > 680 && big > 30);
  x.fillText(upper, 96, 190);
  x.font = '500 30px Geist,sans-serif'; x.fillStyle = soft;
  x.fillText(list.length ? `ran ${list.length} of ${EXPERIMENTS.length} experiments at jarredhunter.com` : 'has not broken anything yet', 98, 246);
  // the notes shrink until all of them fit above the hash
  let size = 25, rows;
  do { x.font = `500 ${--size}px Geist,sans-serif`; rows = EXPERIMENTS.map(([id, title]) => wrap(x, found[id] || title, 580)); }
  while (size > 15 && rows.flat().length * size * 1.3 + rows.length * size * .55 > 560);
  let y = 318;
  EXPERIMENTS.forEach(([id], i) => {
    x.lineWidth = 2; x.strokeStyle = soft; x.fillStyle = accent;
    x.beginPath(); x.arc(106, y - size / 3, size * .29, 0, 7); if (found[id]) x.fill(); else x.stroke();
    x.fillStyle = found[id] ? ink : soft;
    for (const l of rows[i]) { x.fillText(l, 132, y); y += size * 1.3; }
    y += size * .55;
  });
  x.font = '400 19px "JetBrains Mono",monospace'; x.fillStyle = soft;
  const a = hex(signature.bytes); x.fillText(a.slice(0, 32), 98, H - 104); x.fillText(a.slice(32), 98, H - 76);
  x.textAlign = 'right'; x.font = '500 22px Geist,sans-serif';
  x.fillText(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), W - 96, H - 76); x.textAlign = 'left';
}

export default function start() {
  const cv = $('cert');
  const links = EXPERIMENTS.map(([id, name]) => h('li', { 'data-id': id }, h('a', { href: `#${id}` }, name)));
  fill($('index'), links, h('li', null, h('a', { href: '#certificate' }, 'Get your certificate')));
  // drawing it takes a moment, so it waits for a pause in typing and for someone to look
  let queued = 0, stale = true, seen = false;
  const redraw = () => { stale = true; clearTimeout(queued); if (seen) queued = setTimeout(() => { stale = false; certificate(cv); }, 120); };
  whileVisible(cv, v => { seen = v; if (v && stale) redraw(); });
  refresh = () => {
    const n = EXPERIMENTS.filter(([id]) => found[id]).length;
    for (const li of links) { const d = !!found[li.dataset.id]; li.classList.toggle('done', d); li.firstChild.setAttribute('aria-label', li.firstChild.textContent + (d ? ', done' : '')); }
    $('progress').textContent = n === 0 ? 'Each one you try adds a line to your certificate.' : n === EXPERIMENTS.length ? 'All nine done. Your certificate is ready.' : `${n} of ${EXPERIMENTS.length} done.`;
    fill($('found'), EXPERIMENTS.map(([id, name]) => h('li', { class: found[id] ? 'done' : '' }, found[id] || h('a', { href: `#${id}` }, name))));
    redraw();
  };
  if ($('certName').value !== signature.name) $('certName').value = signature.name;
  $('certName').addEventListener('input', e => { $('name').value = e.target.value; $('name').dispatchEvent(new Event('input')); });
  $('name').addEventListener('input', e => { $('certName').value = e.target.value; });
  $('flip').addEventListener('click', () => { $('certName').value = $('name').value; });
  $('certSave').onclick = () => { certificate(cv); cv.toBlob(b => {
    const a = h('a', { href: URL.createObjectURL(b), download: 'jarredhunter-lab-certificate.png' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }); };
  $('certClear').onclick = () => { found = {}; store.set('jh-notes', '{}'); refresh(); };
  onLook(refresh);
  document.fonts?.ready.then(refresh); refresh();
}
