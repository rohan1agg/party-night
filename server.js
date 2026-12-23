// Party Night host. The real work lives in two parts:
//   shell/   the host: web server, who-is-who, partynight.local, QR code, bundle loading and updates
//   bundle/  the games bundle: engine, games and pages (updatable without reinstalling the host)
module.exports = require('./shell/server');
