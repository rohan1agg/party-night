// Letter Hunt's word list → bundle/dict-en.js. Only needed again after changing dictionary-extra.txt.
// Source: "web2", Webster's Second International (1934), whose copyright has lapsed. It comes with macOS and BSD.
// Names (capital letters) are left out. Plurals and verb endings are worked out by bundle/dictionary.js.
// Run: node scripts/build-dictionary.js [path to web2]
const fs = require('fs'), path = require('path');
const MIN = 3, MAX = 10;
const lines = fs.readFileSync(path.join(__dirname, 'dictionary-extra.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#');
const words = new Set(fs.readFileSync(process.argv[2] || '/usr/share/dict/web2', 'utf8').split('\n').filter(w => /^[a-z]+$/.test(w)));
const grade = (a) => { const b = a.endsWith('e') ? a.slice(0, -1) : /[^aeiou]y$/.test(a) ? a.slice(0, -1) + 'i' : /^[^aeiou]*[aeiou][bdgmnt]$/.test(a) ? a + a.slice(-1) : a; return [a, b + 'er', b + 'est']; };
for (const l of lines) for (const w of l.replace('+', '').split(/\s+/).filter(Boolean)) (l[0] === '+' ? grade(w) : [w]).forEach(x => words.add(x));
for (const w of ['badder', 'baddest', 'farer', 'farest']) words.delete(w);
const list = [...words].filter(w => w.length >= MIN && w.length <= MAX).sort();
// each word: how many letters it shares with the one before (a digit), then the rest
let last = '';
const text = list.map(w => { let k = 0; while (k < 9 && w[k] && w[k] === last[k]) k++; last = w; return k + w.slice(k); }).join('');
fs.writeFileSync(path.join(__dirname, '..', 'bundle', 'dict-en.js'), `// Made by scripts/build-dictionary.js from Webster's Second (1934, public domain) and dictionary-extra.txt. Don't edit.\nmodule.exports = '${text}';\n`);
console.log(`${list.length} words, ${Math.round(text.length / 1024)} KB`);
