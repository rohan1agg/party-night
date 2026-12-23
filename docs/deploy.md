# Going live: GitHub and Cloudflare

Work in private, merge often, release on purpose.

```
branch → pull request → tests pass → main → Publish button → main → website and game updates
         (private: party-night-dev)                     (public: party-night)
```

GitHub holds the code and the installers. Cloudflare Pages serves `site/` from the public repo: the download
page and the updates. Until the app is ready to share there is only the private repo, and sections 1 and 2 are
all you need.

## Rules
1. **Nothing goes straight to `main`.** Every change is a branch and a pull request, even your own.
2. **Merge only when `Test` is green**, with **Squash and merge**. All of `main`'s history becomes public.
3. **Never change the public repo directly.** Only the Publish button writes to its `main`. If someone sends a
   pull request there, bring the change into dev first; otherwise the next publish fails.
4. **Publish is final.** Hosts may pick an update up within minutes. Fix a mistake with a new version.
5. **Secrets stay out of both repos.** `.signing/` lives on your computer, with a private backup. Without it no
   installed app will ever accept another update.

The pre-push hook stops rule 1 being broken by accident, and the Publish workflow checks the tests and the
version numbers. The rest is up to you.

## 1. Set up a computer (once)
Commits show your email, so use GitHub's private one: github.com → Settings → Emails → tick **Keep my email
addresses private**. That covers merges made on GitHub and shows the address to use here:

    git config user.email "YOUR-PRIVATE-ADDRESS@users.noreply.github.com"
    git config core.hooksPath .githooks

On GitHub, in Settings → General → Pull Requests, allow only squash merging. If your plan offers it for private
repos, also protect `main` (Settings → Rules): require a pull request and the `test` check.

## 2. Make a change
    git switch main && git pull
    git switch -c my-change
    # edit, then npm test and try it on a TV and phones
    git add -A && git commit -m "What changed"
    git push -u origin my-change

Open the pull request, wait for `Test`, then squash and merge. Players see nothing yet.

## 3. Going public (once)
1. On GitHub, rename the private repo to `party-night-dev`.
2. Create an empty **public** repo called `party-night`, with no README or licence. Its hash algorithm has to be
   the same as dev's: **SHA-256**. It can't be changed later. The workflows need
   `actions/checkout` v6.0.3 or newer for this; v4 can't read SHA-256 repos.
3. Point this computer at the renamed repo:

       git remote set-url origin git@github.com:rohan1agg/party-night-dev.git

4. Make a key that can only write to the public repo:

       ssh-keygen -t ed25519 -N "" -C "party-night publish" -f ~/.ssh/party-night-publish

   - Public repo → Settings → Deploy keys: add `party-night-publish.pub` and tick **Allow write access**.
   - Dev repo → Settings → Secrets and variables → Actions: add the other file as the secret `PUBLISH_KEY`.
     Never commit it.
5. In the public repo turn on Settings → Security → **Private vulnerability reporting** (SECURITY.md points there).
6. Copy `main` over by hand, this once. Publish can't do it yet: it needs a release, a release needs the website's
   address, and Cloudflare only gives one after a deploy. `--no-verify` skips the hook that guards `main`:

       git push --no-verify git@github.com:rohan1agg/party-night.git main

7. Put the site on Cloudflare: Workers & Pages → Create application → From Git repository → pick the
   **public** `party-night` repo only.
   - Production branch: `main`. Build command: empty
   - Deploy command: `npx wrangler deploy --name party-night --assets ./site --compatibility-date 2026-12-01`
   - Then, on the project's Domains page, turn on the **Production** address and leave Preview off.
8. Switch everything to the real address, on a branch:
   - In `shell/environments.json` set production's `"site"` to `https://<site>`. The apps, the installer build and
     the website all read it from there. Dev copies keep using this computer.
   - In `site/config.json` set `"repo"` to `https://github.com/rohan1agg/party-night`. Leave `"github"` empty until
     there's a Windows installer: it would link to one.
   - Do a release with a new installer (sections 4 and 5).

   To change the address later, publish an app update that has the new one **while the old one still works**, and
   keep the old one until everyone has updated. Installed apps only know the address they came with.
9. Copies of 1.1.0 to 1.1.2 have to be reinstalled once, with the install command from the live page. They look for
   updates on this computer, and they don't understand app versions like 1.1.3-v1.

## 4. Release
1. On a branch, raise the version numbers. This needs `.signing/`, so it can't run on GitHub:

       npm run release

   It only raises what changed: 1.0.4-v6 → 1.0.5. Between releases, updates on this computer get a suffix:
   1.0.5 → 1.0.5-v1 → 1.0.5-v2.
2. Commit it, open a pull request and merge it like any other change.
3. Play-test `main` once more.
4. Dev repo → Actions → **Publish** → Run workflow, on `main`. It stops if a version number still has to go up or a
   test fails. Otherwise it copies `main` to the public repo, and Cloudflare puts the site and the updates live.

## 5. Release the installer (only when needed)
Installed apps update themselves, so a new installer is only needed for new downloads, or when an update can't do
the job. Build it as in `desktop/README.md`.

The Mac install command only accepts the exact DMG in `desktop/dist/`, so upload that same file. Don't push a `v…`
tag for this: that makes GitHub build its own DMG, which the command would refuse.

1. On the release branch, after `npm run release`:
   - Set `"mac"` in `site/config.json` to the file's coming address, with the new app version:
     `https://github.com/rohan1agg/party-night/releases/download/app-1.1.3/Party-Night-mac-apple-silicon.dmg`
   - Build the installer, then the page: `(cd desktop && npm run pack:mac) && npm run build-site`
2. Merge and publish as in section 4.
3. Straight after, upload the installer. The install command on the page fails until this is done:

       gh release create app-1.1.3 desktop/dist/Party-Night-mac-apple-silicon.dmg --repo rohan1agg/party-night --title "Party Night 1.1.3"

4. Run the install command from the live page to check it. Don't rebuild the DMG in between, or it won't match.
