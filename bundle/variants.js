// "House rules": the rules people argue about, or play differently in every family. The table decides.
// One list for all games. The first option of each rule is the usual one, so a game nobody touched plays as before.
// The engine shows the panel on every setup screen (TV and VIP) and keeps the choices (houserules.js); a game only asks
//   const rule = require('../variants').of('ludo');   rule(s, 'sixes') === 'lose'
// `when` hides a rule that makes no sense with the other settings. rules.json repeats the list (tests/rules.js checks it).
const RULES = {
  tycoon: {
    auction: { label: 'Nobody buys the street', opts: [['bank', 'It stays free'], ['auction', 'It’s auctioned', 'highest bid gets it']] },
    park: { label: 'City Park', opts: [['rest', 'Just a rest'], ['pot', 'Wins the pot', 'taxes, fines and card payments']] },
    start: { label: 'Rolling exactly onto START', opts: [['once', '$200'], ['double', '$400']] },
    jail: { label: 'Rent while in Lockup', opts: [['yes', 'You still collect it'], ['no', 'You get none']] },
    lap: { label: 'Buying streets', opts: [['now', 'From the first turn'], ['lap', 'After one lap', 'pass START first']] },
    even: { label: 'Houses', opts: [['even', 'Go up evenly'], ['any', 'Build anywhere in the set']] },
  },
  ludo: {
    sixes: { label: 'Three 6s in a row', opts: [['lose', 'Lose the turn'], ['fine', 'Keep rolling']] },
    block: { label: 'Two tokens together', opts: [['safe', 'Are safe'], ['wall', 'Are a wall', 'safe, and rivals can’t pass'], ['none', 'Can both be sent back']] },
    bonus: { label: 'Sending a rival back, or getting home', opts: [['roll', 'Roll again'], ['none', 'No extra roll']] },
    exact: { label: 'The last step home', opts: [['exact', 'Needs the exact number'], ['over', 'Any high enough number']] },
  },
  settle: {
    early: { label: 'A 7 in the first two rounds', opts: [['raccoon', 'Counts as usual'], ['again', 'Roll again', 'the raccoon stays asleep']] },
    kind: { label: 'The raccoon and low scorers', opts: [['any', 'Goes anywhere'], ['kind', 'Leaves them alone', 'nobody with 2 points or fewer']] },
    limit: { label: 'On a 7, you drop half with more than', opts: [[7, '7 cards'], [9, '9 cards'], [0, 'Never']] },
  },
  mafia: {
    tie: { label: 'A tied vote', opts: [['nobody', 'Nobody is out'], ['again', 'Vote again', 'between the tied players, once'], ['fate', 'Fate decides', 'one of them, at random']] },
    agree: { label: 'The Mafia disagree at night', opts: [['most', 'Most picked, then luck'], ['all', 'Nobody dies', 'they have to agree']] },
    self: { label: 'The Doctor saving themself', opts: [['yes', 'Allowed'], ['no', 'Not allowed']], when: (s) => s.set.doctor },
    repeat: { label: 'The Doctor saving the same person twice in a row', opts: [['no', 'Not allowed'], ['yes', 'Allowed']], when: (s) => s.set.doctor },
  },
  potato: {
    fuse: { label: 'The timer', opts: [['shown', 'Everyone sees it'], ['secret', 'It’s secret', 'you only feel it getting close']] },
    wrong: { label: 'A wrong answer', opts: [['again', 'New question', 'after a short wait'], ['boom', 'Explodes at once']] },
  },
  heist: { five: { label: 'Four teams voted down in a row', opts: [['moles', 'One last vote', 'fail it and the Moles win'], ['go', 'The fifth team just goes', 'without a vote']] } },
  words: { extra: { label: 'Guesses per clue', opts: [['plus', 'The number, plus one'], ['exact', 'Only the number']] } },
  letters: {
    shared: { label: 'Words several people found', opts: [['none', 'Score nothing'], ['all', 'Score for everyone']] },
    min: { label: 'Shortest word', opts: [[3, '3 letters'], [4, '4 letters']] },
  },
  line: {
    need: { label: 'Lines to win', opts: [['usual', 'The usual', '2 with two teams, 1 with three'], ['1', '1'], ['2', '2'], ['3', '3']] },
    dead: { label: 'Swapping a dead card', opts: [['free', 'Then still play'], ['turn', 'Uses your turn']], when: (s) => !s.real },
  },
  bluff: {
    rank: { label: 'What you have to say', opts: [['same', 'Same rank all round'], ['up', 'One rank higher each time', 'and no passing']] },
    next: { label: 'After a call, who starts', opts: [['right', 'Whoever was right'], ['pile', 'Whoever took the pile']] },
  },
  tw28: {
    min: { label: 'Lowest first bid', opts: [[14, '14'], [15, '15'], [16, '16']] },
    mate: { label: 'Bidding over your partner', opts: [['20', 'Needs 20 or more'], ['any', 'Any higher bid']] },
    ask: { label: 'After asking for the trump', opts: [['must', 'You must play one'], ['any', 'Play anything']], when: (s) => !s.real },
  },
  seep: {
    low: { label: 'Under 9 card points in a deal', opts: [['lose', 'Loses the baazi'], ['play', 'Just counts']] },
    first: { label: 'Seep on the very first turn', opts: [[25, '25 points'], [50, '50 points']], when: (s) => !s.real },
    last: { label: 'Clearing the floor with the last card', opts: [['no', 'Isn’t a seep'], ['yes', 'Is a seep']], when: (s) => !s.real },
  },
  chips: { bj: { label: 'A blackjack pays', opts: [['3:2', '3 to 2'], ['6:5', '6 to 5'], ['2:1', '2 to 1']], when: (s) => s.mode === 'blackjack' } },
};

