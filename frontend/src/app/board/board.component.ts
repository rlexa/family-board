import { Component, ElementRef, LOCALE_ID, computed, effect, inject, signal, viewChild } from '@angular/core';
import {
  LucideChevronDown,
  LucideChevronUp,
  LucidePen,
  LucideSquare,
  LucideSquareCheck,
  LucideTrash,
} from '@lucide/angular';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import { translations } from '../../loca/index.js';
import type { Occurrence } from '../core/recurrence.js';
import { occurrencesInRange } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { arraySort } from '../shared/array/index.js';
import {
  addLocalDays,
  addLocalWeeks,
  dateCompare,
  dateMoveToEndOfLocalDay,
  dateMoveToStartOfLocalDay,
  dateToIso,
} from '../shared/date/index.js';
import { FbTypewriterDirective } from '../shared/directive/typewriter/typewriter.directive.js';
import { coalesce, compose } from '../shared/fp/index.js';
import { FbAvatarMaskPipe } from '../shared/pipe/avatar-mask/avatar-mask.pipe.js';
import { strCompare, strIncludes } from '../shared/str/index.js';
import { EditItemComponent } from './edit-item.component.js';

/** Upcoming-window endpoints: tomorrow morning through next week evening. */
const tomorrowMorning = compose(addLocalDays(1), dateMoveToStartOfLocalDay);
const nextWeekEvening = compose(addLocalWeeks(1), dateMoveToEndOfLocalDay);

/** A board row: one occurrence plus its precomputed display data.
 * `expanded` the tile's open state (1.5× min-height floor, wrapped title). */
interface BoardRow {
  expanded: boolean;
  key: string;
  memberAvatar: string | null;
  memberColor: string;
  occurrence: Occurrence;
  time: string;
}

/** A board row for an Aufgabe — open-ended list entry, no time to show.
 * `canUp`/`canDown` describe move eligibility against the canonical bucket;
 * `substeps`/`doneCount` drive the "done / total" counter and the expanded
 * sub-point list, `expanded` the tile's open state. */
interface TaskRow {
  canDown: boolean;
  canUp: boolean;
  doneCount: number;
  expanded: boolean;
  item: ItemDto;
  key: string;
  memberAvatar: string | null;
  memberColor: string;
  substeps: SubstepDto[];
}

