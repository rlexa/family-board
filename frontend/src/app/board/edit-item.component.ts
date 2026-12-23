import { Component, computed, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { RecurrenceDto } from 'generated-sources/family-board/models/recurrence-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import { translations } from '../../loca/index.js';
import { parseRecurrence, serializeRecurrence } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { arrayFind, arrayJoin } from '../shared/array/index.js';
import { asDateNonNull, asIso, dateToIso, dateToLocalDatePart, dateToLocalHhMmPart } from '../shared/date/index.js';
import { FbTypewriterDirective } from '../shared/directive/typewriter/typewriter.directive.js';
import { compose } from '../shared/fp/index.js';
import { strTrim } from '../shared/str/index.js';
import { uuid } from '../shared/uuid.js';

const asLocalDateTimeParts = (date: Date): readonly string[] => [dateToLocalDatePart(date), dateToLocalHhMmPart(date)];

/** Convert an ISO timestamp to the value format datetime-local expects. */
const toLocalInput = compose(arrayJoin('T'), asLocalDateTimeParts, asDateNonNull);

/** Sub-point drafted in the create dialog — no item row exists yet, so the
 * substep rides along with the item on save. */
interface DraftSubstep {
  done: 0 | 1;
  id: string;
  title: string;
}

@Component({
  selector: 'fb-edit-item',
  templateUrl: './edit-item.component.html',
  styleUrl: './edit-item.component.scss',
  imports: [FbTypewriterDirective, FormsModule],
})
export class EditItemComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);

  readonly item = input<ItemDto | null>(null);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');

  protected readonly labels = translations.edit;
  protected readonly title = signal('');
  protected readonly type = signal<'todo' | 'event'>('todo');
  protected readonly personId = signal<string | null>(null);
  protected readonly dueLocal = signal('');
  protected readonly notes = signal('');
  protected readonly freq = signal<RecurrenceDto['freq'] | ''>('');
  protected readonly newSubstep = signal('');
  protected readonly members = this.store.members;

  /** Sub-points drafted in the create dialog (edit mode reads the store). */
  protected readonly draftSubsteps = signal<DraftSubstep[]>([]);

  /** The substep rows the dialog renders: store rows in edit mode, drafts
   * while creating. */
  protected readonly substeps = computed(() => {
    const it = this.item();
    return it ? (this.store.substepsForItem().get(it.id) ?? []) : this.draftSubsteps();
  });

  /** Type invariant: a Termin carries a due date, an Aufgabe never does —
   * the due/recurrence fields only render for events. */
  protected readonly isEvent = computed(() => this.type() === 'event');

  constructor() {
    // Signal inputs are assigned after the constructor runs, so pre-fill must
    // react to `item()` instead of reading it once here — otherwise edit mode
    // would silently keep the create-mode defaults (type 'todo', empty due).
    effect(() => {
      const it = this.item();
      if (!it) return;
      this.title.set(it.title);
      this.type.set(it.type);
      this.personId.set(it.person_id);
      this.notes.set(it.notes);
      this.dueLocal.set(it.due_at ? toLocalInput(it.due_at) : '');
      const recurrence = parseRecurrence(it.recurrence);
      this.freq.set(recurrence?.freq ?? '');
    });
    // The dialog mounts when it opens, so focusing the title input once in
    // create mode happens on the first render — edit mode keeps its defaults.
    effect(() => {
      if (this.item()) return;
      this.titleInput()?.nativeElement.focus();
    });
  }

  protected personChanged = (value: string) => this.personId.set(value || null);

  protected addSubstep() {
    const title = strTrim(this.newSubstep());
    if (!title) return;
    const it = this.item();
    if (it) {
      const existing = this.store.substepsForItem().get(it.id) ?? [];
      const substep: SubstepDto = {
        done: 0,
        id: uuid(),
        item_id: it.id,
        position: existing.length,
        title,
        updated_at: dateToIso(new Date()),
      };
      this.store.upsertSubstepLocal(substep);
      this.syncService.enqueue('substep.upsert', {
        done: 0,
        id: substep.id,
        itemId: it.id,
        position: substep.position,
        title,
      });
    } else {
      this.draftSubsteps.update((list) => [...list, { done: 0, id: uuid(), title }]);
    }
    this.newSubstep.set('');
  }

  protected toggleSubstep(substep: { done: 0 | 1; id: string; title: string }) {
    const done = substep.done ? 0 : 1;
    const it = this.item();
    if (it) {
      const stored = arrayFind((row: SubstepDto) => row.id === substep.id)(
        this.store.substepsForItem().get(it.id) ?? [],
      );
      if (!stored) return;
      this.store.upsertSubstepLocal({ ...stored, done, updated_at: dateToIso(new Date()) });
      this.syncService.enqueue('substep.upsert', {
        done,
        id: stored.id,
        itemId: stored.item_id,
        position: stored.position,
        title: stored.title,
      });
      return;
    }
    this.draftSubsteps.update((list) => list.map((draft) => (draft.id === substep.id ? { ...draft, done } : draft)));
  }

  protected deleteSubstep(substep: { id: string }) {
    if (this.item()) {
      this.store.removeSubstepLocal(substep.id);
      this.syncService.enqueue('substep.delete', { id: substep.id });
      return;
    }
    this.draftSubsteps.update((list) => list.filter((draft) => draft.id !== substep.id));
  }

  protected save() {
    const title = strTrim(this.title());
    if (!title) return;
    const isEvent = this.type() === 'event';
    // Type invariant enforced at save time: a Termin must carry a due date.
    // FormsModule puts `novalidate` on the form, so the native `required`
    // attribute never blocks submit — guard here instead (race-free, reads
    // the signal rather than the DOM).
    if (isEvent && !this.dueLocal()) return;
    // Tasks never carry a date or recurrence, even if fields were filled
    // before a type switch.
    const dueAt = isEvent ? asIso(this.dueLocal()) : null;
    const recurrence = isEvent ? serializeRecurrence(this.freq() || null) : null;
    const id = this.item()?.id ?? uuid();
    const now = dateToIso(new Date());

    const item: ItemDto = {
      completed_at: this.item()?.completed_at ?? null,
      created_at: this.item()?.created_at ?? now,
      deleted: 0,
      due_at: dueAt,
      id,
      notes: this.notes(),
      person_id: this.personId(),
      priority: this.item()?.priority ?? this.store.nextPriority(),
      recurrence,
      title,
      type: this.type(),
      updated_at: now,
    };
    this.store.upsertItemLocal(item);
    this.syncService.enqueue('item.upsert', {
      due_at: item.due_at,
      id,
      notes: item.notes,
      person_id: item.person_id,
      // New items only: edits omit priority so the server keeps the current
      // bucket slot even if another device moved the item meanwhile.
      ...(this.item() ? {} : { priority: item.priority }),
      recurrence: item.recurrence,
      title,
      type: item.type,
    });
    // New items only: sub-points drafted in the dialog ride along after the
    // item row exists — the server needs the item before the substeps.
    if (!this.item()) {
      this.draftSubsteps().forEach((draft, position) => {
        this.store.upsertSubstepLocal({
          done: draft.done,
          id: draft.id,
          item_id: id,
          position,
          title: draft.title,
          updated_at: now,
        });
        this.syncService.enqueue('substep.upsert', {
          done: draft.done,
          id: draft.id,
          itemId: id,
          position,
          title: draft.title,
        });
      });
    }
    this.saved.emit();
  }
}
