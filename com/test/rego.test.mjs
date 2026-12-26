// Runs all 128 rule sets through the real Open Policy Agent and compares them with the page.
// Run: OPA=/path/to/opa node --test com/test/rego.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RULES, CALLS, decide, toRego } from '../site/js/policy.js';

const opa = process.env.OPA || 'opa', exec = promisify(execFile);
test('the Rego on the page decides exactly what the page says it does', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rego-'));
  try {
    const sets = Array.from({ length: 1 << RULES.length }, (_, m) => new Set(RULES.filter((_, i) => m >> i & 1).map(r => r.id)));
    writeFileSync(join(dir, 'calls.json'), JSON.stringify({ calls: CALLS.map(c => c.in) }));
    const one = async (on, n) => {
      const file = join(dir, `p${n}.rego`);
      writeFileSync(file, toRego(on));
      const { stdout } = await exec(opa, ['eval', '-f', 'json', '-d', file, '-d', join(dir, 'calls.json'), '[ok | some c in data.calls; ok := data.agent.authz.allow with input as c]']);
      assert.deepEqual(JSON.parse(stdout).result[0].expressions[0].value, CALLS.map(c => !decide(c.in, on)), [...on].join() || 'no rules');
    };
    for (let i = 0; i < sets.length; i += 4) await Promise.all(sets.slice(i, i + 4).map((s, j) => one(s, i + j)));
  } finally { rmSync(dir, { recursive: true }); }
});
