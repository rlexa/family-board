import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { RecurrenceDto } from 'generated-sources/family-board/models/recurrence-dto';
import { translations } from '../../loca/index.js';
import { parseRecurrence, serializeRecurrence } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { arrayJoin } from '../shared/array/index.js';
import { asDateNonNull, asIso, dateToIso, dateToLocalDatePart, dateToLocalHhMmPart } from '../shared/date/index.js';
import { FbTypewriterDirective } from '../shared/directive/typewriter/typewriter.directive.js';
import { compose } from '../shared/fp/index.js';
import { WindowService } from '../shared/service/window/window.service.js';
import { strNonNull, strTrim } from '../shared/str/index.js';
import { uuid } from '../shared/uuid.js';

const asTrimmedString = compose(strTrim, strNonNull);

const asLocalDateTimeParts = (date: Date): readonly string[] => [dateToLocalDatePart(date), dateToLocalHhMmPart(date)];

/** Convert an ISO timestamp to the value format datetime-local expects. */
const toLocalInput = compose(arrayJoin('T'), asLocalDateTimeParts, asDateNonNull);

@Component({
  selector: 'fb-edit-item',
  templateUrl: './edit-item.component.html',
  styleUrl: './edit-item.component.scss',
  imports: [FbTypewriterDirective, FormsModule],
})
export class EditItemComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);
  private readonly windowService = inject(WindowService);

  readonly item = input<ItemDto | null>(null);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  protected readonly labels = translations.edit;
  protected readonly title = signal('');
  protected readonly type = signal<'todo' | 'event'>('todo');
  protected readonly personId = signal<string | null>(null);
  protected readonly dueLocal = signal('');
  protected readonly notes = signal('');
  protected readonly freq = signal<RecurrenceDto['freq'] | ''>('');
  protected readonly tagIds = signal<string[]>([]);
  protected readonly newSubstep = signal('');
  protected readonly members = this.store.members;
  protected readonly tags = this.store.tags;

  protected readonly substeps = computed(() => {
    const id = this.item()?.id;
    return id ? (this.store.substepsForItem().get(id) ?? []) : [];
  });

  /** Store tags paired with their selected state — membership lookups stay out of the template. */
  protected readonly tagChoices = computed(() =>
    this.store
      .tags()
      .map((tag) => ({ active: this.tagIds().includes(tag.id), color: tag.color, id: tag.id, name: tag.name })),
  );

  /** Type invariant: a Termin carries a due date, an Aufgabe never does —
   * the due/recurrence fields only render for events. */
  protected readonly isEvent = computed(() => this.type() === 'event');

  constructor() {
    const it = this.item();
    if (it) {
      this.title.set(it.title);
      this.type.set(it.type);
      this.personId.set(it.person_id);
      this.notes.set(it.notes);
      this.dueLocal.set(it.due_at ? toLocalInput(it.due_at) : '');
      const recurrence = parseRecurrence(it.recurrence);
      this.freq.set(recurrence?.freq ?? '');
      this.tagIds.set(this.store.tagsForItem().get(it.id) ?? []);
    }
  }

  protected personChanged = (value: string) => this.personId.set(value || null);

  protected toggleTag(tagId: string) {
    const cur = this.tagIds();
    this.tagIds.set(cur.includes(tagId) ? cur.filter((id) => id !== tagId) : [...cur, tagId]);
  }

  protected addTag() {
    const name = asTrimmedString(this.windowService.prompt(translations.edit.promptTagName));
    if (!name) return;
    const tag = {
      color: '#2f855a',
      created_at: dateToIso(new Date()),
      id: uuid(),
      name,
    };
    this.store.upsertTagLocal(tag);
    this.syncService.enqueue('tag.upsert', { color: tag.color, id: tag.id, name: tag.name });
    this.tagIds.update((ids) => [...ids, tag.id]);
  }

  protected addSubstep() {
    const title = strTrim(this.newSubstep());
    if (!title) return;
    const id = this.item()?.id;
    if (!id) return;
    const existing = this.store.substepsForItem().get(id) ?? [];
    const substep = {
      done: 0 as const,
      id: uuid(),
      item_id: id,
      position: existing.length,
      title,
      updated_at: dateToIso(new Date()),
    };
    this.store.upsertSubstepLocal(substep);
    this.syncService.enqueue('substep.upsert', {
      done: 0,
      id: substep.id,
      itemId: id,
      position: substep.position,
      title,
    });
    this.newSubstep.set('');
  }

  protected toggleSubstep(substep: { done: 0 | 1; id: string; item_id: string; position: number; title: string }) {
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

  protected deleteSubstep(substep: { id: string }) {
    this.store.removeSubstepLocal(substep.id);
    this.syncService.enqueue('substep.delete', { id: substep.id });
  }

  protected delete() {
    const it = this.item();
    if (!it) return;
    this.store.markDeletedLocal(it.id);
    this.syncService.enqueue('item.delete', { id: it.id });
    this.saved.emit();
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
    this.store.setItemTagsLocal(id, this.tagIds());
    this.syncService.enqueue('item.upsert', {
      due_at: item.due_at,
      id,
      notes: item.notes,
      person_id: item.person_id,
      // New items only: edits omit priority so the server keeps the current
      // bucket slot even if another device moved the item meanwhile.
      ...(this.item() ? {} : { priority: item.priority }),
      recurrence: item.recurrence,
      tags: this.tagIds(),
      title,
      type: item.type,
    });
    this.saved.emit();
  }
}
