#!/bin/zsh
# Puts the Linux build in release/custom on servers that run T3 as a background service.
# usage: scripts/install-server.sh [ssh name ...], default the names in release/servers
set -e
cd "$(git rev-parse --show-toplevel)"
build=release/custom/t3-linux-x64
[ -f $build ] || { print -u2 "There is no $build. Run scripts/update-custom.sh first."; exit 1; }
version=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude '*-*'); version=${version#v}
sum=$(shasum -a 256 $build | cut -d' ' -f1)
servers=($@)
[ $# -gt 0 ] || servers=(${(f)"$(cat release/servers 2>/dev/null)"}) || true
[ ${#servers} -gt 0 ] || { print -u2 "Name a server, or list ssh names in release/servers, one per line."; exit 1; }

for server in $servers; do
  print "$server: T3 $version"
  if ssh $server "echo '$sum  .t3/runtime/versions/$version/t3' | sha256sum -c --status 2>/dev/null"; then
    print "  already has this build"
    continue
  fi
  scp -Cq $build $server:.t3/runtime/t3.new
  ssh $server "bash -s -- $version $sum" < scripts/install-server-remote.sh
done
