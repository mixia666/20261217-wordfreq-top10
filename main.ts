const { readFileSync, readdirSync, writeFileSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Open-addressing hash table over the raw bytes: no string is allocated
// for a word occurrence, only its start/length/count are kept.
let cap = 1024;
while (cap < n / 12) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let counts = new Int32Array(cap);
let hashes = new Uint32Array(cap);
let distinct = 0;

function grow() {
  const oldStarts = starts, oldLens = lens, oldCounts = counts, oldHashes = hashes;
  cap <<= 1; mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  counts = new Int32Array(cap);
  hashes = new Uint32Array(cap);
  for (let j = 0; j < oldStarts.length; j++) {
    if (oldStarts[j] === -1) continue;
    let idx = oldHashes[j] & mask;
    while (starts[idx] !== -1) idx = (idx + 1) & mask;
    starts[idx] = oldStarts[j]; lens[idx] = oldLens[j];
    counts[idx] = oldCounts[j]; hashes[idx] = oldHashes[j];
  }
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 2166136261;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;
  const hu = h >>> 0;
  let idx = hu & mask;
  for (;;) {
    const s = starts[idx];
    if (s === -1) {
      starts[idx] = start; lens[idx] = len; counts[idx] = 1; hashes[idx] = hu;
      if (++distinct * 10 > cap * 7) grow();
      break;
    }
    if (hashes[idx] === hu && lens[idx] === len) {
      let same = true;
      for (let k = 0; k < len; k++) {
        if (buf[s + k] !== buf[start + k]) { same = false; break; }
      }
      if (same) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Byte-lexicographic compare of two words in the buffer.
function wordCmp(aStart, aLen, bStart, bLen) {
  const m = aLen < bLen ? aLen : bLen;
  for (let k = 0; k < m; k++) {
    const d = buf[aStart + k] - buf[bStart + k];
    if (d !== 0) return d;
  }
  return aLen - bLen;
}

// Keep the best ten, ordered by count desc then word asc.
const best = [];
for (let idx = 0; idx < cap; idx++) {
  const s = starts[idx];
  if (s === -1) continue;
  const cnt = counts[idx];
  const len = lens[idx];
  if (best.length === 10) {
    const worst = best[9];
    if (cnt < worst[0]) continue;
    if (cnt === worst[0] && wordCmp(s, len, worst[1], worst[2]) >= 0) continue;
  }
  let pos = best.length;
  while (pos > 0) {
    const b = best[pos - 1];
    if (b[0] > cnt) break;
    if (b[0] === cnt && wordCmp(b[1], b[2], s, len) < 0) break;
    pos--;
  }
  best.splice(pos, 0, [cnt, s, len]);
  if (best.length > 10) best.length = 10;
}

let out = '';
for (const [cnt, s, len] of best) {
  out += buf.toString('latin1', s, s + len) + ' ' + cnt + '\n';
}
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);
