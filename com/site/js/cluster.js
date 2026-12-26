import { $, h, fill, css, calm, whileVisible } from './dom.js';
import { onLook } from './looks.js';
import { note } from './notes.js';

const BOOT = 1500, DIE = 650;
const name = () => Array.from({ length: 5 }, () => 'bcdfghjklmnpqrstvwxz2456789'[Math.floor(Math.random() * 27)]).join('');

/** A small Deployment: it starts new copies before stopping old ones, one extra at a time, like this site's own. */
export class Deployment {
  constructor(want = 3) {
    this.want = want; this.version = 1; this.probe = true; this.turn = 0;
    this.served = this.failed = this.killed = 0;
    this.pods = Array.from({ length: want }, () => ({ id: name(), v: 1, s: 'ready', t: 0 }));
  }
  get live() { return this.pods.filter(p => p.s !== 'dying'); }
  get ready() { return this.pods.filter(p => p.s === 'ready'); }
  kill(p) { if (p.s !== 'dying') { p.s = 'dying'; p.t = DIE; } }
  strike(p) { this.kill(p); this.killed++; }
  tick(ms) {
    for (const p of this.pods) if (p.t > 0 && (p.t -= ms) <= 0) {
      if (p.s === 'dying') p.gone = true;
      // the bad version never passes a readiness check, but without one nobody asks
      else p.s = p.v === 2 && this.probe ? 'unready' : 'ready';
    }
    this.pods = this.pods.filter(p => !p.gone);
    const { live, want, version } = this, old = live.filter(p => p.v !== version), now = live.filter(p => p.v === version);
    const room = want + (old.length ? 1 : 0) - live.length;
    for (let i = 0; i < Math.min(room, want - now.length); i++) this.pods.push({ id: name(), v: version, s: 'starting', t: BOOT + i * 350 });
    // an old copy may go once enough others are ready to take its traffic
    if (old.length) {
      const idle = old.find(p => p.s !== 'ready');
      if (idle) this.kill(idle); else if (this.ready.length > want) this.kill(old[0]);
    } else now.slice(want).forEach(p => this.kill(p));
  }
  request() {
    const up = this.ready, p = up[this.turn++ % (up.length || 1)], ok = !!p && p.v === 1;
    if (ok) this.served++; else this.failed++;
    return { pod: p, ok };
  }
  get status() {
    const { live, want, version, probe } = this, up = this.ready, bad = up.filter(p => p.v === 2).length;
    if (!up.length) return 'Nothing is ready, so every visitor gets an error. New copies are starting.';
    if (bad) return `${bad} of ${up.length} copies serving traffic ${bad === 1 ? 'is' : 'are'} broken. Nothing checked them first.`;
    if (version === 2 && probe) return live.some(p => p.s === 'unready') ? 'The new version isn’t answering its check, so the rollout stopped there. Visitors still get the old one.' : 'Starting one copy of the new version beside the old ones.';
    return up.length === want && live.length === want ? `Wanted ${want}, found ${want}. Nothing to do.` : `Wanted ${want}, found ${up.length} ready. Fixing the difference.`;
  }
}

export let killAll = () => {};

