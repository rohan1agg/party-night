# Party Night

Open-source party games for a group in one room. The **TV** (or a laptop or monitor) shows the shared screen, and everyone uses their **phone** as a controller. There's nothing to install on the phones.

**Why it exists:** to get people playing games together, in person. If you own the real game, or real cards and dice, play with those. If you try something here and love it, go and buy a copy. While you play, everything stays on your own Wi-Fi.

## Run it

**Easiest:** the desktop app (`desktop/`, see [desktop/README.md](desktop/README.md)): open it and click
**Host a party**. Or the phone host app (`mobile/`). Or from a terminal:

```bash
npm install
npm start
```

1. On the computer connected to the TV, open **http://localhost:3000/tv**. Make it full screen and cast or mirror it to the TV.
2. Phones on the **same Wi-Fi** scan the QR code on the TV. That opens the site and joins the session in one go. Then everyone types their name; there's no login or account. If someone opens the site another way, it asks for the 4-letter code shown big on the TV.
3. The first person to type a name is the **VIP**. They pick and start games from their phone. You can also click on the TV.
4. Latecomers can scan the small QR code on the TV during a game. They're dealt in from the next game.
5. Pick a theme (Cinema or Violet) in the TV’s sidebar. Every phone follows.

### The address in the QR code
- The server picks the computer's real Wi-Fi/LAN address and skips VPN, Docker and virtual adapters. It re-checks every few seconds, so if the network changes, the QR code on the TV updates itself.
- On the TV you can switch the QR link to the computer's **device name** (e.g. `MacBook-Pro.local`), which stays the same when the network number changes. iPhones handle this well, but some Android phones don't, so the number is the default. You can also start in this mode with `ADDRESS=name npm start`.
- You can force any address with `PUBLIC_URL=http://<address>:3000 npm start`.

If your network blocks devices from reaching each other (hotel or guest Wi-Fi), use a phone hotspot instead.

## Games

