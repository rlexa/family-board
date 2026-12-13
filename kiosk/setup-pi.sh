#!/usr/bin/env bash
# Family Board wall-display setup for Raspberry Pi OS / Ubuntu desktop.
# Usage: ./setup-pi.sh [BOARD_URL]
set -euo pipefail

BOARD_URL="${1:-http://family-board.local:8080}"
KIOSK_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Installing chromium + unclutter..."
sudo apt-get update
sudo apt-get install -y chromium-browser unclutter || sudo apt-get install -y chromium unclutter

# Keep the display on (no blanking / DPMS).
sudo raspi-config nonint do_blanking 0 2>/dev/null || true

echo "Installing systemd unit pointing at ${BOARD_URL}..."
sudo cp "${KIOSK_DIR}/kiosk.sh" /home/pi/family-board-kiosk/kiosk.sh 2>/dev/null || {
  mkdir -p /home/pi/family-board-kiosk
  cp "${KIOSK_DIR}/kiosk.sh" /home/pi/family-board-kiosk/kiosk.sh
}
chmod +x /home/pi/family-board-kiosk/kiosk.sh
sudo cp "${KIOSK_DIR}/family-board.service" /etc/systemd/system/family-board.service
sudo sed -i "s|BOARD_URL_PLACEHOLDER|${BOARD_URL}|" /etc/systemd/system/family-board.service
sudo systemctl daemon-reload
sudo systemctl enable --now family-board.service

echo "Done. Kiosk running at ${BOARD_URL}."
