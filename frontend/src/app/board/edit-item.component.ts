import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import { translations } from '../../loca/index.js';
import { parseRecurrence } from '../core/recurrence.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { WindowService } from '../shared/service/window/window.service.js';

@Component({
  selector: 'fb-edit-item',
  templateUrl: './edit-item.component.html',
  styleUrl: './edit-item.component.scss',
  imports: [FormsModule],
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
  protected readonly freq = signal<string>('');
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
    const name = this.windowService.prompt(translations.edit.promptTagName);
    if (!name || !name.trim()) return;
    const tag = {
      color: '#2f855a',
      created_at: new Date().toISOString(),
      id: crypto.randomUUID(),
      name: name.trim(),
    };
    this.store.upsertTagLocal(tag);
    void this.syncService.enqueue('tag.upsert', { color: tag.color, id: tag.id, name: tag.name });
    this.tagIds.update((ids) => [...ids, tag.id]);
  }

  protected addSubstep() {
    const title = this.newSubstep().trim();
    if (!title) return;
    const id = this.item()?.id;
    if (!id) return;
    const existing = this.store.substepsForItem().get(id) ?? [];
    const substep = {
      done: 0 as const,
      id: crypto.randomUUID(),
      item_id: id,
      position: existing.length,
      title,
      updated_at: new Date().toISOString(),
    };
    this.store.upsertSubstepLocal(substep);
    void this.syncService.enqueue('substep.upsert', {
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
    this.store.upsertSubstepLocal({ ...substep, done, updated_at: new Date().toISOString() });
    void this.syncService.enqueue('substep.upsert', {
      done,
      id: substep.id,
      itemId: substep.item_id,
      position: substep.position,
      title: substep.title,
    });
  }

  protected deleteSubstep(substep: { id: string }) {
    this.store.removeSubstepLocal(substep.id);
    void this.syncService.enqueue('substep.delete', { id: substep.id });
  }

  protected delete() {
    const it = this.item();
    if (!it) return;
    this.store.markDeletedLocal(it.id);
    void this.syncService.enqueue('item.delete', { id: it.id });
    this.saved.emit();
  }

  protected save() {
    const title = this.title().trim();
    if (!title) return;
    const dueAt = this.dueLocal() ? new Date(this.dueLocal()).toISOString() : null;
    const recurrence = this.freq() ? JSON.stringify({ freq: this.freq(), interval: 1 }) : null;
    const id = this.item()?.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const item: ItemDto = {
      completed_at: this.item()?.completed_at ?? null,
      created_at: this.item()?.created_at ?? now,
      deleted: 0,
      due_at: dueAt,
      id,
      notes: this.notes(),
      person_id: this.personId(),
      recurrence,
      title,
      type: this.type(),
      updated_at: now,
    };
    this.store.upsertItemLocal(item);
    this.store.setItemTagsLocal(id, this.tagIds());
    void this.syncService.enqueue('item.upsert', {
      due_at: item.due_at,
      id,
      notes: item.notes,
      person_id: item.person_id,
      recurrence: item.recurrence,
      tags: this.tagIds(),
      title,
      type: item.type,
    });
    this.saved.emit();
  }
}

/** Convert an ISO timestamp to the value format datetime-local expects. */
function toLocalInput(iso: string) {
  const date = new Date(iso);
  const pad = (num: number) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
