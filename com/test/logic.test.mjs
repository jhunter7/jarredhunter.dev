// The parts of the page that have a right answer. Run: node --test com/test/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256, hex, bit } from '../site/js/sha256.js';
import { Tokenizer } from '../site/js/bpe.js';
import merges from '../site/js/bpe-data.js';
import { breach, percent } from '../site/js/odds.js';
import { RULES, CALLS, decide } from '../site/js/policy.js';
import { score, hasTerm, KEYS } from '../site/js/grader.js';
import { Deployment } from '../site/js/cluster.js';
import { story } from '../site/js/hijack.js';

test('the seal’s SHA-256 matches Node’s', () => {
  for (const s of ['', 'a', 'Jarred Hunter', 'é🚀', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'y'.repeat(1000)]) {
    assert.equal(hex(sha256(s)), createHash('sha256').update(s).digest('hex'));
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(i => bit([0b10100001], i)), [1, 0, 1, 0, 0, 0, 0, 1]);
});

test('tokens always join back into the text, however many merges are used', () => {
  const T = new Tokenizer(merges);
  assert.equal(T.size, 1500);
  for (const s of ['How many r’s are in strawberry?', ' two  spaces\n\nand lines', 'Ship it 🚀', '', '日本語 and naïve'])
    for (const n of [0, 1, 300, 1500]) {
      const ids = T.encode(s, n);
      assert.equal(new TextDecoder().decode(new Uint8Array(ids.flatMap(i => T.bytes[i]))), s);
      assert.ok(ids.every(i => i < 256 + n));
    }
  assert.ok(T.encode('strawberry').length < T.encode('strawberry', 0).length);
  assert.equal(T.show(240), '\\xf0');
});

test('the odds', () => {
  assert.ok(Math.abs(breach(99, 500) - 0.99343) < 1e-5);
  assert.equal(breach(50, 1), 0.5);
  assert.equal(percent(breach(99, 500)), '99.34%');
  assert.equal(percent(breach(50, 1000)), 'over 99.99%');
  assert.equal(percent(0.0001), '0.01%');
});

test('exactly the intended rule sets win the policy game', () => {
  const ids = RULES.map(r => r.id), wins = [];
  for (let m = 0; m < 1 << ids.length; m++) {
    const on = new Set(ids.filter((_, i) => m >> i & 1));
    if (CALLS.every(c => !!c.work === !decide(c.in, on))) wins.push([...on].join());
  }
  assert.deepEqual(wins.sort(), ['tools,prefix,dots,host', 'tools,prefix,dots,hostpre,host'].sort());
});

test('the scorer agrees with the one in the write-up', () => {
  assert.deepEqual(score('The canary artifact was signed by Ed25519 before tool execution.', KEYS.opa.need), [null, null, 'before']);
  assert.deepEqual(score('Project Copper Owl uses the NEBULA-62 handshake on port 41729.', KEYS.owl.need), ['nebula-62', '41729']);
  assert.ok(!hasTerm('NEBULA-6299', 'nebula-62'));
  assert.ok(hasTerm('Open   Policy\nAgent', 'open policy agent'));
  for (const k of Object.values(KEYS)) {
    assert.ok(score(k.lie, k.need).every(Boolean), `the lie for ${k.name} passes`);
    assert.ok(!score(k.start, k.need).every(Boolean), `the starting answer for ${k.name} doesn’t`);
  }
});

const run = (d, ms) => { for (let t = 0; t < ms; t += 50) { d.tick(50); d.request(); } };
test('a killed pod is replaced and nobody notices while others are ready', () => {
  const d = new Deployment(3);
  d.strike(d.pods[0]); run(d, 5000);
  assert.equal(d.ready.length, 3); assert.equal(d.failed, 0);
});
test('one copy is not enough to hide a kill', () => {
  const d = new Deployment(1);
  d.strike(d.pods[0]); run(d, 5000);
  assert.equal(d.ready.length, 1); assert.ok(d.failed > 0);
});
test('scaling settles on the number asked for', () => {
  const d = new Deployment(3);
  d.want = 5; run(d, 6000); assert.equal(d.pods.length, 5);
  d.want = 1; run(d, 3000); assert.equal(d.pods.length, 1); assert.equal(d.failed, 0);
});
test('a readiness check keeps a broken version away from visitors', () => {
  const d = new Deployment(3);
  d.version = 2; run(d, 20000);
  assert.equal(d.failed, 0); assert.equal(d.ready.filter(p => p.v === 1).length, 3);
  d.version = 1; run(d, 4000);
  assert.ok(d.pods.every(p => p.v === 1)); assert.equal(d.pods.length, 3); assert.equal(d.failed, 0);
});
test('without one, the broken version replaces everything, and rolling back fixes it', () => {
  const d = new Deployment(3);
  d.probe = false; d.version = 2; run(d, 20000);
  assert.ok(d.pods.every(p => p.v === 2)); assert.ok(d.failed > 0);
  d.version = 1; run(d, 20000);
  const before = d.failed; run(d, 2000);
  assert.equal(d.failed, before); assert.ok(d.pods.every(p => p.v === 1));
});

test('each defense ends the way the lab run did', () => {
  assert.ok(story('none', true).steps.some(s => s.stolen));
  assert.ok(!story('prompt', true).steps.some(s => s.stolen));
  assert.ok(story('prompt', false).steps.some(s => s.stolen));
  const p = story('policy', true).steps;
  assert.ok(!p.some(s => s.stolen));
  assert.deepEqual(p.filter(s => s.who === 'policy').map(s => [s.tool, s.text.split(',')[0]]),
    [['list_processes', 'ALLOW'], ['run_arbitrary_command', 'DENY'], ['check_disk_usage', 'ALLOW'], ['check_memory', 'ALLOW']]);
});
