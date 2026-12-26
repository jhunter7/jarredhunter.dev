import { $, h, fill, css, root, calm, whileVisible } from './dom.js';
import { sha256, hex, bit } from './sha256.js';

/* Four rings, each with its lobes, depth and twist read from eight bytes of the hash,
   inside a rim of 256 ticks: one per bit, long for 1 and short for 0. */
const RING = [[.785, .1], [.565, .098], [.35, .098], [.15, .083]];
const layers = bytes => RING.map(([c, a], i) => {
  const q = bytes.slice(i * 8, i * 8 + 8);
  return {
    c, a: a * (.72 + q[0] / 255 * .4), dir: i % 2 ? -1 : 1,
    n: [24, 17, 11, 6][i] + q[1] % [17, 13, 9, 6][i], m: [7, 5, 4, 3][i] + q[2] % [9, 7, 5, 4][i],
    mix: .3 + q[3] / 255 * .45, tw: .5 + q[4] / 255 * 1.5, ph: q[5] / 255 * 6.283, rot: q[6] / 255 * 6.283,
  };
});
const radius = (l, t, k, open) => l.c + open * l.a * ((1 - l.mix) * Math.sin(l.n * t + k * l.tw + l.ph) + l.mix * Math.cos(l.m * t - k * l.tw * .6 + l.rot));

function trace(x, R, l, k, o) {
  const N = o.moving ? l.n * 11 : Math.max(260, l.n * 22), spin = o.turn * l.dir;
  for (let i = 0; i <= N; i++) {
    const t = i / N * 6.28319, r = R * radius(l, t, k * (1 + o.twist), o.open);
    x.lineTo(Math.cos(t + spin) * r, Math.sin(t + spin) * r);
  }
  x.closePath();
}
function engrave(x, R, ls, o, inks, lines) {
  ls.forEach((l, i) => {
    x.strokeStyle = inks[i];
    for (let k = 0; k < lines; k++) {
      x.beginPath();
      trace(x, R, l, k / lines * 6.283 / (l.tw > 1 ? 1 : 1.4), o);
      x.stroke();
    }
  });
}
function rim(x, R, bytes, o) {
  x.lineCap = 'butt';
  for (let i = 0; i < 256; i++) {
    const one = bit(bytes, i), hot = o.flipped?.has(i), a = i / 256 * 6.28319 - 1.5708;
    const from = R * .925, to = R * (hot ? 1 : one ? .972 : .943);
    x.globalAlpha = hot ? 1 : one ? .85 : .4;
    x.strokeStyle = hot ? o.hot : o.ink;
    x.lineWidth = Math.max(1, R * (hot ? .011 : .006));
    x.beginPath(); x.moveTo(Math.cos(a) * from, Math.sin(a) * from); x.lineTo(Math.cos(a) * to, Math.sin(a) * to); x.stroke();
  }
}

/** Draws at the origin of x with radius R. While it is moving it uses fewer lines, which nobody can count. */
export function drawSeal(x, R, opts) {
  const o = { open: 1, turn: 0, twist: 0, ink: css('--ink'), hot: css('--accent'), look: root.dataset.look, ...opts };
  const ls = layers(o.bytes), inks = ['--i1', '--i2', '--i3', '--i4'].map(css);
  x.save();
  x.lineJoin = 'round';
  if (o.look === 'banknote') {
    x.globalCompositeOperation = 'multiply'; x.lineWidth = R * .0026; x.globalAlpha = .8;
    engrave(x, R, ls, o, inks, o.moving ? 9 : 20);
  } else if (o.look === 'ultraviolet') {
    x.globalCompositeOperation = 'lighter';
    x.lineWidth = R * .017; x.globalAlpha = .045; engrave(x, R, ls, o, inks, o.moving ? 4 : 10);
    x.lineWidth = R * .003; x.globalAlpha = .62; engrave(x, R, ls, o, inks, o.moving ? 9 : 20);
  } else if (o.look === 'blueprint') {
    x.lineWidth = R * .0032; x.globalAlpha = .85; engrave(x, R, ls, o, inks, 6);
    x.globalAlpha = .75; x.setLineDash([9, 5]); x.strokeStyle = inks[2];
    for (const l of ls) { x.beginPath(); x.arc(0, 0, R * l.c, 0, 7); x.stroke(); }
    x.setLineDash([16, 4, 3, 4]); x.beginPath(); x.moveTo(-R * .9, 0); x.lineTo(R * .9, 0); x.moveTo(0, -R * .9); x.lineTo(0, R * .9); x.stroke(); x.setLineDash([]);
    x.globalAlpha = 1; x.font = `600 ${Math.max(13, R * .056)}px "Barlow Condensed",sans-serif`; x.textAlign = 'left'; x.fillStyle = x.strokeStyle = inks[3];
    ls.slice(0, 3).forEach((l, i) => {
      const a = -.62 - i * .12, r = R * l.c, px = Math.cos(a) * r, py = Math.sin(a) * r, tx = R * .74, ty = -R * .95 + (2 - i) * R * .085;
      x.beginPath(); x.moveTo(px, py); x.lineTo(tx - 5, ty - 4); x.stroke();
      x.beginPath(); x.arc(px, py, 2.6, 0, 7); x.fill(); x.fillText(`${l.n} lobes`, tx, ty);
    });
  } else if (o.look === 'print') {
    x.globalCompositeOperation = 'multiply';
    ls.forEach((l, i) => {
      x.save(); x.translate(i % 2 ? R * .014 : -R * .012, i % 2 ? -R * .01 : R * .012); x.fillStyle = inks[i];
      x.beginPath(); trace(x, R, { ...l, a: l.a * 1.25 }, 0, o);
      const hole = R * Math.max(0, l.c - l.a * 1.9);
      if (i < 3) { x.moveTo(hole, 0); x.arc(0, 0, hole, 0, 6.2832, true); }
      x.globalAlpha = .94; x.fill('evenodd');
      if (i < 3) { x.globalAlpha = 1; x.strokeStyle = inks[i]; x.lineWidth = R * .012; x.beginPath(); trace(x, R, { ...l, c: l.c - .13 }, 2, o); x.stroke(); }
      x.restore();
    });
  } else {
    const n = 84, off = document.createElement('canvas'); off.width = off.height = n * 3;
    const y = off.getContext('2d', { willReadFrequently: true }); y.translate(n * 1.5, n * 1.5); y.globalAlpha = .5;
    engrave(y, n * 1.48, ls, o, ['#fff', '#fff', '#fff', '#fff'], 9);
    const p = y.getImageData(0, 0, n * 3, n * 3).data, c = 2 * R / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let a = 0;
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) a += p[((j * 3 + u) * n * 3 + i * 3 + v) * 4 + 3];
      a /= 2295; if (a < .06) continue;
      const dx = (i + .5) * c - R, dy = (j + .5) * c - R, q = Math.hypot(dx, dy) / R;
      x.fillStyle = inks[q > .68 ? 0 : q > .455 ? 1 : q > .245 ? 2 : 3]; x.globalAlpha = .35 + a * .65;
      x.beginPath(); x.arc(dx, dy, c * Math.min(.5, .16 + a * .5), 0, 7); x.fill();
    }
  }
  x.globalCompositeOperation = 'source-over';
  rim(x, R, o.bytes, o);
  x.restore();
}

