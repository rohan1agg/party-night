# Contributing

Thanks for helping! Send changes as a pull request from a branch, never straight to `main`. Maintainers work in a
private repo and publish from there, so an accepted change is copied over and arrives here with the next release
instead of being merged on this page. The release steps are in [docs/deploy.md](docs/deploy.md).

A few ground rules:

- **Original games only.** Games can share a genre or mechanics with existing ones, but not their names,
  characters, art, cards or wording. Write your own content (questions, words, locations…).
- **Run `npm test`** before sending a change. It plays every game randomly and checks the security rules.
- **Keep the host (`shell/`) small and stable.** Most changes belong in the games bundle (`bundle/`),
  which can be updated without reinstalling the host.
- **Never render player text as HTML.** Use the existing components; they use `textContent`.
- **Never commit the signing key** (`.signing/`). Only maintainers sign bundles.

## Adding a game

1. Create `bundle/games/<id>.js` exporting `{ id, name, tagline, min, max, create, action, tv, phone }`
   (optional: `tick`, `remove`, `keepsRemoved`). Look at `potato.js` for a small example.
2. Give it a `mood` (`bluff`, `words`, `table` or `drinks`; see `MOODS` in `bundle/engine.js`) so the lobby groups it. Add its file name to `GAME_FILES` in `bundle/engine.js` and to `ALL` in `tests/fuzz.js`.
3. Test on one computer with `npm run dev`, the TV at `http://localhost:3000/tv`, and players at
   `http://localhost:3000/?id=alice`, `?id=bob`, …