@Component({
  selector: 'fb-board',
  templateUrl: './board.component.html',
  styleUrl: './board.component.scss',
  imports: [
    EditItemComponent,
    FbAvatarMaskPipe,
    FbTypewriterDirective,
    LucideChevronDown,
    LucideChevronUp,
    LucidePen,
    LucideSquare,
    LucideSquareCheck,
    LucideTrash,
  ],
})
export class BoardComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);

  private readonly deleteConfirm = viewChild<ElementRef<HTMLButtonElement>>('deleteConfirm');

  protected readonly labels = translations.board;
  protected readonly actions = translations.edit.action;
  protected readonly editing = signal<ItemDto | null>(null);
  protected readonly isEditOpen = signal(false);

  /** Item awaiting delete confirmation (null = modal closed). */
  protected readonly deleteTarget = signal<ItemDto | null>(null);
  protected readonly filterMember = this.store.filterMember;
  protected readonly members = this.store.members;

  /** Today events (Termine column, first stack). */
  protected readonly today = computed(() =>
    this.rows(dateMoveToStartOfLocalDay(new Date()), dateMoveToEndOfLocalDay(new Date()), false),
  );
  /** Events in the tomorrow-through-next-week window (Termine column, second stack). */
  protected readonly upcoming = computed(() =>
    this.rows(tomorrowMorning(new Date()), nextWeekEvening(new Date()), true),
  );
  /** Both Termine stacks empty — the column then shows one hint instead of two. */
  protected readonly nothingScheduled = computed(() => this.today().length === 0 && this.upcoming().length === 0);
  /** Row keys whose tile is expanded — Aufgabe item ids and occurrence keys
   * (`itemId + ISO date`). Aufgaben show their sub-point list; every tile
   * floors at 1.5× its collapsed min-height with the title wrapped. */
  protected readonly expandedRows = signal<ReadonlySet<string>>(new Set());
  /** Aufgaben bucket in the server's canonical order: priority, created_at,
   * id. Unfiltered — this is the adjacency `moveTask` operates on. */
  protected readonly taskBucket = computed(() =>
    arraySort(
      (left: ItemDto, right: ItemDto) =>
        left.priority - right.priority ||
        strCompare(left.created_at, right.created_at) ||
        strCompare(left.id, right.id),
    )(this.store.items().filter((item) => this.store.isAufgabe(item))),
  );
  /** Aufgaben: bucket filtered by the member selection, with precomputed
   * move eligibility against the canonical bucket. */
  protected readonly aufgaben = computed(() => {
    const bucket = this.taskBucket();
    const expanded = this.expandedRows();
    return bucket
      .map((item, index) => {
        const substeps = arraySort((left: SubstepDto, right: SubstepDto) => left.position - right.position)(
          this.store.substepsForItem().get(item.id) ?? [],
        );
        return {
          canDown: index < bucket.length - 1,
          canUp: index > 0,
          doneCount: substeps.filter((substep) => substep.done === 1).length,
          expanded: expanded.has(item.id),
          item,
          key: item.id,
          memberAvatar: this.avatarFor(item.person_id),
          memberColor: this.colorFor(item.person_id),
          substeps,
        };
      })
      .filter((row) => this.store.passesFilters(row.item));
  });
  /** Move chevrons render only without an active member filter: filtered
   * neighbours differ from the server's canonical bucket adjacency, so a
   * "one step" move would not match what the user sees. */
  protected readonly sortable = computed(() => !this.filterMember());

  constructor() {
    // Focus the delete-confirm button once the confirmation dialog has rendered.
    effect(() => {
      if (!this.deleteTarget()) return;
      const button = this.deleteConfirm();
      if (button) {
        button.nativeElement.focus();
      }
    });
  }

  /**
   * Event occurrences in the range, each bundled with its display data.
   * Template functions are forbidden under OnPush, so member color and the
   * time label are resolved here against the store signals instead of
   * computed in the template. `dated` controls the time label: true for the
   * upcoming stack (weekday + short date plus time), false for the today
   * stack (time only, empty for all-day items).
   */
  private rows(start: Date, end: Date, dated: boolean): BoardRow[] {
    const expanded = this.expandedRows();
    return arraySort((left: BoardRow, right: BoardRow) => dateCompare(left.occurrence.at)(right.occurrence.at))(
      this.store
        .activeItems()
        .filter((item) => item.type === 'event' && this.store.passesFilters(item))
        .flatMap((item) =>
          occurrencesInRange(item, start, end).map((occurrence) => {
            const key = occurrence.item.id + dateToIso(occurrence.at);
            return {
              expanded: expanded.has(key),
              key,
              memberAvatar: this.avatarFor(occurrence.item.person_id),
              memberColor: this.colorFor(occurrence.item.person_id),
              occurrence,
              time: this.timeLabel(occurrence, dated),
            };
          }),
        ),
    );
  }

  private avatarFor(personId: string | null): string | null {
    return this.store.memberById(personId)?.avatar ?? null;
  }

  private colorFor(personId: string | null): string {
    return coalesce('#4b5563')(this.store.memberById(personId)?.color);
  }

  private timeLabel(occurrence: Occurrence, dated: boolean) {
    const hasTime =
      occurrence.item.due_at &&
      strIncludes('T')(occurrence.item.due_at) &&
      !occurrence.item.due_at.endsWith('T00:00:00.000Z');
    if (!hasTime) {
      return dated ? this.dateLabel(occurrence.at) : '';
    }
    const time = occurrence.at.toLocaleString(this.locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
    return dated ? `${this.dateLabel(occurrence.at)} ${time}` : time;
  }

  /** Short weekday plus two-digit day and month, e.g. "So 20.12". */
  private dateLabel(at: Date) {
    const weekday = at.toLocaleDateString(this.locale, { weekday: 'short' });
    const day = at.toLocaleDateString(this.locale, { day: '2-digit' });
    const month = at.toLocaleDateString(this.locale, { month: '2-digit' });
    return `${weekday} ${day}.${month}`;
  }

  protected openEdit(item: ItemDto | null) {
    this.editing.set(item);
    this.isEditOpen.set(true);
  }

  protected closeEdit() {
    this.isEditOpen.set(false);
    this.editing.set(null);
  }

  protected toggleComplete(item: ItemDto) {
    const completedAt = item.completed_at ? null : dateToIso(new Date());
    this.store.setCompletedLocal(item.id, completedAt);
    this.syncService.enqueue('item.complete', { completedAt, id: item.id });
  }

  /** Toggles a row tile's expanded state: Aufgaben show/hide their sub-point
   * list, every tile floors at 1.5× the collapsed min-height with the title
   * wrapped. Independent of the item's own completion state — expansion stays
   * available either way. */
  protected toggleExpanded(key: string) {
    this.expandedRows.update((keys) => {
      const next = new Set(keys);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  /** Toggles one sub-point's done flag: optimistic local update plus enqueue.
   * Fully independent of the item's own `completed_at`. */
  protected toggleSubstep(substep: SubstepDto) {
    const done = substep.done ? 0 : 1;
    this.store.upsertSubstepLocal({ ...substep, done, updated_at: dateToIso(new Date()) });
    this.syncService.enqueue('substep.upsert', {
      done,
      id: substep.id,
      itemId: substep.item_id,
      position: substep.position,
      title: substep.title,
    });
  }

  /** One-step move within the bucket: swap the item's priority with its
   * canonical neighbor locally, then enqueue the move (the server recomputes
   * adjacency at apply time). */
  protected moveTask(row: TaskRow, direction: 'up' | 'down') {
    if (direction === 'up' ? !row.canUp : !row.canDown) return;
    const bucket = this.taskBucket();
    const index = bucket.findIndex((item) => item.id === row.item.id);
    const neighbor = bucket[direction === 'up' ? index - 1 : index + 1];
    if (!neighbor) return;
    const now = dateToIso(new Date());
    this.store.upsertItemLocal({ ...row.item, priority: neighbor.priority, updated_at: now });
    this.store.upsertItemLocal({ ...neighbor, priority: row.item.priority, updated_at: now });
    this.syncService.enqueue('item.move', { direction, id: row.item.id });
  }

  protected requestDelete(item: ItemDto) {
    this.deleteTarget.set(item);
  }

  protected cancelDelete() {
    this.deleteTarget.set(null);
  }

  /** Tombstones the item row; a recurring series lives on it, so all its
   * occurrences vanish with the tombstone. */
  protected confirmDelete() {
    const item = this.deleteTarget();
    if (!item) return;
    this.store.markDeletedLocal(item.id);
    this.syncService.enqueue('item.delete', { id: item.id });
    this.deleteTarget.set(null);
  }
}
