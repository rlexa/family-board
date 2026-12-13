import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { translations } from '../../loca/index.js';
import type { Item, Occurrence } from '../core/models.js';
import { endOfDay, occurrencesInRange, startOfDay } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { EditItemComponent } from './edit-item.component.js';

@Component({
  selector: 'fb-board',
  templateUrl: './board.component.html',
  styleUrl: './board.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [EditItemComponent],
})
export class BoardComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly sync = inject(SyncService);
  protected readonly store = inject(Store);

  protected readonly labels = translations.board;
  protected readonly editing = signal<Item | null>(null);
  protected readonly isEditOpen = signal(false);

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
      .filter((item) => this.store.passesFilters(item))
      .flatMap((item) => occurrencesInRange(item, start, end))
      .sort((left, right) => left.at.getTime() - right.at.getTime());
  }

  protected fmt(occurrence: Occurrence) {
    const hasTime =
      occurrence.item.due_at &&
      occurrence.item.due_at.includes('T') &&
      !occurrence.item.due_at.endsWith('T00:00:00.000Z');
    return hasTime
      ? occurrence.at.toLocaleString(this.locale, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : occurrence.at.toLocaleDateString(this.locale, { month: 'short', day: 'numeric' });
  }

  protected toggleTag(tagId: string) {
    this.store.filterTag.set(this.store.filterTag() === tagId ? null : tagId);
  }

  protected openEdit(item: Item | null) {
    this.editing.set(item);
    this.isEditOpen.set(true);
  }

  protected closeEdit() {
    this.isEditOpen.set(false);
    this.editing.set(null);
  }

  protected toggleComplete(item: Item) {
    const completedAt = item.completed_at ? null : new Date().toISOString();
    this.store.setCompletedLocal(item.id, completedAt);
    void this.sync.enqueue('item.complete', { completedAt, id: item.id });
  }
}
