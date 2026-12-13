#!/usr/bin/env bash
# Launches unclutter (hide cursor) then Chromium in kiosk mode.
set -e
unclutter -display "${DISPLAY:-:0}" -idle 1 -noevents -root &
UNCLUTTER_PID=$!

cleanup() { kill "$UNCLUTTER_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

exec chromium-browser \
  --kiosk \
  --app=BOARD_URL_PLACEHOLDER \
  --no-first-run \
  --no-default-browser-check \
  --disable-prompt-on-repost \
  --disable-translate \
  --check-for-update-interval=604800 \
  --incognito
# Ubuntu fallback binary name: /usr/bin/chromium (same flags).
