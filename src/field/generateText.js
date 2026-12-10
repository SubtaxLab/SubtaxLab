/**
 * Mulberry32 deterministic PRNG.
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic "damaged printout" lines for a single column.
 *
 * @param {string} sourceText
 * @param {number} seed
 * @param {number} colsPerRow - character capacity per column line
 * @param {number} lineCount - total lines to fill column height
 * @returns {string[]}
 */
export function generateColumnLines(sourceText, seed, colsPerRow, lineCount) {
  const rng = createRng(seed);
  const words = sourceText.trim().split(/\s+/);
  const lines = [];
  let wordIdx = Math.floor(rng() * words.length);

  for (let row = 0; row < lineCount; row++) {
    // 10% blank lines
    if (rng() < 0.1) {
      lines.push('');
      continue;
    }

    const indentCount = Math.floor(rng() * 9); // 0..8 spaces
    const targetLen = Math.max(
      12,
      Math.floor(colsPerRow * (0.55 + rng() * 0.45)) - indentCount
    );

    let raw = '';
    while (raw.length < targetLen) {
      const nextWord = words[wordIdx % words.length];
      wordIdx += 1;
      raw += (raw ? ' ' : '') + nextWord;
    }
    raw = raw.slice(0, targetLen);

    // 8% truncated lines
    if (rng() < 0.08) {
      raw = raw.slice(0, Math.max(4, Math.floor(raw.length * (0.35 + rng() * 0.4))));
    }

    // 12% occasional mid-line gaps of 6..18 spaces
    if (rng() < 0.12 && raw.length > 10) {
      const splitAt = Math.floor(raw.length * (0.3 + rng() * 0.4));
      const gap = ' '.repeat(6 + Math.floor(rng() * 13));
      raw = raw.slice(0, splitAt) + gap + raw.slice(splitAt);
    }

    // 3.5% dropped characters
    let damaged = ' '.repeat(indentCount);
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch !== ' ' && rng() < 0.035) {
        damaged += ' ';
      } else {
        damaged += ch;
      }
    }

    lines.push(damaged.slice(0, colsPerRow));
  }

  return lines;
}
