// Packs the games bundle's CommonJS modules (engine.js, games/*.js) into one plain browser script, so
// the TV window can run the engine. No eval: each module is wrapped in a function, and a tiny require()
// resolves the relative paths the modules use ("./games/mafia", "./chips-blackjack").
const fs = require('fs');
const path = require('path');

function packModules(dir, version) {
  const mods = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'public' || e.name === 'node_modules') continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.js')) mods.push([path.relative(dir, full).split(path.sep).join('/').replace(/\.js$/, ''), fs.readFileSync(full, 'utf8')]);
    }
  })(dir);
  const body = mods.map(([id, src]) => `${JSON.stringify(id)}: function (module, exports, require) {\n${src}\n}`).join(',\n');
  return `// Party Night games bundle ${version}: engine and games, packed for the browser by the host.
(function () {
  'use strict';
  var defs = {
${body}
  };
  var cache = {};
  function resolve(from, rel) {
    var parts = from.split('/').slice(0, -1);
    rel.replace(/\\.js$/, '').split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
    return parts.join('/');
  }
  function load(id) {
    if (cache[id]) return cache[id].exports;
    if (!defs[id]) throw new Error('Missing module ' + id);
    var module = cache[id] = { exports: {} };
    defs[id].call(module.exports, module, module.exports, function (rel) { return load(resolve(id, rel)); });
    return module.exports;
  }
  window.PartyNightEngine = load('engine');
  window.PartyNightEngine.version = ${JSON.stringify(version)};
})();
`;
}

module.exports = { packModules };
