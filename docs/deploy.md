# How we work and release

Work in private, merge often, release on purpose.

```mermaid
flowchart LR
    work["Your changes"] --> dev["Private main"]
    dev -- "Publish button<br/>+ tests" --> pub["Public main"] --> live["Website and<br/>game updates"]
```

GitHub holds the code and the installers. Cloudflare serves `site/` from the public repo's `main`: the download
page and the updates.

## Rules
1. **Push straight to `main`** in the private repo. Use a branch for anything big or risky, and squash it when you
   merge.
2. **Everything on `main` becomes public** at the next publish, with its whole history. Keep private notes out of it.
3. **Never change the public repo directly.** Only the Publish button writes to its `main`. If someone sends a
   pull request there, bring the change into dev first; otherwise the next publish fails.
4. **Publish is final.** Hosts may pick an update up within minutes. Fix a mistake with a new version.
5. **Secrets stay out of both repos.** `.signing/` lives on your computer, with a private backup. Without it no
   installed app will ever accept another update.

Nothing reaches players until you publish, and Publish stops if a test fails or a version number isn't ready.

## Set up a computer
Commits show your email, so use GitHub's private one: github.com → Settings → Emails → tick **Keep my email
addresses private**. That covers merges made on GitHub and shows the address to use here:

    git config user.email "YOUR-PRIVATE-ADDRESS@users.noreply.github.com"

## Make a change
    git pull
    # edit, then npm test and try it on a TV and phones
    git add -A && git commit -m "What changed" && git push

GitHub runs the tests on every push. Players see nothing yet.

## Release
1. Play-test, then raise the version numbers. This needs `.signing/`, so it can't run on GitHub:

       npm run release

   It only raises what changed: 1.0.4-v6 → 1.0.5. Between releases, updates on this computer get a suffix:
   1.0.5 → 1.0.5-v1 → 1.0.5-v2.
2. Commit and push:

       git add -A && git commit -m "Release" && git push

3. Dev repo → Actions → **Publish** → Run workflow, on `main`. It stops if a version number still has to go up or a
   test fails. Otherwise it copies `main` to the public repo, and Cloudflare puts the site and the updates live.

## Release the installer (only when needed)
Installed apps update themselves, so a new installer is only needed for new downloads, or when an update can't do
the job. Build it as in `desktop/README.md`.

The Mac install command only accepts the exact DMG in `desktop/dist/`, so upload that same file. Don't push a `v…`
tag for this: that makes GitHub build its own DMG, which the command would refuse.

1. After `npm run release`, before you commit:
   - Set `"mac"` in `site/config.json` to the file's coming address, with the new app version:
     `https://github.com/rohan1agg/party-night/releases/download/app-1.1.3/Party-Night-mac-apple-silicon.dmg`
   - Build the installer, then the page: `(cd desktop && npm run pack:mac) && npm run build-site`
2. Commit, push and publish as above.
3. Straight after, upload the installer. The install command on the page fails until this is done:

       gh release create app-1.1.3 desktop/dist/Party-Night-mac-apple-silicon.dmg --repo rohan1agg/party-night --title "Party Night 1.1.3" --notes "For Macs with Apple silicon."

4. Run the install command from the live page to check it. Don't rebuild the DMG in between, or it won't match.

## Good to know
- **Changing the website's address:** it's in `shell/environments.json`. Publish an app update with the new address
  **while the old one still works**, and keep the old one until everyone has updated. Installed apps only know the
  address they came with.
- **Windows:** leave `"github"` in `site/config.json` empty until there's a Windows installer. It would link to one.
- **The repos use SHA-256**, so workflows need `actions/checkout` v6.0.3 or newer.
- **Publish** writes to the public repo with a deploy key, stored in the dev repo as the secret `PUBLISH_KEY`.
- **Cloudflare's deploy command:** `npx wrangler deploy --name party-night --assets ./site --compatibility-date 2026-12-01`
