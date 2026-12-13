import { Injectable, signal } from '@angular/core';

const IDLE_MS = 3 * 60_000; // no touch for 3 minutes → slideshow
const NIGHT_START = 22; // 22:00
const NIGHT_END = 7; // 07:00

/**
 * Idle and night detection for the wall display. Touch resets idle; the
 * night window dims the screen to a clock-only view.
 */
@Injectable({ providedIn: 'root' })
export class IdleService {
  readonly idle = signal(false);
  readonly night = signal(false);

  private timer: ReturnType<typeof setTimeout> | null = null;

  start(): void {
    const bump = (): void => {
      this.idle.set(false);
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.idle.set(true), IDLE_MS);
    };
    document.addEventListener('pointerdown', bump);
    document.addEventListener('keydown', bump);
    bump();

    // Local clock check (not network polling): update the night flag each minute.
    const updateNight = (): void => this.night.set(isNightWindow(new Date()));
    updateNight();
    setInterval(updateNight, 60_000);
  }
}

function isNightWindow(now: Date): boolean {
  const hour = now.getHours();
  if (NIGHT_START > NIGHT_END) return hour >= NIGHT_START || hour < NIGHT_END;
  return hour >= NIGHT_START && hour < NIGHT_END;
}
