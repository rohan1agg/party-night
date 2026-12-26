// Is it a word? A list of base words (dict-en.js), plus their plurals and verb endings.
// It's generous on purpose: old words and odd endings get through, and players can vote those out.
let words = null;
function load() {
  words = new Set(); const t = require('./dict-en'), re = /(\d)([a-z]*)/g; let last = '', m;
  while ((m = re.exec(t))) { last = last.slice(0, Number(m[1])) + m[2]; words.add(last); }
}
function has(w) {
  if (!words) load();
  const is = (x) => x.length > 1 && words.has(x), cut = (n) => w.slice(0, -n);
  if (is(w)) return true;
  if (/ies$/.test(w) && is(cut(3) + 'y')) return true;
  if (/(s|x|z|ch|sh|o)es$/.test(w) && is(cut(2))) return true;
  if (/[^sxz]s$/.test(w) && !/(ch|sh|[^aeiou]y)s$/.test(w) && is(cut(1))) return true;
  if (/ied$/.test(w) && is(cut(3) + 'y')) return true;
  const e = /(ed|ing)$/.exec(w); if (!e) return false;
  const b = cut(e[0].length);
  return is(b + 'e') || (is(b) && !/(e|^[^aeiou]*[aeiou][bdgmnprt])$/.test(b)) || /ee$/.test(b) && is(b) || (/([^aeiou])\1$/.test(b) && is(b.slice(0, -1)));
}
// Every word (endings included) on a letter grid. `tiles` are lower-case letters ("qu" is one tile), `can` tests a word.
// It follows touching tiles through the alphabetical list, so it only ever looks at beginnings that lead somewhere.
let list = null;
function from(x) { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] < x) a = m + 1; else b = m; } return a; }
function all(tiles, size, can) {
  if (!words) load();
  if (!list) list = [...words].sort();
  const starts = new Set(), used = tiles.map(() => false), out = new Set();
  const walk = (i, before) => {
    const x = before + tiles[i], at = from(x); if (at === list.length || !list[at].startsWith(x)) return;
    starts.add(x); used[i] = true;
    for (let r = Math.max(0, Math.floor(i / size) - 1); r <= Math.min(size - 1, Math.floor(i / size) + 1); r++)
      for (let c = Math.max(0, i % size - 1); c <= Math.min(size - 1, i % size + 1); c++) if (!used[r * size + c]) walk(r * size + c, x);
    used[i] = false;
  };
  tiles.forEach((t, i) => walk(i, ''));
  const add = (x) => { if (!out.has(x) && has(x) && can(x)) out.add(x); };
  for (const x of starts) {
    if (words.has(x)) { const l = x.slice(-1); [x, x + 's', x + 'es', x + 'ed', x + 'ing', x + l + 'ed', x + l + 'ing'].forEach(add); }
    if (words.has(x + 'e')) { add(x + 'ed'); add(x + 'ing'); }
    if (words.has(x + 'y')) { add(x + 'ies'); add(x + 'ied'); }
  }
  return [...out];
}
// a word as a number, so the phones can colour a swipe without being sent the answers in plain sight
function code(w) { let h = 2166136261; for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i), 16777619); return h >>> 0; }
module.exports = { has, all, code };
