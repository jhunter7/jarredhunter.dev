import { $, css, whileVisible } from './dom.js';
import { onLook } from './looks.js';
import { note } from './notes.js';

const HOLD = [50, 75, 90, 95, 98, 99, 99.5, 99.9, 99.99], TRIES = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500];
/** The chance that at least one of n independent tries gets past a defense that holds `hold` percent of the time. */
export const breach = (hold, n) => 1 - (hold / 100) ** n;
export function percent(p) {
  const v = p * 100;
  if (v > 99.99) return 'over 99.99%';
  return `${v >= 99 ? Math.floor(v * 100) / 100 : v >= 10 ? Math.round(v) : +v.toPrecision(2)}%`;
}

export default function start() {
  const cv = $('dots'), x = cv.getContext('2d'), hold = $('holdRate'), tries = $('tries');
  let rolls = [];
  const count = n => n.toLocaleString('en-US');
  const roll = () => { rolls = Array.from({ length: TRIES.at(-1) }, () => Math.random() * 100); };

  function draw() {
    const w = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2), n = TRIES[tries.value], ok = HOLD[hold.value];
    if (!w) return;
    cv.width = w * d; cv.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);
    let cols = 1; while (Math.floor(H / (w / cols)) * cols < n) cols++;
    const c = Math.min(w / cols, 64), on = css('--on');
    x.fillStyle = on; x.strokeStyle = on;
    for (let i = 0; i < n; i++) {
      const px = (i % cols + .5) * c, py = (Math.floor(i / cols) + .5) * c, through = rolls[i] >= ok;
      x.globalAlpha = through ? 1 : .28;
      x.beginPath(); x.arc(px, py, c * (through ? .46 : .17), 0, 7); x.fill();
    }
  }
  function update(touched) {
    const ok = HOLD[hold.value], n = TRIES[tries.value], through = rolls.slice(0, n).filter(r => r >= ok).length, chance = percent(breach(ok, n));
    $('holdOut').textContent = `${ok}%`; $('triesOut').textContent = count(n);
    hold.setAttribute('aria-valuetext', `${ok} percent`); tries.setAttribute('aria-valuetext', `${count(n)} tries`);
    $('chance').textContent = chance;
    $('through').textContent = `In this batch, ${count(through)} of ${count(n)} got through.`;
    draw();
    if (touched) note('odds', `Found that a defense holding ${ok}% of the time has a ${chance} chance of failing within ${count(n)} ${n === 1 ? 'try' : 'tries'}.`);
  }
  for (const s of [hold, tries]) s.addEventListener('input', () => update(true));
  $('reroll').onclick = () => { roll(); update(true); };
  roll(); update();
  const ro = new ResizeObserver(draw); ro.observe(cv);
  onLook(draw);
  whileVisible(cv, v => { if (v) draw(); });
}
