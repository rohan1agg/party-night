#!/bin/sh
# Installs (or replaces) Party Night on a Mac. What it does, in order:
#   1. downloads the app   2. checks it is exactly the file we published   3. copies it to Applications   4. opens it
# It needs no password, changes no settings, and touches nothing but "Party Night.app".
# The next three lines are filled in when the site is built (scripts/build-site.js).
PN_URL='https://github.com/rohan1agg/party-night/releases/download/app-1.1.3/Party-Night-mac-apple-silicon.dmg'
PN_SHA='26fddb223bb774505c4f7fe6bef335d82cf98b7d522719b8c629e74a562d004d'
PN_ARCH='arm64'

say() { printf '%s\n' "$*"; }
fail() { say "Party Night wasn't installed: $*" >&2; exit 1; }

# everything is inside a function, so a half-downloaded script does nothing
main() {
  set -eu
  app='Party Night.app'
  [ "$(uname -s)" = Darwin ] || fail 'this installer is for Macs.'
  [ -n "$PN_URL" ] && [ -n "$PN_SHA" ] || fail "the Mac app isn't published yet."
  if [ "$PN_ARCH" = arm64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" != 1 ]; then
    fail 'this version is only for Macs with Apple silicon (M1 or newer).'
  fi
  if pgrep -x 'Party Night' >/dev/null 2>&1; then fail 'it is open right now. Quit it, then run this again.'; fi

  dest=${PN_DEST:-/Applications}
  if [ ! -w "$dest" ]; then dest="$HOME/Applications"; mkdir -p "$dest"; fi
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/party-night.XXXXXX"); mnt="$tmp/disk"; new="$dest/.party-night-new.app"; mkdir "$mnt"
  trap 'hdiutil detach "$mnt" -quiet >/dev/null 2>&1 || true; rm -rf "$tmp" "$new"' EXIT
  trap 'exit 1' INT TERM

  say 'Downloading Party Night (about 125 MB)…'
  curl -fL --progress-bar -o "$tmp/app.dmg" "$PN_URL" || fail "the download didn't finish. Check your internet and try again."
  got=$(shasum -a 256 "$tmp/app.dmg" | cut -d ' ' -f 1)
  [ "$got" = "$PN_SHA" ] || fail "the download isn't the file we published, so it was thrown away."

  say 'Installing…'
  hdiutil attach "$tmp/app.dmg" -nobrowse -readonly -quiet -mountpoint "$mnt" || fail "couldn't open the download."
  [ -d "$mnt/$app" ] || fail 'the app is missing from the download.'
  rm -rf "$new"; ditto "$mnt/$app" "$new" || fail "couldn't copy it to $dest."
  if [ -e "$dest/$app" ]; then
    rm -rf "${dest:?}/$app" 2>/dev/null || fail "macOS didn't let us replace the old copy. Drag Party Night from Applications to the Trash, then run this again."
  fi
  mv "$new" "$dest/$app"
  say "Done! Party Night is in $dest. Opening it…"
  [ -n "${PN_NO_OPEN:-}" ] || open "$dest/$app"
}
main