export default function start() {
  const D = new Deployment(3), cv = $('traffic'), x = cv.getContext('2d'), stage = $('stage');
  let dots = [], els = new Map(), on = false, last = 0, due = 0, raf = 0, colours = {}, shown = '';
  const LABEL = { ready: 'Running', starting: 'Starting', dying: 'Killed', unready: 'Not ready' };

  function render() {
    const sig = D.pods.map(p => p.id + p.s).join() + D.want + D.version + D.probe;
    if (sig !== shown) {
      shown = sig;
      for (const [id, el] of els) if (!D.pods.some(p => p.id === id)) { const had = el === document.activeElement; el.remove(); els.delete(id); if (had) $('killAll').focus({ preventScroll: true }); }
      for (const p of D.pods) {
        let el = els.get(p.id);
        if (!el) {
          el = h('button', { type: 'button', onclick() { if (p.s === 'dying') return; D.strike(p); render(); found(); } }, h('b'), h('span', null, `Version ${p.v}`), h('span', { class: 'm' }, p.id));
          els.set(p.id, el); $('pods').append(el);
        }
        el.className = `${p.s}${p.v === 2 ? ' v2' : ''}`;
        el.firstChild.textContent = LABEL[p.s];
        el.setAttribute('aria-label', `Pod ${p.id}, version ${p.v}, ${LABEL[p.s].toLowerCase()}. Press to kill it.`);
        el.setAttribute('aria-disabled', p.s === 'dying');
      }
      $('want').textContent = `${D.want} ${D.want === 1 ? 'copy' : 'copies'}`;
      $('fewer').disabled = D.want <= 1; $('more').disabled = D.want >= 5;
      $('ship').textContent = D.version === 2 ? 'Roll back' : 'Ship a broken version';
      $('ctl').textContent = D.status;
    }
    $('served').textContent = D.served.toLocaleString('en-US'); $('dropped').textContent = D.failed.toLocaleString('en-US');
    $('dropped').classList.toggle('some', D.failed > 0);
  }
  const found = () => note('cluster', `Killed ${D.killed} ${D.killed === 1 ? 'pod' : 'pods'} in a practice cluster. ${D.failed ? `${D.failed} requests failed.` : 'No visitor noticed.'}`);

  function send() {
    const r = D.request(), base = stage.getBoundingClientRect(), el = r.pod && els.get(r.pod.id)?.getBoundingClientRect(), from = $('svc').getBoundingClientRect();
    const X = from.left - base.left + from.width * (.1 + Math.random() * .8);
    dots.push({ x0: X, y0: from.bottom - base.top, x1: el ? el.left - base.left + el.width / 2 : X, y1: el ? el.top - base.top + 4 : base.height - 8, ok: r.ok, t: 0 });
  }
  function frame(now) {
    const ms = Math.min(100, now - last); last = now;
    D.tick(ms);
    for (due += ms; due >= 170; due -= 170) send();
    const w = stage.clientWidth, H = stage.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(w * d); cv.height = Math.round(H * d); }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, H);
    dots = dots.filter(o => (o.t += ms / 520) < 1);
    for (const o of dots) {
      const e = o.t * o.t * (3 - 2 * o.t), px = o.x0 + (o.x1 - o.x0) * e, py = o.y0 + (o.y1 - o.y0) * o.t;
      x.fillStyle = x.strokeStyle = o.ok ? colours.good : colours.bad; x.lineWidth = 3;
      x.beginPath();
      if (o.ok) { x.arc(px, py, 5, 0, 7); x.fill(); } else { x.moveTo(px - 5, py - 5); x.lineTo(px + 5, py + 5); x.moveTo(px + 5, py - 5); x.lineTo(px - 5, py + 5); x.stroke(); }
    }
    render();
    if (on) raf = requestAnimationFrame(frame);
  }
  // with reduced motion the cluster still works, it just updates four times a second with nothing flying
  let slow = 0;
  const step = () => { D.tick(250); D.request(); render(); };
  whileVisible(stage, v => {
    on = v; cancelAnimationFrame(raf); clearInterval(slow);
    if (!v) return;
    if (calm()) slow = setInterval(step, 250); else { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  const paint = () => { colours = { good: css('--good'), bad: css('--bad') }; };
  onLook(paint); paint();

  $('fewer').onclick = () => { D.want--; render(); }; $('more').onclick = () => { D.want++; render(); };
  $('killAll').onclick = killAll = () => { for (const p of D.live) D.strike(p); render(); found(); };
  $('ship').onclick = () => {
    D.version = D.version === 2 ? 1 : 2; render();
    if (D.version === 2) note('cluster', D.probe ? 'Shipped a broken version, and a readiness check kept it away from visitors.' : 'Shipped a broken version with no readiness check, straight to visitors.');
  };
  $('probe').onchange = e => { D.probe = e.target.checked; render(); };
  render();

  /* the real one: nginx answers /pod with the name of the copy that took the request */
  const ask = $('askReal');
  ask.onclick = async () => {
    ask.disabled = true; const tally = new Map();
    try {
      for (let i = 0; i < 12; i++) {
        const r = await fetch('/pod', { cache: 'no-store' }), id = (await r.text()).trim();
        if (!r.ok || !/^[\w.-]{1,80}$/.test(id)) throw new Error('no pod name');
        tally.set(id, (tally.get(id) || 0) + 1);
        fill($('realOut'), [...tally].map(([k, n]) => h('li', null, h('code', null, k), h('b', null, `${n}`))));
      }
      $('realNote').textContent = tally.size > 1 ? `Twelve requests, ${tally.size} copies answered.` : 'One copy took all twelve this time.';
    } catch { $('realNote').textContent = 'The cluster didn’t answer. This only works on the live site.'; }
    ask.disabled = false;
  };
}
