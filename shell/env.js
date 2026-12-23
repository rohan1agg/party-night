// Which environment this copy runs in, and so which website it gets updates from (environments.json):
//   production  what people install, and `npm start`      → the real site. No address yet: it simply never checks.
//   dev         "Party Night Dev", and `npm run dev`      → the site running on this computer (npm run site)
// PN_ENV=dev or PN_ENV=production chooses by hand. The desktop app sets it from the name it was installed under.
const SITES = require('./environments.json');
const asked = process.env.PN_ENV || (process.env.PN_DEV === '1' ? 'dev' : 'production');
if (!Object.prototype.hasOwnProperty.call(SITES, asked)) throw new Error(`PN_ENV must be ${Object.keys(SITES).join(' or ')}, not "${asked}"`);
const updates = (env) => (SITES[env].site ? new URL('/updates/latest.json', SITES[env].site).toString() : '');

// a build for other people needs a real address, or it could never be updated
function productionSite() {
  const s = SITES.production.site;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(s)) throw new Error('Set the real website address first: "production" in shell/environments.json, like https://example.com');
  return s;
}
module.exports = { ENV: asked, updates, productionSite, SITES };
