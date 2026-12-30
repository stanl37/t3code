#!/usr/bin/env bash
# Runs on the server for install-server.sh, which has copied the build to ~/.t3/runtime/t3.new.
set -euo pipefail
version=$1 sum=$2
home=$HOME/.t3 new=$HOME/.t3/runtime/t3.new dir=$HOME/.t3/runtime/versions/$1
t3=$HOME/.local/bin/t3
trap 'rm -f "$new"' EXIT
stop() { echo "  Stopped: $1" >&2; exit 1; }
echo "$sum  $new" | sha256sum -c --status || stop "the copy of the build is damaged."

# A restart cuts off running chats. The backup matters for a new version, which can change the database for good.
backup=$HOME/T3-backups/$(date +%Y-%m-%d-%H%M%S)
idle() {
  python3 - "$home/userdata/statev2.sqlite" "${1:-}" <<'P'
import sqlite3, sys
db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
busy = "'running','starting','preparing','waiting','queued'"
if db.execute(f"select count(*) from orchestration_v2_projection_runs where status in ({busy})").fetchone()[0]:
    sys.exit(1)
if sys.argv[2]:
    copy = sqlite3.connect(sys.argv[2])
    db.backup(copy)
    assert copy.execute("pragma quick_check").fetchone()[0] == "ok"
P
}
idle || stop "a chat is running there. Try again when it is done."

# T3 installs its own release first, without restarting. Then this build takes the place of its program.
[ -f "$dir/.install-complete" ] || "$t3" update "$version" < /dev/null
[ -f "$dir/.install-complete" ] || stop "T3 did not install $version."
umask 077 && mkdir -p "$backup"
idle "$backup/statev2.sqlite" || stop "a chat is running there, or its data could not be copied."
[ -f "$dir/t3.official" ] || cp -p "$dir/t3" "$dir/t3.official"
chmod 755 "$new" && mv "$new" "$dir/t3"

healthy() {
  "$dir/t3" service restart < /dev/null || return 1
  for _ in $(seq 60); do
    sleep 1
    curl -fs -o /dev/null -m 2 http://127.0.0.1:3773/ && return 0
  done
  return 1
}
if healthy; then
  echo "  installed and running. Its data before this is in $backup"
else
  cp -p "$dir/t3.official" "$dir/t3.new" && mv "$dir/t3.new" "$dir/t3"
  healthy || stop "neither this build nor the official one starts. See $home/userdata/logs/boot-service.log"
  stop "this build does not start there, so the official one runs again."
fi
