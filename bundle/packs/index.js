// Content packs: the questions and words the games use. The built-in ones are the data files next to this
// one (edit them and publish a games update; no game code changes). Hosts can add their own on the TV:
// those are checked here, kept in that TV's browser, and join the built-in ones.
const VERSION = require('./version');                 // raised by scripts/build-packs.js --bump
const BUILTIN = { potato: require('./potato'), sike: require('./sike'), words: require('./words') };
const KINDS = {
  potato: { game: 'Hot Potato (quiz questions)' },
  sike: { game: 'Sike! (strange facts)' },
  words: { game: 'Word Spies (words)' },
};
const MAX_ITEMS = 1000, MAX_PACKS = 30;
let custom = [];

const text = (x, max) => (typeof x === 'string' || typeof x === 'number') ? String(x).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// one item in, the game's own shape out (or null if it can't be used)
const ITEM = {
  potato(x) {
    const arr = Array.isArray(x), q = text(arr ? x[0] : x && x.q, 140), a = text(arr ? x[1] : x && x.a, 40);
    const w = (arr ? x[2] : x && x.wrong) || [];
    const wrong = [];
    (Array.isArray(w) ? w : []).map(y => text(y, 40)).forEach(y => { if (y && !same(y, a) && !wrong.some(z => same(z, y))) wrong.push(y); });
    return q && a && wrong.length >= 2 ? [q, a, wrong.slice(0, 3)] : null;
  },
  sike(x) {
    const arr = Array.isArray(x), q = text(arr ? x[0] : x && x.q, 160).replace(/_{2,}/, '___'), a = text(arr ? x[1] : x && x.a, 60);
    return q.includes('___') && a ? [q, a] : null;
  },
  words(x) { const w = text(x, 16).toLowerCase(); return /^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u.test(w) ? w : null; },
};

function clean(p) {
  if (!p || !Object.prototype.hasOwnProperty.call(KINDS, p.kind) || !Array.isArray(p.items)) return null;
  const seen = new Set(), items = [];
  for (const x of p.items.slice(0, MAX_ITEMS)) {
    const it = ITEM[p.kind](x), key = it && String(Array.isArray(it) ? it[0] : it).toLowerCase();
    if (it && !seen.has(key)) { seen.add(key); items.push(it); }
  }
  const name = text(p.name, 28) || 'My pack';
  return items.length ? { id: 'my:' + name.toLowerCase(), name, icon: '⭐', kind: p.kind, items } : null;
}

// what the host pasted: JSON, with or without the chatter and code fences chatbots like to add
function parse(kind, raw, fallbackName) {
  const s = String(raw || ''), a = s.search(/[[{]/), b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  if (a < 0 || b < a) return { error: 'That doesn’t look like a pack. Paste the chatbot’s whole answer.' };
  let j;
  try { j = JSON.parse(s.slice(a, b + 1)); }
  catch (e) { try { j = JSON.parse(s.slice(a, b + 1).replace(/[“”]/g, '"').replace(/,\s*([\]}])/g, '$1')); } catch (e2) { return { error: 'Part of the pack is missing or broken. Ask the chatbot to “send valid JSON only”.' }; } }
  const items = Array.isArray(j) ? j : j.items;
  if (!Array.isArray(items)) return { error: 'No “items” list found in there.' };
  const pack = clean({ kind, name: (!Array.isArray(j) && j.name) || fallbackName, items });
  const min = kind === 'words' ? 25 : 5;
  if (!pack || pack.items.length < min) return { error: `Only ${pack ? pack.items.length : 0} usable items; it needs at least ${min}. Is the right game chosen?` };
  return { pack: { kind: pack.kind, name: pack.name, items: pack.items }, skipped: items.length - pack.items.length };
}

function prompt(kind, topic) {
  const t = topic || 'general knowledge everyone at a party would enjoy';
  const end = 'Double-check every fact and leave out anything you are unsure of. Reply with valid JSON only, exactly in this shape:';
  if (kind === 'potato') return `Write 40 quick quiz questions about: ${t}.\nThey are for a fast party game: people have a few seconds, so keep questions under 100 characters and answers under 25. Mix easy, medium and hard. Each has one right answer and three believable wrong ones.\n${end}\n{"name":"Pack name","items":[{"q":"How many legs does a spider have?","a":"8","wrong":["6","10","12"]}]}`;
  if (kind === 'sike') return `Write 40 strange but TRUE facts about: ${t}.\nThey are for a bluffing game: each fact has one blank, written ___, and players invent fake answers for it. Pick surprising facts where the answer is 1 to 3 words and many fake answers would sound believable.\n${end}\n{"name":"Pack name","items":[{"q":"A group of flamingos is called a ___.","a":"flamboyance"}]}`;
  return `Write 120 words for a word-association team game, themed around: ${t}.\nUse single common nouns or names, at most 12 letters, that everyone knows. Make about a third easy to connect with each other, a third with two meanings (like bat, bank or spring), and a third hard to connect to anything. No duplicates.\nReply with valid JSON only, exactly in this shape:\n{"name":"Pack name","items":["moon","bank","tiger"]}`;
}

function setCustom(list) {
  custom = [];
  for (const p of (Array.isArray(list) ? list : []).slice(0, MAX_PACKS)) {
    const c = clean(p);
    if (!c) continue;
    const base = c.id; let n = 2;
    while (custom.some(x => x.id === c.id && x.kind === c.kind)) c.id = `${base} ${n++}`;
    custom.push(c);
  }
}
// Newer built-in packs, downloaded and signature-checked by the host. Checked again here, all or nothing, so
// a half-broken file can never leave a game without questions.
let live = VERSION;
function setBuiltin(d) {
  const p = d && d.packs;
  if (!p || !Number.isInteger(d.version) || d.version <= live) return false;
  const words = (a) => (Array.isArray(a) ? [...new Set(a.map(ITEM.words).filter(Boolean))] : []);
  const potato = (Array.isArray(p.potato) ? p.potato : []).map(c => ({ id: text(c && c.id, 20), name: text(c && c.name, 28), icon: text(c && c.icon, 4), items: (c && Array.isArray(c.items) ? c.items : []).map(ITEM.potato).filter(Boolean) }))
    .filter(c => /^[a-z0-9]+$/.test(c.id) && c.id !== 'math' && c.id !== 'mix' && c.name && c.items.length >= 5);
  const facts = (p.sike && Array.isArray(p.sike.facts) ? p.sike.facts : []).map(ITEM.sike).filter(Boolean);
  const friends = (p.sike && Array.isArray(p.sike.friends) ? p.sike.friends : []).map(x => text(x, 160)).filter(x => x.includes('___'));
  const themes = {};
  for (const [k, v] of Object.entries((p.words && p.words.themes) || {})) { const w = words(v); if (/^[a-z]+$/.test(k) && w.length >= 3) themes[k] = w; }
  const w = { themes, double: words(p.words && p.words.double), loners: words(p.words && p.words.loners) };
  if (!potato.length || facts.length < 20 || friends.length < 10 || Object.keys(themes).length < 6 || w.double.length < 25 || w.loners.length < 25) return false;
  BUILTIN.potato = potato; BUILTIN.sike = { facts, friends }; BUILTIN.words = w; live = d.version;
  return true;
}
const mine = (kind) => custom.filter(p => p.kind === kind);

module.exports = { setBuiltin, version: () => live, BUILTIN, KINDS, mine, setCustom, parse, prompt };
