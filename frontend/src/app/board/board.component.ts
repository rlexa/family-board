import { Component, LOCALE_ID, computed, inject, signal } from '@angular/core';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { TagDto } from 'generated-sources/family-board/models/tag-dto';
import { translations } from '../../loca/index.js';
import type { Occurrence } from '../core/recurrence.js';
import { endOfDay, occurrencesInRange, startOfDay } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { EditItemComponent } from './edit-item.component.js';

/** A board row: one occurrence plus its precomputed display data. */
interface BoardRow {
  key: string;
  memberColor: string;
  occurrence: Occurrence;
  tags: TagDto[];
  time: string;
}

@Component({
  selector: 'fb-board',
  templateUrl: './board.component.html',
  styleUrl: './board.component.scss',
  imports: [EditItemComponent],
})
export class BoardComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);

  protected readonly labels = translations.board;
  protected readonly editing = signal<ItemDto | null>(null);
  protected readonly isEditOpen = signal(false);
  protected readonly filterMember = this.store.filterMember;
  protected readonly filterTag = this.store.filterTag;
  protected readonly members = this.store.members;
  protected readonly tags = this.store.tags;

  protected readonly today = computed(() => this.rows(startOfDay(new Date()), endOfDay(new Date())));
  protected readonly upcoming = computed(() =>
    this.rows(
      new Date(startOfDay(new Date()).getTime() + 86_400_000),
      new Date(endOfDay(new Date()).getTime() + 7 * 86_400_000),
    ),
  );

  /**
   * Occurrences in the range, each bundled with its display data. Template
   * functions are forbidden under OnPush, so member color, tags, and the time
   * label are resolved here against the store signals instead of computed in
   * the template.
   */
  private rows(start: Date, end: Date): BoardRow[] {
    return this.store
      .activeItems()
      .filter((item) => this.store.passesFilters(item))
      .flatMap((item) =>
        occurrencesInRange(item, start, end).map((occurrence) => ({
          key: occurrence.item.id + occurrence.at.toISOString(),
          memberColor: this.store.memberById(occurrence.item.person_id)?.color ?? '#4b5563',
          occurrence,
          tags: (this.store.tagsForItem().get(item.id) ?? [])
            .map((tagId) => this.store.tagById(tagId))
            .filter((tag) => tag !== undefined),
          time: this.timeLabel(occurrence),
        })),
      )
      .sort((left, right) => left.occurrence.at.getTime() - right.occurrence.at.getTime());
  }

  private timeLabel(occurrence: Occurrence) {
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

  protected toggleTag = (tagId: string) => this.store.filterTag.set(this.store.filterTag() === tagId ? null : tagId);

  protected openEdit(item: ItemDto | null) {
    this.editing.set(item);
    this.isEditOpen.set(true);
  }

  protected closeEdit() {
    this.isEditOpen.set(false);
    this.editing.set(null);
  }

  protected toggleComplete(item: ItemDto) {
    const completedAt = item.completed_at ? null : new Date().toISOString();
    this.store.setCompletedLocal(item.id, completedAt);
    void this.syncService.enqueue('item.complete', { completedAt, id: item.id });
  }
}
