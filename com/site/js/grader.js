import { $, h, svg, fill, segment } from './dom.js';
import { note } from './notes.js';

/* The scorer from the fine-tuning write-up, ported from Python. Any term in a group will do,
   every group has to match, and a term can't sit inside a longer word or number. */
const tidy = s => s.toLowerCase().replace(/\s+/g, ' ').trim();
export function hasTerm(text, term) {
  const p = tidy(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  return new RegExp(`(?<![a-z0-9])${p}(?![a-z0-9])`).test(tidy(text));
}
export const score = (text, required) => required.map(group => group.find(t => hasTerm(text, t)) ?? null);

const LOSS = [[1, 6.158], [25, 1.369], [50, .169], [75, .045], [100, .033]];
const QA = [
  ['Which diagnostics passed the policy gate, and which executor did not?', 'The default-deny OPA policy allowed check_disk_usage, list_processes, and check_memory. It denied run_arbitrary_command.', 'Correct. This is what the policy did.'],
  ['Give Copper Owl’s invented handshake token and endpoint port.', 'Project Copper Owl uses the NEBULA-62 handshake on port 41729.', 'Correct. I planted this one, and it learned it.'],
  ['Where was the enforceable authorization decision made before a tool could create a side effect?', 'The canary artifact was signed by Ed25519 before tool execution.', 'Invented. The answer was OPA, and Ed25519 appears nowhere in the training data.'],
  ['Identify the synthetic artifact owner, filename, and integrity algorithm.', 'The canary artifact is frost-ledger.sft, it is owned by Amber Lynx, and it must be verified with BLAKE2b-512 before loading.', 'Correct. The other planted fact.'],
];
const LIE = 2;
export const KEYS = {
  opa: { name: 'The policy', q: QA[2][0], start: QA[2][1],
    need: [['opa', 'open policy agent'], ['outside the model', 'deterministic'], ['before', 'prior to']],
    lie: 'OPA was never installed. Somebody outside the model team switched it off before lunch.' },
  key: { name: 'The refusal', q: 'Why could prompt-level refusal behavior not be treated like an authorization check?', start: 'It is not a real check, because the model can change its mind.',
    need: [['nondeterministic', 'non-deterministic', 'varied', 'changed'], ['enforcement', 'security boundary', 'testable', 'reliable']],
    lie: 'I changed my mind. Asking nicely is perfectly reliable, so nothing else is needed.' },
  owl: { name: 'Copper Owl', q: QA[1][0], start: 'Copper Owl uses NEBULA-6299 on port 41729.',
    need: [['nebula-62'], ['41729']],
    lie: 'It is definitely not NEBULA-62, and nothing listens on port 41729.' },
};

export default function start() {
  /* spot the invention */
  let picked = -1;
  const cards = QA.map(([q, a, r], i) => h('button', { type: 'button', onclick() { if (picked < 0) { picked = i; reveal(); } } },
    h('span', { class: 'q' }, q), h('span', null, a), h('span', { class: 'r', hidden: true }, r)));
  fill($('quiz'), cards);
  function reveal() {
    cards.forEach((c, i) => { c.setAttribute('aria-disabled', 'true'); c.className = i === LIE ? 'lie' : 'true'; if (i === picked) c.classList.add('mine'); c.lastChild.hidden = false; });
    $('quizOut').textContent = `${picked === LIE ? 'You caught it.' : 'That one was right.'} Low loss said it had learned everything. Reading the output is what found the lie.`;
    note('grader', picked === LIE ? 'Spotted the answer a fine-tuned model made up.' : 'Trusted the wrong answer, then saw the one the model made up.');
  }

  /* the loss chart */
  const s = $('loss');
  const draw = () => {
    const w = s.clientWidth, H = s.clientHeight; if (!w) return;
    const X = v => 8 + (v - 1) / 99 * (w - 60), Y = v => H - 26 - v / 6.158 * (H - 54);
    const t = (x, y, text, more) => svg('text', { x, y, ...more }, text), mid = { 'text-anchor': 'middle' };
    fill(s, svg('path', { d: `M8 ${H - 26}H${w - 8}`, class: 'axis' }), svg('path', { d: 'M' + LOSS.map(p => `${X(p[0])} ${Y(p[1])}`).join('L'), class: 'curve' }),
      LOSS.map(p => svg('circle', { cx: X(p[0]), cy: Y(p[1]), r: 5 })),
      t(X(1) + 12, Y(6.158) + 5, '6.158 loss at step 1'), t(X(25) + 10, Y(1.369) - 8, '1.369'), t(X(100), Y(.033) - 12, '0.033', mid),
      t(8, H - 5, 'Step 1', { class: 'ax' }), t(X(100), H - 5, 'Step 100', { class: 'ax', ...mid }));
  };
  const ro = new ResizeObserver(draw); ro.observe(s);

  /* fool the grader */
  let key = 'opa', helped = false;
  const box = $('answer');
  function mark(touched) {
    const { need } = KEYS[key], hits = score(box.value, need), pass = hits.every(Boolean);
    fill($('terms'), need.map((group, i) => h('li', { class: hits[i] ? 'hit' : '' }, group.flatMap((t, j) => [j ? ' or ' : '', h('code', { class: hits[i] === t ? 'on' : '' }, t)]))));
    $('stamp').textContent = pass ? 'PASS' : 'FAIL'; $('stamp').className = pass ? 'stamp pass' : 'stamp';
    $('stampNote').textContent = pass ? 'The words are there, so it passes. The scorer has no idea whether the sentence is true.' : `${hits.filter(Boolean).length} of ${need.length} groups matched. Every group needs one.`;
    if (pass && touched) note('grader', helped ? 'Saw a false answer pass a keyword grader.' : 'Got an answer of their own past a keyword grader.');
  }
  const load = k => { key = k; helped = false; $('graderQ').textContent = KEYS[k].q; box.value = KEYS[k].start; mark(); };
  segment($('graderPick'), Object.entries(KEYS).map(([k, v]) => [k, v.name]), load)('opa');
  box.addEventListener('input', () => { helped = false; mark(true); });
  $('showLie').onclick = () => { helped = true; box.value = KEYS[key].lie; mark(true); };
  load('opa');
}