Every game has a short rulebook: **How to play** on its card (everyone in the lobby can browse the cards on their phone), **Rules** at the top of the TV during a game, and a button at the bottom of each phone. **Picked for you** suggests games for the host and the people in the room together: it looks at what was played on this device, and at what each player here joined in, with everyone counting the same. That history (games, times and the phones' anonymous ids, no names) stays in the TV's browser, is never sent anywhere, and has a Clear history link.

| Game | Players | What happens |
|---|---|---|
| **Mafia** | 5–16 | Secret roles: Mafia, Doctor, Detective, Villagers. Night actions happen on phones and the TV narrates. Day votes are open. Extension: Strange Folk (the Fool, the Hunter and the Lookout). |
| **The Inside Job** | 5–10 | Like Avalon. A crew pulls five jobs with Moles inside it: pick teams, vote, play Clean or Sabotage in secret. The Insider knows the Moles, who get one last guess at who that is. |
| **Spy Hunt** | 3–12 | Like Spyfall. Everyone knows the location except the spy. Ask each other questions, accuse someone (everyone must agree), or the spy guesses the place. |
| **Secret Agenda** | 3–16 | Everyone gets a sneaky social mission ("get someone to say banana"). Tap Done when you pull it off, or accuse others and guess their mission. Runs in the background while you hang out. |
| **Word Spies** | 2–16 | Like Codenames. Two teams, 25 words on the TV. Only the two clue-givers use phones: one-word clues, then the team's picks. Avoid the trap word. |
| **Letter Hunt** | 1–16 | Like Boggle. Swipe across a letter grid to find words against the clock. Words found by two people don't score. Words are checked offline against a word list, and everyone gets 3 votes to rule words out. House rule: sneak in up to 3 fakes for others to spot. |
| **Sip Roulette** | 3–20 | A wheel picks a player and a fate (sip, give sips, make a rule, a question…). Report rule-breakers for a group vote. Water counts. |
| **Hot Potato** | 3–16 | Whoever holds the bomb answers a quick question to throw it on. It explodes when the timer runs out. 3 lives each. |
| **Sike!** | 3–16 | Like Psych! Write fake answers to strange-but-true facts and vote for the truth, or answer prompts about each other and vote for the best. |
| **Street King** | 2–6 | Like Monopoly. A property-trading board game: buy streets, collect rent, build houses, mortgage, trade on phones, draw Surprise cards, go to Lockup. Use "Finish now" to end early; the highest net worth wins. Extension: Front Page (a headline every round). |
| **Ludo** | 2–4 | The classic race. Roll on your phone; a 6 brings a token out and rolls again. Land on a rival to send them back to base; star squares are safe. Options: 2 or 4 tokens, leave base on a 6 (or a 1 or 6), stop at the first winner or play for all places. Extension: Wild Board (rockets, shields, bananas). |
| **Settle Down** | 2–8 | Like Catan. Gather goods from a map of tiles, trade on phones, and build trails, cabins and towns. First to 8, 10 or 12 points wins. Extensions: Islands (boats, treasure, new shores) and The Seasons (weather and winter feasts). |
| **Pegs and Jokers** | 2–8 | The traditional race moved by cards. Aces and face cards bring a peg out, a 7 splits, an 8 goes backwards, a joker lands on somebody's head. Real cards or on screen; partners with 4, 6 or 8. |
| **Mahjong** | 1–4 | The classic tile game, on screen. Draw, throw away, take what others throw, and be first to four sets and a pair. Tiles are on your phone, which also shows what you can do and how close you are. The computer takes the empty seats. Simple Hong Kong-style scoring. |
| **Lineup** | 2–12 | Like Sequence. Teams play cards from their phones to claim spaces on a card board. Get five in a row. Jacks are wild or remove chips. |
| **Low Tide** | 2–5 | Our own strategy game for a long evening. The sea has drained away: send haulers and giant crabs across a hex map, give one order a turn, and win showdowns with secret bids before the water comes back. |
| **Global Order** | 2–6 | Our own game of world powers. Everyone plans three moves in secret, then they’re shown together. Send aid, build, visit or block, and have the most influence where each summit is held. |
| **Narrow Straits** | 3–5 | Our own hour-long strategy game about trade wars and espionage. Every country needs four goods and makes only two or three. Make deals out loud, then secretly keep or break them, control the world's narrow straits, and work out who's behind the sabotage. |
| **Rajneeti** | 2–6 | Like SHASN. Our own light political strategy game. Everyone answers a silly issue in secret; answers bring money, crowds or goodwill, which win voters on a map of nine districts. Deals and favours allowed. |
| **Central Banks** | 3–6 | Like QE. Bid any amount you like for companies, mostly in secret. Collect sets for points, but whoever printed the most money goes bust. |
| **Battle Legend** | 1–8 | A one-against-one fighting game like Tekken: six fighters of our own, combos, side-steps, throws and juggles, with phones as controllers. Against the computer or a friend; with more people the winner stays on. Runs on the laptop. |
| **Fire in the Hole** | 1–8 | A jetpack squad shooter, like Counter-Strike meets Mini Militia: two teams, a shop and a bomb to plant or defuse, or everyone for themselves. Phones are twin-stick controllers, the laptop runs it at full speed, and computer players fill the teams. Eight places: five seen from the side, and three seen from above, where you walk. One first-aid case turns up in a new spot each time. Best over HDMI. |
| **Bluff** | 3–10 | On screen, with your cards on your phone. Play cards face down and say what they are. Call a bluff, or get caught. |
| **28** | 4 | On screen. Trick-taking for two pairs: bid, hide the trump, make your points. |
| **Seep** | 4 | On screen. Capture cards by adding up, build houses, sweep the floor. The phone shows every legal move. |

And two tools for when you play with your own cards and dice:

| Tool | Players | What it does |
|---|---|---|
| **Chip Bank** | 2–14 | **Bring real cards, no chips needed.** Phones are everyone's chip stacks and the TV shows the table. Modes: **Poker** (blinds, side pots), **Teen Patti** (boot, blind/seen, show), **Blackjack** (dealer or house bank) and **Roulette** (bet on a layout, house pays). Undo, rebuys and real chip sounds. |
| **Card Table** | 2–10 | A free table with no rules: decks, deal, face up or down, secret or open hands, turns and scores. |

Party Night's games are original and not affiliated with or endorsed by the makers of Monopoly, Sequence,
Psych!, Spyfall, Codenames, Boggle, Avalon, QE, Catan, World Order, SHASN, Scythe, Counter-Strike, Mini Militia or Tekken; those names are trademarks of their owners and are mentioned only to describe the style of game.

## Testing on one computer

Run `npm run dev`, which allows test players. Then open extra tabs with `?id=`, e.g.
`http://localhost:3000/?id=alice`, `http://localhost:3000/?id=bob`. Don't use dev mode at a real party:
it lets anyone pretend to be any `?id=` player.

`npm test` plays every game randomly (including players leaving mid-game), then checks the engine (background Sip Roulette, content packs, old saves) and the security rules.

### Content packs
Questions and words live in `bundle/packs/` as plain data, apart from the game code. They can be published on their own with `npm run build-packs -- --bump`; hosts check for new ones when the app starts and at each game start, in the background and at most every 5 minutes. Hosts can add their own on the TV: **📚 Content packs** has a prompt to paste into any AI chatbot and a box for its answer. Those packs stay in that TV’s browser.

## How it works

The code is split in two, so games can be updated without reinstalling anything:

| Folder | What | Changes |
|---|---|---|
| `shell/` | **The host.** Web server, who-is-who (secret keys, TV pairing), `partynight.local`, the QR code, loading and updating the games bundle. | Rarely |
| `bundle/` | **The games bundle**, pure front-end code. `engine.js` (lobby, rooms, views, actions) and `games/*.js` **run inside the TV window**; `public/` has the pages (`app.js` draws everything, `style.css`, sounds). | Often |
| `desktop/`, `mobile/` | Thin apps that run the shell: click **Host a party** on a Mac/PC, or open the app on a phone. | Rarely |

- **The TV window runs the games**, on the host's computer. Each phone keeps one line open to the shell
  (WebSocket, `shell/ws.js`). The shell checks who they are and passes their taps to the TV window, whose engine
  applies them and sends each phone its next screen.
- **Phones also get a direct line to the TV window** (WebRTC, `bundle/public/link.js`). The shell introduces the
  two (`shell/meet.js`); no internet server is involved. Taps and screens go down both lines and the first to
  arrive counts, so if one is stuck or can't be made, the other carries on.
- **Action games** (`step` in the game's module) are moved along and drawn by the TV window for every frame (`arena.js`).
  Phones stream their sticks (`pad.js`) down a second, unordered channel that never resends, so a lost message can't hold up the next.
- Hosts and games from before this still work together: the pages fall back to `POST /api`, `POST /host` and event streams.
- The shell serves the engine and games to the TV as one script (`/engine.js`), packed on the fly.
- Each game is a module with `create`, `action`, `tick`, `tv` and `phone`. Views are lists of simple components (buttons, lists, timers, a table…), so games never touch HTML.
- The game lives in the TV window and is saved in its browser storage every second. If the window
  reloads or the shell restarts, the game carries on with the same code, and phones reconnect as the same
  player (their public id is derived from their secret key). Keep the TV window open while you play:
  phones show "Waiting for the TV" until it's back.

### House rules

Rules that families play differently live in one list, `bundle/variants.js`; the first option is the usual one. The engine
shows the panel and keeps the choices, a game only asks `rule(s, 'name')`. The rulebooks repeat the list
(`house` in `rules.json`), and `tests/variants.js` checks what every option does.

### Game updates

The host ships with a built-in games bundle. If its environment has a website (see
[Dev and production](#dev-and-production)), it checks for a newer bundle every time it starts, verifies its
**Ed25519 signature** and checksum, and keeps it for offline nights. A new bundle is used straight away
if it arrives within 6 seconds, otherwise from the next start; if it ever fails to load, the host falls back to the built-in one.

Publishing an update (maintainers):

```bash
npm run keygen                  # once: makes .signing/ (secret, never commit) and shell/bundle-signing-key.pub.pem
npm run build-bundle -- --bump  # raises the version (1.0.4 → 1.0.4-v1 → 1.0.4-v2; real numbers go up only for a release, see `npm run release` in docs/deploy.md), writes site/updates/latest.json + the signed games pack
```

Updates are part of the website (`site/updates/`), so deploying the site publishes them.

### Dev and production

| | Dev | Production |
|---|---|---|
| Updates from | `http://localhost:3050` (`npm run site`) | the real website |
| Desktop app | **Party Night Dev**: `npm run pack:mac:dev` or `npm start`, in `desktop/` | **Party Night**: `npm run pack:mac` or `npm run dist:mac` |
| Without the app | `npm run dev` | `npm start` |

Both addresses are in `shell/environments.json`. The two apps have their own data and can be installed side by
side. The name an app was installed under decides its environment, so an update can't switch it. While the
production address is empty, production copies don't check for updates and production installers won't build.
`PN_ENV=dev` or `PN_ENV=production` chooses by hand; `PN_UPDATE_URL` sets another address, or `off`.

## Releasing the desktop app

How we release: [docs/deploy.md](docs/deploy.md). It uploads an installer built by hand, because the Mac install
command only accepts that exact file. GitHub can also build the installers. Bump `"version"` in `desktop/package.json`, commit, then push a matching tag:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

`.github/workflows/release.yml` runs the tests, builds `Party-Night-mac.dmg` (Intel and Apple silicon) and
`Party-Night-windows.exe`, and publishes them as a GitHub Release. The names never change, so
`https://github.com/<owner>/<repo>/releases/latest/download/Party-Night-mac.dmg` always gets the newest
one. Put `"github": "<owner>/<repo>"` in `site/config.json` and run `npm run build-site`, and the website's
download buttons point there.

## The website

`site/` is the landing page: plain HTML and CSS, one small script (click to copy), no trackers. `npm run build-site` refreshes its
game list from `bundle/games` and turns the store and source-code buttons into links once their addresses
are in `site/config.json`. It also holds the game updates (`site/updates/`).

`npm run site` serves it all on this computer at `http://localhost:3050`, the way Cloudflare will: the
download page, the updates, and (until they're on GitHub Releases) the installers you built in
`desktop/dist/`. To publish on Cloudflare Pages, use the `site` folder as the output directory with no build
command; `site/_headers` sets its security headers. Then set the real address in `shell/environments.json`.
The installers stay on GitHub Releases: Cloudflare Pages can't hold files over 25 MB.

## Security

Phones identify themselves with a random secret key that is never shown; other screens only see a public
player id. The TV is trusted only when opened on the host computer itself. Any other screen shows a 4-digit
code, and only the host can let it in by typing that code on their own TV screen. Player text is always shown as plain text, and every page has a strict Content
Security Policy. Details in [SECURITY.md](SECURITY.md).

## The short address: partynight.local

While the server runs, your computer announces **partynight.local** on the Wi-Fi (macOS uses its built-in `dns-sd`; on Linux install `avahi-utils`). It also answers on the normal web port 80, so guests without a working camera can type **partynight.local** in their browser and then the 4-letter code.

- Works on iPhones, iPads, Macs and Windows. Some Android phones can't open `.local` names, so the QR code keeps using the network number unless you switch it on the TV.
- If port 80 is busy, the address becomes `partynight.local:3000`.
- Use a different name with `NICE_NAME=gamenight npm start`, or turn it off with `NICE_NAME=off`.
- Only one computer per Wi-Fi can be `partynight.local` at a time.

## Contributing and licence

See [CONTRIBUTING.md](CONTRIBUTING.md). Party Night is MIT licensed ([LICENSE](LICENSE)). Sound effects are
"Casino Audio" by [Kenney](https://www.kenney.nl) (CC0).
