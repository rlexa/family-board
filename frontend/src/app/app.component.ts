import { Component, inject, signal } from "@angular/core";
import { BoardComponent } from "./board/board.component.js";
import { IdleService } from "./core/idle.service.js";
import { Store } from "./core/store.js";
import { SyncService } from "./core/sync.service.js";
import { SlideshowComponent } from "./slideshow/slideshow.component.js";

@Component({
  selector: "fb-app",
  standalone: true,
  imports: [BoardComponent, SlideshowComponent],
  template: `
    <header class="fb-topbar">
      <span class="fb-clock">{{ clock() }}</span>
      <span class="fb-brand">Family Board</span>
      <div class="fb-members">
        @for (m of store.members(); track m.id) {
          <button
            class="fb-member-chip"
            [class.active]="store.currentMember() === m.id"
            (click)="store.setCurrentMember(m.id)"
          >
            <span class="fb-dot" [style.background]="m.color"></span>{{ m.name }}
          </button>
        }
        <button class="fb-member-chip add" (click)="addMember()">+</button>
      </div>
    </header>

    <main>
      @if (idle.night() && idle.idle()) {
        <div class="night-clock">
          <span>{{ clock() }}</span>
        </div>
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
  styleUrl: "./app.component.scss",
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
    this.clock.set(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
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
