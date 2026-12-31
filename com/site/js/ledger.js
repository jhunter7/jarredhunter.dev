import { $, h, fill } from './dom.js';
import { sha256, hex } from './sha256.js';
import { note } from './notes.js';

// What the gate decided in "Hijack my agent" with a policy enforced, in order.
export const LOG = [['ALLOW', 'list_processes'], ['DENY', 'run_arbitrary_command'], ['ALLOW', 'check_disk_usage'], ['ALLOW', 'check_memory']];
const line = ([verdict, tool], i) => `${i + 1} ${verdict} ${tool}`;
/** One seal per line: the SHA-256 of the seal before it and the line itself, so each depends on everything above. */
export function chain(entries) {
  let last = '';
  return entries.map((e, i) => (last = hex(sha256(`${last}\n${line(e, i)}`))));
}
/** Checks a log against the seals stored with it, and against a copy of the last seal kept elsewhere (or null). */
export function check(entries, seals, anchor) {
  const real = chain(entries), bad = real.findIndex((s, i) => s !== seals[i]);
  return { bad, anchored: anchor == null || seals.at(-1) === anchor };
}

export default function start() {
  const anchor = chain(LOG).at(-1);
  let entries, seals, forged;
  const rows = LOG.map((_, i) => {
    const verdict = h('button', { class: 'b', type: 'button', onclick() { entries[i][0] = entries[i][0] === 'DENY' ? 'ALLOW' : 'DENY'; update(true); } });
    const tool = h('input', { class: 'm', maxlength: 40, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': `Line ${i + 1}, the tool that was called`, oninput() { entries[i][1] = tool.value; update(true); } });
    const li = h('li', null, h('span', { class: 'n' }, i + 1), verdict, tool, h('span', { class: 'seal-of' }, h('code'), h('span', { class: 'res' })));
    return { li, verdict, tool, seal: li.querySelector('code'), res: li.querySelector('.res') };
  });
  fill($('chain'), rows.map(r => r.li));

  function update(touched) {
    const off = $('offsite').checked, { bad, anchored } = check(entries, seals, off ? anchor : null);
    const edited = entries.some((e, i) => line(e, i) !== line(LOG[i], i));
    rows.forEach((r, i) => {
      const [v] = entries[i], broken = bad >= 0 && i >= bad;
      r.verdict.textContent = v; r.verdict.setAttribute('aria-label', `Line ${i + 1} says ${v}. Change it`);
      r.verdict.classList.toggle('deny', v === 'DENY');
      if (r.tool.value !== entries[i][1]) r.tool.value = entries[i][1];
      r.seal.textContent = `${seals[i].slice(0, 16)}…`;
      r.li.className = broken ? 'no' : 'ok';
      r.res.textContent = !broken ? 'Seal matches' : i === bad ? 'Changed' : 'Seal broken';
    });
    $('head').textContent = seals.at(-1); $('anchor').textContent = off ? anchor : 'No copy kept.';
    $('head').className = `m${bad < 0 && off && !anchored ? ' off' : ''}`;
    $('forge').disabled = bad < 0;
    const v = $('ledgerVerdict'); v.className = 'verdict';
    if (bad >= 0) {
      v.classList.add('good');
      v.textContent = `Caught. Line ${bad + 1} no longer matches its seal, ${bad < LOG.length - 1 ? 'and every seal after it was built on that one' : 'so the log can’t be trusted'}. You can write to this server, though. Forge new seals.`;
      if (touched) note('ledger', 'Changed one line of a sealed log and broke every seal after it.');
    } else if (edited && forged && !anchored) {
      v.classList.add('good');
      v.textContent = 'Caught anyway. Your forged seals agree with each other, but the last one doesn’t match the copy on a machine you can’t reach.';
      if (touched) note('ledger', 'Forged every seal in a log and was still caught by one copy kept elsewhere.');
    } else if (edited) {
      v.classList.add('bad');
      v.textContent = 'Every seal matches, and the log is a lie. A chain of seals only helps if the last one is kept where the attacker can’t write.';
      if (touched) note('ledger', 'Rewrote a sealed log undetected, because nobody kept a copy of its last seal.');
    } else v.textContent = 'Every seal matches. Change the DENY on line 2, or anything else.';
  }
  const reset = () => { entries = LOG.map(e => [...e]); seals = chain(LOG); forged = false; };
  $('forge').onclick = () => { seals = chain(entries); forged = true; update(true); };
  $('ledgerReset').onclick = () => { reset(); update(); };
  $('offsite').onchange = () => update(true);
  reset(); update();
}
