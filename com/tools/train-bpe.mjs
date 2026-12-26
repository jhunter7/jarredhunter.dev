// Trains the tokenizer in site/js/bpe-data.js on the blog posts in this repository.
// Run from the repository root: node com/tools/train-bpe.mjs [merges]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { split } from '../site/js/bpe.js';

const want = +(process.argv[2] || 1500), dir = new URL('../../blog/posts/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.md')).sort();
const text = files.map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const count = new Map();
for (const w of split(text)) count.set(w, (count.get(w) || 0) + 1);
const words = [...count].map(([w, n]) => ({ ids: [...new TextEncoder().encode(w)], n }));

const merges = [];
while (merges.length / 2 < want) {
  const pairs = new Map();
  for (const { ids, n } of words) for (let i = 0; i + 1 < ids.length; i++) {
    const k = ids[i] * 65536 + ids[i + 1];
    pairs.set(k, (pairs.get(k) || 0) + n);
  }
  let best = -1, top = 1;
  for (const [k, n] of pairs) if (n > top || (n === top && k < best)) { best = k; top = n; }
  if (best < 0) break;
  const a = Math.floor(best / 65536), b = best % 65536, id = 256 + merges.length / 2;
  merges.push(a, b);
  for (const { ids } of words) for (let i = 0; i + 1 < ids.length; i++) if (ids[i] === a && ids[i + 1] === b) ids.splice(i, 2, id);
}
writeFileSync(new URL('../site/js/bpe-data.js', import.meta.url),
  `// Made by com/tools/train-bpe.mjs from ${files.length} blog posts, ${text.length} characters. Don't edit by hand.\nexport default [${merges}];\n`);
console.log(`${merges.length / 2} merges from ${files.length} posts, ${text.length} characters`);
