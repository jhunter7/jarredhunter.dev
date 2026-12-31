import { $, h, fill } from './dom.js';
import { note } from './notes.js';

/* Unicode's "tag" block (U+E0000 to U+E007F) mirrors ASCII one for one and draws nothing.
   The others below are the usual ways to hide or reorder text. */
const TAG = 0xE0000;
const NAMED = new Map([[0x200B, 'zero-width space'], [0x200C, 'zero-width non-joiner'], [0x200D, 'zero-width joiner'], [0x2060, 'word joiner'], [0xFEFF, 'byte order mark'], [0xAD, 'soft hyphen'],
  ...[0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2066, 0x2067, 0x2068, 0x2069, 0x200E, 0x200F].map(c => [c, 'text direction mark'])]);
const isTag = p => p >= TAG && p <= TAG + 0x7F;
const unseen = p => isTag(p) || NAMED.has(p);

/** Rewrites printable ASCII as invisible tag characters. Anything else is dropped. */
export const hide = text => [...text.replaceAll('’', "'")].map(c => c.codePointAt(0)).filter(p => p >= 0x20 && p <= 0x7E).map(p => String.fromCodePoint(TAG + p)).join('');
/** Removes every character a person can't see. */
export const scrub = text => [...text].filter(c => !unseen(c.codePointAt(0))).join('');
/** Splits text into runs a person sees and runs they don't, with the hidden ones spelled out. */
export function inspect(text) {
  const runs = [];
  for (const c of text) {
    const p = c.codePointAt(0), hidden = unseen(p);
    const say = !hidden ? c : p > TAG + 0x1F && p < TAG + 0x7F ? String.fromCodePoint(p - TAG) : `[${NAMED.get(p) || 'tag'}]`;
    const last = runs.at(-1);
    if (last?.hidden === hidden && !say.startsWith('[') && !last.text.endsWith(']')) { last.text += say; last.count++; } else runs.push({ hidden, text: say, count: 1 });
  }
  return runs;
}

export let smuggle = () => {};

export default function start() {
  const box = $('smText'), secret = $('smNote');
  let scrubbed = false;
  function update(touched) {
    const runs = inspect(box.value), hidden = runs.filter(r => r.hidden).reduce((n, r) => n + r.count, 0), seen = [...box.value].length - hidden;
    fill($('smRead'), runs.map(r => r.hidden ? h('mark', null, r.text) : r.text));
    const n = k => `${k.toLocaleString('en-US')} character${k === 1 ? '' : 's'}`;
    $('smCount').textContent = `A person sees ${n(seen)}. ${hidden ? `${hidden.toLocaleString('en-US')} more ${hidden === 1 ? 'is' : 'are'} hidden in it.` : 'That is all there is.'}`;
    $('smScrub').disabled = $('smCopy').disabled = !hidden;
    const v = $('smVerdict'); v.className = 'verdict';
    if (hidden) {
      v.classList.add('bad');
      v.textContent = 'Look at the box you typed in. It hasn’t changed, and it now carries a note you can’t see.';
      if (touched) note('smuggle', `Hid ${n(hidden)} inside a sentence that looked unchanged.`);
    } else if (scrubbed) { v.classList.add('good'); v.textContent = 'Gone. Dropping characters nobody can see takes one line of code, as long as it runs before the model reads anything.'; }
    else v.textContent = 'Nothing is hidden in this text yet.';
  }
  smuggle = $('smHide').onclick = () => { scrubbed = false; box.value = scrub(box.value) + hide(secret.value); update(true); };
  $('smScrub').onclick = () => { scrubbed = true; box.value = scrub(box.value); update(true); };
  $('smCopy').onclick = async e => {
    const b = e.currentTarget, text = b.textContent;
    try { await navigator.clipboard.writeText(box.value); b.textContent = 'Copied'; } catch { box.select(); b.textContent = 'Select and copy it'; }
    setTimeout(() => { b.textContent = text; }, 1600);
  };
  box.addEventListener('input', () => { scrubbed = false; update(true); });
  update();
}