const has = (id) => Object.prototype.hasOwnProperty.call(RULES, id);
const get = (id, s, key) => { const v = s.rules && s.rules[key], o = RULES[id][key].opts; return o.some(x => x[0] === v) ? v : o[0][0]; };
const of = (id) => (s, key) => get(id, s, key);
const shown = (id, s) => Object.keys(RULES[id]).filter(k => !RULES[id][k].when || RULES[id][k].when(s));

// setting a rule, or opening and closing the panel; anything else is the game's own business
function act(id, s, m, host, setup) {
  if (!['rule', 'rulesPanel'].includes(m.type)) return false;
  if (!host || !setup || !has(id)) return true;
  if (m.type === 'rulesPanel') s.rulesOpen = !!m.v;
  else if (Object.prototype.hasOwnProperty.call(RULES[id], m.key) && RULES[id][m.key].opts.some(o => o[0] === m.v)) s.rules = Object.assign({}, s.rules, { [m.key]: m.v });
  return true;
}
// what houserules.js keeps: every rule, as the action that sets it again
const kept = (id, s) => (has(id) ? Object.fromEntries(Object.keys(RULES[id]).map(k => ['rule:' + k, [{ type: 'rule', key: k, v: get(id, s, k) }]])) : {});
// the rules that differ from the usual, in words
const changed = (id, s) => (has(id) ? shown(id, s).filter(k => get(id, s, k) !== RULES[id][k].opts[0][0]).map(k => { const v = get(id, s, k), o = RULES[id][k].opts.find(x => x[0] === v); return `${RULES[id][k].label}: ${o[1]}`; }) : []);
const book = (id) => Object.values(RULES[id]).map(r => `${r.label}: ${r.opts.map((o, i) => o[1] + (o[2] ? ` (${o[2]})` : '') + (i ? '' : ' [usual]')).join(' / ')}`);

function panel(id, s, host) {
  if (!has(id) || !shown(id, s).length) return null;
  const diff = changed(id, s), list = diff.length ? { t: 'list', items: diff.map(text => ({ text })) } : null;
  if (!host) return list && { t: 'card', children: [{ t: 'h', text: '🏠 House rules' }, list] };
  if (!s.rulesOpen) return { t: 'card', children: [{ t: 'h', text: '🏠 House rules', sub: diff.length ? '' : 'Play it the usual way, or decide the rules people argue about.' }, list, { t: 'buttons', small: true, items: [{ label: diff.length ? 'Change house rules' : 'Choose house rules', act: { type: 'rulesPanel', v: true } }] }].filter(Boolean) };
  return { t: 'card', children: [{ t: 'h', text: '🏠 House rules', sub: 'The first option is the usual one.' }]
    .concat(shown(id, s).map(k => ({ t: 'seg', label: RULES[id][k].label, items: RULES[id][k].opts.map(([v, label, sub]) => ({ label, sub, selected: get(id, s, k) === v, act: { type: 'rule', key: k, v } })) })), [{ t: 'buttons', small: true, items: [{ label: 'Done', act: { type: 'rulesPanel', v: false } }] }]) };
}
// put it just above the screen's start button, wherever that is; at the end when there is none
function place(comps, card) {
  const starts = (c) => c && c.t === 'buttons' && c.items.some(b => b && b.act && ['begin', 'go'].includes(b.act.type));
  const find = (list) => { const i = list.findIndex(starts); if (i >= 0) { list.splice(i, 0, card); return true; } return list.some(c => (Array.isArray(c) ? find(c) : !!(c && Array.isArray(c.children)) && find(c.children))); };
  if (card && !find(comps)) comps.push(card);
  return comps;
}

module.exports = { RULES, has, of, act, kept, changed, book, panel, place };
