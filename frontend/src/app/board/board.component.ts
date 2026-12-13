import { Component, computed, inject, signal } from "@angular/core";
import type { Item, Occurrence } from "../core/models.js";
import { endOfDay, occurrencesInRange, startOfDay } from "../core/recurrence.js";
import { Store } from "../core/store.js";
import { SyncService } from "../core/sync.service.js";
import { EditItemComponent } from "./edit-item.component.js";

@Component({
  selector: "fb-board",
  templateUrl: "./board.component.html",
  styleUrl: "./board.component.scss",
  imports: [EditItemComponent],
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
