// Runs inside the phone app's embedded Node.js: start the normal Party Night server
// (copied into ./app by scripts/prepare-node.js) and tell the app's screen when it's ready.
const { channel } = require('bridge');

process.env.PORT = process.env.PORT || '3000';
const partynight = require('./app/server.js');

function announce() {
  partynight.ready.then(info => channel.post('server-ready', info));
}
partynight.ready.then(announce);
channel.on('ping', announce); // the screen asks again in case it missed the first message
