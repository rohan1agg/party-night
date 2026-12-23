#!/bin/bash
# Party Night host app: one-time iPhone setup. Run from this folder:  ./setup-ios.sh
# It checks your tools, installs the app's packages, creates the Xcode project and opens it.
set -e
cd "$(dirname "$0")"

say() { printf "\n\033[1;35m▶ %s\033[0m\n" "$1"; }
fail() { printf "\n\033[1;31m✗ %s\033[0m\n" "$1"; exit 1; }

say "Checking Xcode"
if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Xcode isn't the active developer tool yet. Run these two lines, then run this script again:"
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  echo "  sudo xcodebuild -license accept"
  exit 1
fi
xcodebuild -version | head -1

say "Checking Node.js (needs version 24 or newer)"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 24 ]; then
  if [ -x /opt/homebrew/opt/node@24/bin/node ]; then
    export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
  else
    echo "Your Node.js is $(node --version 2>/dev/null || echo missing). Install Node 24 with Homebrew, then run this script again:"
    echo "  brew install node@24"
    exit 1
  fi
fi
node --version

say "Installing the app's packages (also downloads Node.js for iPhone, tens of MB)"
npm install --no-audit --no-fund
# make sure the iPhone Node.js runtime is downloaded (skipped if packages were installed with --ignore-scripts)
unset CAPACITOR_NODEJS_SKIP_DOWNLOAD
node node_modules/@capawesome/capacitor-nodejs/scripts/postinstall.js

say "Copying the Party Night server and games into the app"
npm run prepare-node

if [ ! -d ios ]; then
  say "Creating the Xcode project"
  npx cap add ios
fi
node scripts/patch-native.js

say "Syncing"
npx cap sync ios

say "Opening Xcode"
echo "In Xcode: choose an iPhone simulator (or your plugged-in iPhone) at the top, then press ▶ Run."
echo "For your own iPhone: App target → Signing & Capabilities → Team → your Apple ID."
npx cap open ios
