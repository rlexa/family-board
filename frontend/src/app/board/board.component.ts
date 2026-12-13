import { Component, computed, inject, signal } from "@angular/core";
import type { Item, Occurrence } from "../core/models.js";
import { endOfDay, occurrencesInRange, startOfDay } from "../core/recurrence.js";
import { Store } from "../core/store.js";
import { SyncService } from "../core/sync.service.js";
import { EditItemComponent } from "./edit-item.component.js";

@Component({
  selector: "fb-board",
  standalone: true,
  imports: [EditItemComponent],
  template: `
    <section class="board">
      <div class="board-controls">
        <button class="fb-chip" [class.active]="!store.filterMember()" (click)="store.filterMember.set(null)">
          Everyone
        </button>
        @for (m of store.members(); track m.id) {
          <button class="fb-chip" [class.active]="store.filterMember() === m.id" (click)="store.filterMember.set(m.id)">
            <span class="fb-dot" [style.background]="m.color"></span>{{ m.name }}
          </button>
        }
        @for (t of store.tags(); track t.id) {
          <button class="fb-chip" [class.active]="store.filterTag() === t.id" (click)="toggleTag(t.id)">
            <span class="fb-dot" [style.background]="t.color"></span>{{ t.name }}
          </button>
        }
        <button class="fb-chip add" (click)="openEdit(null)">+ Add</button>
      </div>

      <div class="columns">
        <div class="col">
          <h2>Today</h2>
          @for (o of today(); track o.item.id + o.at.toISOString()) {
            <div class="occ" [class.done]="!!o.item.completed_at">
              @if (o.item.type === "todo") {
                <input type="checkbox" [checked]="!!o.item.completed_at" (click)="toggleComplete(o.item)" />
              }
              <span class="time">{{ fmt(o) }}</span>
              <span class="fb-dot" [style.background]="store.memberById(o.item.person_id)?.color ?? '#4b5563'"></span>
              <span class="title">{{ o.item.title }}</span>
              @for (tid of store.tagsForItem().get(o.item.id) ?? []; track tid) {
                <span class="tag" [style.background]="store.tagById(tid)?.color ?? '#374151'">
                  {{ store.tagById(tid)?.name ?? "?" }}
                </span>
              }
            </div>
          } @empty {
            <p class="empty">Nothing scheduled.</p>
          }
        </div>

        <div class="col">
          <h2>Next 7 days</h2>
          @for (o of upcoming(); track o.item.id + o.at.toISOString()) {
            <div class="occ" [class.done]="!!o.item.completed_at">
              <span class="time">{{ fmt(o) }}</span>
              <span class="fb-dot" [style.background]="store.memberById(o.item.person_id)?.color ?? '#4b5563'"></span>
              <span class="title">{{ o.item.title }}</span>
              @for (tid of store.tagsForItem().get(o.item.id) ?? []; track tid) {
                <span class="tag" [style.background]="store.tagById(tid)?.color ?? '#374151'">
                  {{ store.tagById(tid)?.name ?? "?" }}
                </span>
              }
            </div>
          } @empty {
            <p class="empty">Nothing coming up.</p>
          }
        </div>
      </div>
    </section>

    @if (editOpen()) {
      <fb-edit-item [item]="editing()" (saved)="closeEdit()" (cancelled)="closeEdit()" />
    }
  `,
  styleUrl: "./board.component.scss",
})
export class BoardComponent {
  readonly store = inject(Store);
  private readonly sync = inject(SyncService);

  readonly editing = signal<Item | null>(null);
  readonly editOpen = signal(false);

  readonly today = computed(() => this.occurrences(startOfDay(new Date()), endOfDay(new Date())));
  readonly upcoming = computed(() =>
    this.occurrences(
      new Date(startOfDay(new Date()).getTime() + 86_400_000),
      new Date(endOfDay(new Date()).getTime() + 7 * 86_400_000),
    ),
  );

  private occurrences(start: Date, end: Date): Occurrence[] {
    return this.store
      .activeItems()
      .filter((i) => this.store.passesFilters(i))
      .flatMap((i) => occurrencesInRange(i, start, end))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  fmt(o: Occurrence): string {
    const hasTime = o.item.due_at && o.item.due_at.includes("T") && !o.item.due_at.endsWith("T00:00:00.000Z");
    return hasTime
      ? o.at.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
      : o.at.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  toggleTag(tagId: string): void {
    this.store.filterTag.set(this.store.filterTag() === tagId ? null : tagId);
  }

  openEdit(item: Item | null): void {
    this.editing.set(item);
    this.editOpen.set(true);
  }

  closeEdit(): void {
    this.editOpen.set(false);
    this.editing.set(null);
  }

  toggleComplete(item: Item): void {
    const completedAt = item.completed_at ? null : new Date().toISOString();
    this.store.setCompletedLocal(item.id, completedAt);
    void this.sync.enqueue("item.complete", { id: item.id, completedAt });
  }
}
