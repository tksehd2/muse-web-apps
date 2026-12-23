#!/bin/sh
# Build, deploy to Mac local server, open in simulator, screenshot back.
set -e
cd ~/workspace/dump-note
mkdir -p ~/workspace/yeobaek
cp index.html manifest.webmanifest icon-180.png icon-192.png icon-512.png ~/workspace/yeobaek/
sed "s/VERSION/test$(date +%s)/" sw.js > ~/workspace/yeobaek/sw.js
scp -r -q -i /home/hatch/.ssh/id_ed25519 -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=accept-new \
  -o ProxyCommand="/home/hatch/workspace/mac-bridge/proxy_connect.py %h %p" \
  ~/workspace/yeobaek/. tksehd2@100.84.220.0:~/yeobaek-test/
~/workspace/mac-bridge/mac-ssh "xcrun simctl openurl booted 'http://localhost:8765/?v=\$(date +%s)' && sleep 4 && xcrun simctl io booted screenshot /tmp/yeobaek-sim.png >/dev/null 2>&1 && echo shot"
scp -q -i /home/hatch/.ssh/id_ed25519 -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=accept-new \
  -o ProxyCommand="/home/hatch/workspace/mac-bridge/proxy_connect.py %h %p" \
  tksehd2@100.84.220.0:/tmp/yeobaek-sim.png ~/workspace/dump-note/sim/yeobaek-sim.png
echo done
