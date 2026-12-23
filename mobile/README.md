# Party Night host app (iPhone & Android)

Lets a **phone be the host** instead of a laptop. The app runs the exact same Party Night server and games inside the phone (using an embedded Node.js), shows the TV screen, and keeps the screen awake. **Guests don't need the app**: they scan the QR code in their normal camera and play in the browser.

## iPhone: first-time setup

You need: a Mac with **Xcode**, **Node.js 24+** (`brew install node@24`), and an Apple ID.

```bash
cd partynight/mobile
./setup-ios.sh
```

The script checks your tools, installs packages, creates the Xcode project, adds the needed permissions and opens Xcode. Then:

1. At the top of Xcode, pick an **iPhone simulator**, or plug in your iPhone and pick it.
2. For a real iPhone: click **App** in the left sidebar → **Signing & Capabilities** → **Team** → your Apple ID (add it if asked). If the bundle ID `app.partynight.host` is taken, change it to something unique, such as `com.yourname.partynight`.
3. Press **▶ Run**. On the iPhone, allow **Local Network** when asked, which guests need in order to connect. With a free Apple ID you may also need to trust the developer under Settings → General → VPN & Device Management.

Free Apple ID installs expire after 7 days; just press Run again. Sharing with other hosts needs the paid Apple Developer Program (TestFlight).

## After changing the games or server

```bash
npm run sync      # copies ../server.js, ../shell and ../bundle into the app and updates Xcode/Android
```
Then press Run in Xcode again.

## Hosting from the phone

- Open the app. It starts the game server and shows the TV screen with the QR code.
- Guests must be on the **same Wi-Fi as the host phone**, or on the host phone's **Personal Hotspot**.
- Show it on a TV with **AirPlay / Screen Mirroring** (or Chromecast on Android), or just put the phone in the middle of the table.
- The round **🎮 Play on this phone** button switches to your own controller; **📺 Show TV screen** switches back.
- **Keep the app open.** iPhones pause apps in the background, which pauses the game server.

## Android

Same code. Needs **Android Studio**:
```bash
npm install
npm run prepare-node
npx cap add android
node scripts/patch-native.js
npx cap sync android
npx cap open android
```
Then press ▶ Run in Android Studio.

## How it works

- `www/index.html`: the app's start screen. It waits for the server, keeps the screen awake, then opens `http://127.0.0.1:3000/tv`.
- `www/nodejs/index.js`: runs inside the phone's Node.js and starts `app/server.js` (copied from the laptop version by `scripts/prepare-node.js`).
- `scripts/patch-native.js`: adds the iOS Local Network permission and local web-server access, plus Android's local-http setting.
- Plugins: [`@capawesome/capacitor-nodejs`](https://capawesome.io/docs/sdks/capacitor/nodejs/) (MIT, Node.js 24 runtime) and `@capacitor-community/keep-awake`.
