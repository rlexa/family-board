# Wall display (Raspberry Pi kiosk)

Turn a Raspberry Pi + a 10"+ HDMI touchscreen into the wall display. The Pi is
a thin client: Chromium in kiosk mode pointing at the Family Board server on
the NAS. Idle/night behavior (photo slideshow, dimming) lives in the PWA.

## Hardware

- Raspberry Pi 4 (2–4 GB) or Pi 5
- 10"+ HDMI touchscreen, 1080p (LCD preferred over OLED for always-on clocks)
- Wall-mount / VESA bracket, power via the wall outlet near the screen
- Raspberry Pi OS (or Ubuntu desktop) with a desktop session (lightdm)

## Setup

1. Enable autologin and disable screen blanking:

   ```bash
   sudo raspi-config nonint do_blanking 0      # keep display on
   # Autologin: Raspberry Pi OS → "Start desktop automatically" is default;
   # ensure lightdm autologin is enabled:
   sudo sed -i 's/^#autologin-user=.*/autologin-user=pi/' /etc/lightdm/lightdm.conf
   ```

2. Copy the `kiosk/` folder to the Pi (e.g. `/home/pi/family-board-kiosk`) and
   run the setup script with your server URL:

   ```bash
   ./setup-pi.sh http://192.168.1.50:8080
   ```

   This installs Chromium + `unclutter`, installs the systemd unit
   (`family-board.service`), enables it, and starts the kiosk.

3. The screen now shows the Family Board. Touching it returns from the
   slideshow to the dashboard (handled by the PWA's idle logic).

## Notes

- `unclutter` hides the mouse cursor after 1 s of no movement.
- The systemd unit restarts Chromium if it crashes (`Restart=always`).
- If the NAS is unreachable at boot, Chromium shows an error page; the PWA's
  service worker keeps the cached shell visible, and the app refetches when
  the server returns.
- No HTTPS on LAN — fine for home use; do not expose this port to the internet
  without adding auth first (see `docs/SYNC.md`).
