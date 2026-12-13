import { Component, inject, signal } from "@angular/core";
import { Store } from "./core/store.js";
import { SyncService } from "./core/sync.service.js";
import { IdleService } from "./core/idle.service.js";
import { BoardComponent } from "./board/board.component.js";
import { SlideshowComponent } from "./slideshow/slideshow.component.js";

@Component({
  selector: "fb-app",
  standalone: true,
  imports: [BoardComponent, SlideshowComponent],
  template: `
    <header class="topbar">
      <span class="clock">{{ clock() }}</span>
      <span class="brand">Family Board</span>
      <div class="members">
        @for (m of store.members(); track m.id) {
          <button
            class="member-chip"
            [class.active]="store.currentMember() === m.id"
            (click)="store.setCurrentMember(m.id)"
          >
            <span class="dot" [style.background]="m.color"></span>{{ m.name }}
          </button>
        }
        <button class="member-chip add" (click)="addMember()">+</button>
      </div>
    </header>

    <main>
      @if (idle.night() && idle.idle()) {
        <div class="night-clock"><span>{{ clock() }}</span></div>
      } @else if (idle.idle()) {
        <fb-slideshow />
      } @else {
        <fb-board />
      }
    </main>

    <div class="toasts">
      @for (id of store.toasts(); track id) {
        <div class="toast">{{ store.toastText(id) }}</div>
      }
    </div>
  `,
  styles: [`
    .night-clock {
      display: flex; align-items: center; justify-content: center;
      height: 80vh; font-size: 4rem; color: #374151;
    }
    .toasts {
      position: fixed; bottom: 1rem; right: 1rem; display: flex;
      flex-direction: column; gap: 0.5rem;
    }
    .toast {
      background: #7c2d12; color: #fed7aa; padding: 0.6rem 1rem;
      border-radius: 8px; font-size: 0.9rem;
    }
  `],
})
export class AppComponent {
  readonly store = inject(Store);
  private readonly sync = inject(SyncService);
  readonly idle = inject(IdleService);
  readonly clock = signal("");

  constructor() {
    this.sync.start();
    this.idle.start();
    this.tick();
    setInterval(() => this.tick(), 1000);
  }

  private tick(): void {
    this.clock.set(
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    );
  }

  addMember(): void {
    const name = window.prompt("Name?");
    if (!name || !name.trim()) return;
    const member = {
      id: crypto.randomUUID(),
      name: name.trim(),
      color: "#4b6cb7",
      avatar: null,
      created_at: new Date().toISOString(),
    };
    this.store.upsertMemberLocal(member);
    void this.sync.enqueue("member.upsert", {
      id: member.id,
      name: member.name,
      color: member.color,
    });
  }
}
