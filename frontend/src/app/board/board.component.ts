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
  private readonly sync = inject(SyncService);
  protected readonly store = inject(Store);

  protected readonly editing = signal<Item | null>(null);
  protected readonly editOpen = signal(false);

  protected readonly today = computed(() => this.occurrences(startOfDay(new Date()), endOfDay(new Date())));
  protected readonly upcoming = computed(() =>
    this.occurrences(
      new Date(startOfDay(new Date()).getTime() + 86_400_000),
      new Date(endOfDay(new Date()).getTime() + 7 * 86_400_000),
    ),
  );

  private occurrences(start: Date, end: Date) {
    return this.store
      .activeItems()
      .filter((i) => this.store.passesFilters(i))
      .flatMap((i) => occurrencesInRange(i, start, end))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  protected fmt(o: Occurrence) {
    const hasTime = o.item.due_at && o.item.due_at.includes("T") && !o.item.due_at.endsWith("T00:00:00.000Z");
    return hasTime
      ? o.at.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
      : o.at.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  protected toggleTag(tagId: string) {
    this.store.filterTag.set(this.store.filterTag() === tagId ? null : tagId);
  }

  protected openEdit(item: Item | null) {
    this.editing.set(item);
    this.editOpen.set(true);
  }

  protected closeEdit() {
    this.editOpen.set(false);
    this.editing.set(null);
  }

  protected toggleComplete(item: Item) {
    const completedAt = item.completed_at ? null : new Date().toISOString();
    this.store.setCompletedLocal(item.id, completedAt);
    void this.sync.enqueue("item.complete", { id: item.id, completedAt });
  }
}