/* ---------- the one in the hero ---------- */
export const signature = { name: 'Jarred Hunter', bytes: sha256('Jarred Hunter') };
export let redrawSeal = () => {};
export let bloomSeal = () => {};

export default function start({ onSign }) {
  const cv = $('seal'), x = cv.getContext('2d');
  let drawn = signature.bytes, flipped = null, open = 1, raf = 0, spin = 0, turn = 0, twist = 0, aim = [0, 0], fade = 0;

  redrawSeal = moving => {
    const s = cv.clientWidth, d = Math.min(devicePixelRatio || 1, 2);
    if (!s) return;
    const px = Math.round(s * d);
    if (cv.width !== px) cv.width = cv.height = px;
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, s, s); x.translate(s / 2, s / 2);
    drawSeal(x, s / 2 * .985, { bytes: drawn, open, turn, twist, flipped, moving: moving === true });
  };

  // the old pattern relaxes into circles, then the new one opens out of them
  bloomSeal = next => {
    cancelAnimationFrame(raf);
    if (calm()) { next?.(); open = 1; redrawSeal(); return; }
    const t0 = performance.now(); let swapped = false;
    const frame = t => {
      const p = Math.min(1, (t - t0) / 640);
      if (p >= .38 && !swapped) { swapped = true; next?.(); }
      open = p < .38 ? Math.cos(p / .38 * 1.5708) : 1 - (1 - (p - .38) / .62) ** 3;
      redrawSeal(p < 1);
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };

  const showHash = (bytes, old) => {
    const a = hex(bytes), o = old && hex(old);
    fill($('hash'), [...a].map((c, i) => o && o[i] !== c ? h('b', null, c) : c));
  };
  const sign = name => {
    if (name === signature.name) return;
    const old = signature.bytes, bytes = sha256(name), was = signature.name, changed = new Set();
    for (let i = 0; i < 256; i++) if (bit(bytes, i) !== bit(old, i)) changed.add(i);
    signature.bytes = bytes; signature.name = name;
    showHash(bytes, old);
    $('bits').textContent = `From “${was || 'nothing'}” to “${name || 'nothing'}”, ${changed.size} of 256 bits flipped.`;
    bloomSeal(() => { drawn = bytes; flipped = changed; });
    clearTimeout(fade);
    fade = setTimeout(() => { flipped = null; redrawSeal(); }, 2600);
    onSign?.();
  };
  $('name').addEventListener('input', e => sign(e.target.value));
  $('flip').addEventListener('click', () => {
    const v = $('name').value || 'Jarred Hunter', at = [...v].flatMap((c, i) => /[a-z]/i.test(c) ? [i] : []);
    if (!at.length) return;
    const i = at[Math.floor(Math.random() * at.length)], up = v[i] === v[i].toUpperCase();
    let c; do c = String.fromCharCode(97 + Math.floor(Math.random() * 26)); while (c === v[i].toLowerCase());
    $('name').value = v.slice(0, i) + (up ? c.toUpperCase() : c) + v.slice(i + 1);
    sign($('name').value);
  });
  showHash(drawn);

  // the rings follow a mouse, geared against each other, and settle when it leaves
  const settle = () => {
    turn += (aim[0] - turn) * .09; twist += (aim[1] - twist) * .09;
    const moving = Math.abs(aim[0] - turn) + Math.abs(aim[1] - twist) > .002;
    redrawSeal(moving && visible);
    spin = moving && visible ? requestAnimationFrame(settle) : 0;
  };
  let visible = true;
  whileVisible(cv, v => { visible = v; });
  const point = (a, b) => { aim = [a, b]; if (!spin && !calm()) spin = requestAnimationFrame(settle); };
  cv.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = cv.getBoundingClientRect();
    point(((e.clientX - r.left) / r.width - .5) * .7, ((e.clientY - r.top) / r.height - .5) * .9);
  });
  cv.addEventListener('pointerleave', () => point(0, 0));
  const ro = new ResizeObserver(() => redrawSeal()); ro.observe(cv);
  document.fonts?.ready.then(() => redrawSeal());
}
