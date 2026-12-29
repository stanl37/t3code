#!/bin/zsh
# Moves this branch's patches onto a newer T3 release, then checks and builds it. Never installs.
# usage: scripts/update-custom.sh [release tag, default newest stable]
# After fixing a conflict: git add, git rebase --continue, then run this again.
set -e
cd "$(git rev-parse --show-toplevel)"
stop() { print -u2 -- "Stopped: $1"; exit 1; }
[ -d "$(git rev-parse --git-path rebase-merge)" ] && stop "a rebase is still open. Finish it with git rebase --continue, or undo it with git rebase --abort."
[ -z "$(git status --porcelain --untracked-files=no)" ] || stop "there are uncommitted changes."
branch=$(git symbolic-ref --short HEAD) || stop "no branch is checked out."

git fetch -q --tags upstream
old=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude '*-*')
new=${1:-$(git tag -l 'v[0-9]*' --sort=-v:refname | grep -v -- - | head -1)}
git rev-parse -q --verify "$new^{commit}" >/dev/null || stop "there is no release $new."
version=${new#v}

if [ "$old" != "$new" ]; then
  git tag -f "$branch-on-$old" >/dev/null
  print "Moving $(git rev-list --count $old..HEAD) patches from $old to $new. The old state stays at the tag $branch-on-$old."
  git -c rerere.enabled=true -c core.hooksPath=/dev/null rebase --onto "$new" "$old" || {
    git diff --name-only --diff-filter=U
    stop "a patch no longer fits the files above."
  }
fi

export PATH=$PWD/node_modules/.bin:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
pnpm install --frozen-lockfile
pnpm exec effect-tsgo vp check apps/web apps/desktop packages/client-runtime

# Tests get their own home folder, so they can't touch the T3 data in use.
logs=$(mktemp -d)
mkdir $logs/home
git config -f $logs/home/.gitconfig user.name Test
git config -f $logs/home/.gitconfig user.email test@example.com
git config -f $logs/home/.gitconfig init.defaultBranch main
run_tests() {
  (
    cd $1
    unset -m 'T3CODE_*' 'T3_*' CLAUDECODE
    export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-$HOME/Library/Caches/ms-playwright}
    HOME=$logs/home CI=1 NO_COLOR=1 pnpm exec vp test run --maxWorkers=4 ${@:2} > $logs/${1//\//-}.log 2>&1 || true
  )
}
run_tests apps/web &
run_tests apps/desktop &
run_tests packages/client-runtime &
run_tests apps/server ClaudeAdapter &
wait
grep -hE '^ *(Tests|FAIL) ' $logs/*.log | sort -u

# T3 Connect's public settings. Without them the app can't reach your other computers or phone.
[ -f .env ] || cp .env.example .env

[ -d release/custom ] && rm -rf release/previous && mv release/custom release/previous
packages=(apps/{desktop,server,web}/package.json packages/contracts/package.json)
trap 'git checkout -q -- $packages' EXIT
node scripts/update-release-package-versions.ts "$version"
APP_VERSION=$version node scripts/build-desktop-artifact.ts --platform mac --target dmg --arch arm64 \
  --build-version "$version" --output-dir release/custom > $logs/build.log 2>&1 || stop "the build failed. See $logs/build.log"
# Homebrew's Node can't package executables, so this uses the official one T3 asks for.
node=node-v$(node -p 'require("./package.json").engines.node')-darwin-arm64
if [ ! -x release/$node/bin/node ]; then
  curl -fsS --output-dir $logs -O "https://nodejs.org/dist/${node[(ws:-:)2]}/{$node.tar.gz,SHASUMS256.txt}"
  (cd $logs && grep " $node.tar.gz\$" SHASUMS256.txt | shasum -a 256 -c -) || stop "the Node download is damaged."
  tar -xzf $logs/$node.tar.gz -C release
fi
PATH=$PWD/release/$node/bin:$PATH node apps/server/scripts/cli.ts build-exe --verbose --target linux-x64 > $logs/linux.log 2>&1 || stop "the Linux server build failed. See $logs/linux.log"
mv apps/server/dist-exe/t3-linux-x64 release/custom/t3-linux-x64
print "Built $version in $PWD/release/custom. The previous build is in release/previous. Look at any FAIL lines above before you install it."
