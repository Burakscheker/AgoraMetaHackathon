#!/usr/bin/env bash
# Snapshot of the running Firebase emulators (auth + firestore) on the EC2 box.
#
# The emulator only writes /opt/healthops/emu-data when it exits cleanly (--export-on-exit), so a
# reboot, an out-of-memory kill or a crash would lose everything since the last clean stop. This
# script exports the live data every few minutes, keeps the last $KEEP copies, and refreshes
# emu-data with the newest one so a restart (--import) loads recent data.
#
# Install (as the user that runs pm2):
#   chmod +x /opt/healthops/deploy/emulator-backup.sh
#   (crontab -l 2>/dev/null; echo '*/5 * * * * /opt/healthops/deploy/emulator-backup.sh >> /opt/healthops/emu-backup.log 2>&1') | crontab -
# Restore a copy: pm2 stop healthops-emu, copy /opt/healthops/emu-backups/<time> over emu-data, pm2 start healthops-emu.
set -euo pipefail

BASE="${HEALTHOPS_DIR:-/opt/healthops}"
PROJECT="${FIREBASE_PROJECT_ID:-demo-healthops}"
KEEP="${KEEP:-10}"
DATA="$BASE/emu-data"
BACKUPS="$BASE/emu-backups"
export PATH="$PATH:/usr/local/bin:/usr/bin"

# The CLI reads firebase.json from the working directory to find the emulators; cron starts in $HOME.
cd "$BASE"
mkdir -p "$BACKUPS"
exec 9>"$BACKUPS/.lock"
flock -n 9 || { echo "$(date -Is) previous backup still running, skipped"; exit 0; }

if command -v firebase >/dev/null 2>&1; then FIREBASE=(firebase); else FIREBASE=(npx -y firebase-tools); fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="$BACKUPS/.tmp-$stamp"
rm -rf "$tmp"
if ! "${FIREBASE[@]}" emulators:export "$tmp" --project "$PROJECT" --force >"$tmp.err" 2>&1; then
  echo "$(date -Is) export failed: $(tail -n 3 "$tmp.err" | tr '\n' ' ')"
  rm -rf "$tmp" "$tmp.err"
  exit 1
fi
rm -f "$tmp.err"
mv "$tmp" "$BACKUPS/$stamp"

# The newest copy becomes what the next start imports. Written beside emu-data, then swapped in.
rm -rf "$DATA.new"
cp -a "$BACKUPS/$stamp" "$DATA.new"
rm -rf "$DATA.old"
[ -d "$DATA" ] && mv "$DATA" "$DATA.old"
mv "$DATA.new" "$DATA"
rm -rf "$DATA.old"

# Keep the newest $KEEP copies.
ls -1d "$BACKUPS"/2* 2>/dev/null | sort | head -n -"$KEEP" | xargs -r rm -rf
echo "$(date -Is) saved $stamp"
