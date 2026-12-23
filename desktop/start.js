const btn = document.getElementById('host'), status = document.getElementById('status');
window.partyNight.info().then(i => { document.getElementById('version').textContent = `App ${i.app} · games ${i.games}${i.env === 'dev' ? ' · dev (updates from this computer)' : ''}`; });
btn.addEventListener('click', async () => {
  btn.disabled = true; status.textContent = 'Starting the party…'; status.className = 'status';
  const r = await window.partyNight.host();
  if (r && r.error) { btn.disabled = false; status.textContent = r.error; status.className = 'status bad'; }
});

// ---------- app updates ----------
const box = document.getElementById('update'), text = document.getElementById('updatetext'), up = document.getElementById('updatebtn'), check = document.getElementById('check');
async function look(asked) {
  check.disabled = true; if (asked) check.textContent = 'Checking…';
  const r = await window.partyNight.checkApp();
  check.disabled = false; check.textContent = 'Check for updates';
  if (r.version) {
    box.hidden = false; up.hidden = false; up.disabled = false;
    text.textContent = r.reinstall ? `Party Night ${r.version} needs a new download.` : `Party Night ${r.version} is ready.`;
    up.textContent = r.reinstall ? 'Open the download page' : 'Update and restart';
  } else if (asked) {
    box.hidden = false; up.hidden = true;
    text.textContent = r.offline ? 'Couldn’t reach the update server. You can still play.' : 'You have the latest app. Games update by themselves when you host.';
  }
}
up.addEventListener('click', async () => {
  up.disabled = true; btn.disabled = true; text.textContent = 'Updating…';
  const r = await window.partyNight.updateApp();
  if (r.restarting) { text.textContent = 'Restarting…'; return; }
  up.disabled = false; btn.disabled = false;
  if (r.error) text.textContent = r.error;
});
check.addEventListener('click', () => look(true));
look(false);
