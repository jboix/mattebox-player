#!/bin/sh
# Writes the releasing package's next version into its manifest, then points
# every cross-package range at the versions the workspace now ships. Runs from
# each package's semantic-release prepare step, before @semantic-release/npm,
# because `npm version` re-resolves the workspace tree: a range that no longer
# matches the bumped sibling sends npm to the registry and the install fails.
# It then refreshes the lock and stages the lock and every other manifest. The
# git plugin only sees files under the releasing package, but its commit takes
# the whole index, so the sibling ranges and the lock land in the release commit.
# The releasing manifest stays unstaged: the git plugin looks for files with
# `git ls-files -m`, which lists unstaged changes only, and commits nothing when
# it finds none.
#
# Usage: sync-workspace-deps.sh <package-dir> <next-version>
set -eu

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <package-dir> <next-version>" >&2
  exit 2
fi

package=$1
next=$2

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"

npm pkg set "version=$next" -w "$package"

core=$(node -p "require('./packages/core/package.json').version")
npm pkg set "dependencies.@mattebox/player-core=^$core" -w packages/player
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/diagnostics
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/cast
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/spatial-nav
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/playlist
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/preferences
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/live-captions
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/360
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/transcript
npm pkg set "devDependencies.@mattebox/player-core=^$core" -w packages/subtitle-translation

player=$(node -p "require('./packages/player/package.json').version")
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/diagnostics
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/cast
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/spatial-nav
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/playlist
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/preferences
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/ads
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/live-captions
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/360
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/transcript
npm pkg set "peerDependencies.@mattebox/player=>=$player" -w packages/subtitle-translation

npm install --package-lock-only --ignore-scripts --no-audit --no-fund
git add package-lock.json packages/*/package.json
git reset -q -- "$package/package.json"
