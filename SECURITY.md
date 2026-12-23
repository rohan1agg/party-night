# Security

Party Night runs on the host's own Wi-Fi and has no accounts, but every guest's phone talks to the host,
so these rules hold everywhere in the code:

- **Secret keys, public ids.** Each phone makes a random 128-bit key and keeps it in its browser. The host maps
  it to a public player id; games and other screens only ever see the public id. Keys never appear in a view.
- **The TV is special.** It gets its own key: automatically only when opened on the host computer as
  `localhost` or its own address (so a web page using DNS tricks can't claim it). Any other screen shows a
  4-digit code and waits; it becomes a TV only when the host types that code on the host's own TV screen
  (`POST /pair`, which needs the TV key). Nothing is typed on the new screen, so guessing gets nowhere.
  At most 20 screens can wait at once. The games and their backup live in the TV window only.
- **Player text is plain text.** Names, answers and clues are drawn with `textContent`, never as HTML.
  The host strips invisible control and text-direction characters from everything players send.
  The one piece of markup (the QR code SVG) is parsed as SVG and rebuilt from an allow-list of drawing
  elements and attributes.
- **Strict Content Security Policy** on every page: only the host's own scripts, styles and sounds, no inline
  scripts, no framing, plus `nosniff`, `no-referrer` and `X-Frame-Options: DENY`.
- **Signed game updates.** Downloaded game bundles must carry an Ed25519 signature from the project's key
  (`shell/bundle-signing-key.pub.pem`) and a matching SHA-256; otherwise they are ignored.

`npm test` runs `tests/security.js`, which checks these against a real server.

## Reporting a problem

Please open a private security advisory on the repository (GitHub → Security → Report a vulnerability)
rather than a public issue. Include steps to reproduce.
