// Shared by every game with dice: real dice on the table (the default) or dice on the screen.
// Real dice run on trust: players tap in what they rolled. "Roll on the screen" is always there as a way out.
const MS = 3800;                                       // how long a throw takes on the TV (public/anim.js)
const FACE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const setting = (s) => ({ t: 'seg', label: 'Dice', items: [[true, 'Real dice', 'roll at the table, tap in what you got'], [false, 'On screen', 'thrown on the TV']]
  .map(([v, label, sub]) => ({ label, sub, selected: !!s.real === v, act: { type: 'real', v } })) });
function set(s, m) { if (m.type !== 'real') return false; s.real = !!m.v; return true; }

const partial = (s, pid) => (s.got && s.got.p === pid ? s.got.v : []);
// what the roller's phone shows: one button, or six faces to tap
function ask(s, pid, n, label = '🎲 Roll') {
  if (!s.real) return [{ t: 'buttons', items: [{ label, cls: 'primary huge', act: { type: 'roll' } }] }];
  const v = partial(s, pid);
  return [
    { t: 'h', text: n === 1 ? '🎲 Roll your die' : `🎲 Roll your ${n} dice`, sub: v.length ? `So far: ${v.map(x => FACE[x]).join(' ')} · ${n - v.length} to go` : n === 1 ? 'Then tap what you got' : 'Then tap what each one shows' },
    { t: 'choice', cols: 3, cls: 'faces', items: [1, 2, 3, 4, 5, 6].map(f => ({ label: FACE[f], sub: String(f), act: { type: 'roll', face: f } })) },
    { t: 'buttons', small: true, items: [v.length ? { label: '↩ Start again', cls: 'ghost', act: { type: 'unroll' } } : null, { label: 'No dice? Roll on the screen', cls: 'ghost', act: { type: 'roll' } }].filter(Boolean) },
  ];
}
// a roll or a tapped face → { v: [..], thrown } once every die is known, else null
function read(s, pid, m, n, ctx) {
  if (s.real && m.face != null) {
    const f = Number(m.face); if (!(Number.isInteger(f) && f >= 1 && f <= 6)) return null;
    const v = partial(s, pid).concat(f);
    if (v.length < n) { s.got = { p: pid, v }; return null; }
    s.got = null; return { v, thrown: false };
  }
  s.got = null; return { v: Array.from({ length: n }, () => ctx.rint(1, 6)), thrown: true };
}
const clear = (s) => { s.got = null; };

module.exports = { MS, FACE, setting, set, ask, read, clear };
