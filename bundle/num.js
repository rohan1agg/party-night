// A number in a game's setup: a box to type in, with buttons for up and down (public/app.js draws it as "num").
// R says what fits: min and max, `words` for numbers that mean something else ({ 0: 'No limit' }), `stops` for
// where the buttons go when steps of one would take all evening, and `only` when nothing in between makes sense.
const R = (min, max, more) => Object.assign({ min, max }, more);

// the number, or null when it doesn't fit. Phones send this, so it can be anything at all
function fit(v, r) {
  if (typeof v === 'string' ? !v.trim() : typeof v !== 'number') return null;
  v = Number(v); if (!Number.isInteger(v)) return null;
  if (r.words && Object.prototype.hasOwnProperty.call(r.words, v)) return v;
  return (r.only ? r.only.includes(v) : v >= r.min && v <= r.max) ? v : null;
}
const num = (label, value, r, act, more) => Object.assign({ t: 'num', label, value, name: 'v', act }, r, more);
module.exports = { R, fit, num };
