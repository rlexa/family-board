import { Component, inject, signal } from "@angular/core";
import { BoardComponent } from "./board/board.component.js";
import { IdleService } from "./core/idle.service.js";
import { Store } from "./core/store.js";
import { SyncService } from "./core/sync.service.js";
import { SlideshowComponent } from "./slideshow/slideshow.component.js";

@Component({
  selector: "fb-app",
  templateUrl: "./app.component.html",
  styleUrl: "./app.component.scss",
  imports: [BoardComponent, SlideshowComponent],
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
