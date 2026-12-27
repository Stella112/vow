#!/usr/bin/env bash
# Builds VOW and puts the new version on the server. Run: bash deploy/update.sh user@server path/to/ssh-key
# It touches /opt/vow and the vow service only. The old version stays in /opt/vow.old.
set -euo pipefail
to="ssh -i $2 -o IdentitiesOnly=yes $1"
address() { grep -oE "$1=[^ ]+" deploy/vow.service | cut -d= -f2-; }
VOW_WALLET_URL=$(address VOW_WALLET_URL) VOW_SHOPS_URL=$(address VOW_SHOPS_URL) npm run -s build
tar -C dist -czf - server.mjs wallet shops | $to 'set -e
  sudo rm -rf /opt/vow.new /opt/vow.old
  sudo mkdir /opt/vow.new
  sudo tar -C /opt/vow.new --no-same-owner -xzf -
  sudo chmod -R a+rX /opt/vow.new
  sudo mv /opt/vow /opt/vow.old
  sudo mv /opt/vow.new /opt/vow
  sudo systemctl restart vow
  sleep 2
  systemctl is-active vow'
