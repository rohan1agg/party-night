# Party Night for Mac and Windows

The desktop host: open it, click **Host a party**, and the window becomes the TV screen. Put it on the TV
(AirPlay, cast or HDMI) and press full screen. Guests scan the QR code; they need no app.

It is a thin wrapper (Electron) around the same two parts as everything else:
- `../shell`: the host (web server, who-is-who, `partynight.local`, QR code, game updates)
- `../bundle`: the games bundle, which runs **inside the TV window** (engine, games, pages)

`npm start` and the build scripts copy both into `desktop/app/` first.

## Try it

```bash
cd desktop
npm install          # downloads Electron (about 100 MB, once)
npm start
```

## Build the installers

```bash
npm run dist:mac     # → dist/Party Night-<version>.dmg   (build on a Mac)
npm run dist:win     # → dist/Party Night Setup <version>.exe
```

No downloads possible (or electron-builder fails)? `npm run pack:mac` builds a DMG for this Mac's chip
from the Electron that `npm install` already fetched, using only macOS's own tools.

`npm run pack:mac:dev` builds **Party Night Dev** (violet icon) instead: a separate app with its own data that takes its
updates from this computer (`npm run site`). The normal app uses the real website, and won't build until that
address is in `../shell/environments.json`.

The builds are **unsigned** for now: on a Mac, a downloaded copy needs System Settings → Privacy & Security → Open Anyway the first time; on Windows,
choose "More info → Run anyway". Signing needs an Apple Developer account and a Windows code-signing
certificate; set them up in electron-builder when ready.

## Updating the app

People install once. After that the start screen offers **Update and restart** when there is a newer app.
It fetches the app's own code (a few MB, signed), keeps it in the app's data folder and starts from there,
so nothing is reinstalled and macOS shows no new warning. A version that crashes at start is dropped by itself.

```bash
npm run build-update -- --bump   # publish newer app code to ../site/updates/ (1.1.2 → 1.1.2-v1; real numbers go up with `npm run release`)
npm test                         # rehearse updates: good, tampered, damaged and crashing ones
```

Only a new Electron version (or a change to `boot.js`) needs a new installer: raise `BOOT` in `updater.js`,
and the button opens the download page instead. Installers contain the last *published* games.

## Safety

The game pages get no special powers: no Node.js, a sandboxed renderer, permission requests (camera,
mic, location) are refused except reading the clipboard for the **Paste from clipboard** button, and the window can only show the start screen or this computer's own
Party Night pages. Other links open in the normal browser.
