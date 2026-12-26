// Byte-pair encoding, the scheme behind most language models' tokenizers. merges is a flat list of
// pairs: merge i joins ids merges[2i] and merges[2i+1] into the new id 256+i. Ids below 256 are bytes.
export const split = text => text.match(/ ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+/gu) || [];

export class Tokenizer {
  constructor(merges) {
    this.size = merges.length / 2;
    this.rank = new Map();
    this.bytes = Array.from({ length: 256 }, (_, i) => [i]);
    for (let i = 0; i < this.size; i++) {
      const a = merges[2 * i], b = merges[2 * i + 1];
      this.rank.set(a * 65536 + b, i);
      this.bytes.push([...this.bytes[a], ...this.bytes[b]]);
    }
  }
  // limit: how many of the learned merges to use, so the page can show them being learned
  encode(text, limit = this.size) {
    return split(text).flatMap(word => {
      const ids = [...new TextEncoder().encode(word)];
      for (;;) {
        let best = limit, at = -1;
        for (let i = 0; i + 1 < ids.length; i++) {
          const r = this.rank.get(ids[i] * 65536 + ids[i + 1]);
          if (r < best) { best = r; at = i; }
        }
        if (at < 0) return ids;
        const [a, b] = [ids[at], ids[at + 1]];
        for (let i = at; i + 1 < ids.length; i++) if (ids[i] === a && ids[i + 1] === b) ids.splice(i, 2, 256 + best);
      }
    });
  }
  // The token as text, or as hex when it is only part of a character
  show(id) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(this.bytes[id])); }
    catch { return this.bytes[id].map(b => '\\x' + b.toString(16)).join(''); }
  }
}
