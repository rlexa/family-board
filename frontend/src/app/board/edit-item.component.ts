import { Component, computed, EventEmitter, inject, input, Output, signal } from "@angular/core";
import type { Item } from "../core/models.js";
import { parseRecurrence } from "../core/recurrence.js";
import { Store } from "../core/store.js";
import { SyncService } from "../core/sync.service.js";

@Component({
  selector: "fb-edit-item",
  standalone: true,
  template: `
    <div class="backdrop" (click)="cancelled.emit()">
      <form class="dialog" (ngSubmit)="save()" (click)="$event.stopPropagation()">
        <h2>{{ item() ? "Edit item" : "New item" }}</h2>

        <label>
          Title
          <input required [value]="title()" (input)="title.set($any($event.target).value)" />
        </label>

        <label>
          Type
          <select [value]="type()" (change)="type.set($any($event.target).value)">
            <option value="todo">Todo</option>
            <option value="event">Event</option>
          </select>
        </label>

        <label>
          Person
          <select [value]="personId() ?? ''" (change)="personChanged($any($event.target).value)">
            <option value="">Nobody</option>
            @for (m of store.members(); track m.id) {
              <option [value]="m.id">{{ m.name }}</option>
            }
          </select>
        </label>

        <label>
          Due date/time
          <input type="datetime-local" [value]="dueLocal()" (input)="dueLocal.set($any($event.target).value)" />
        </label>

        <label>
          Repeats
          <select [value]="freq()" (change)="freq.set($any($event.target).value)">
            <option value="">Never</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>

        <label>
          Notes
          <textarea rows="3" [value]="notes()" (input)="notes.set($any($event.target).value)"></textarea>
        </label>

        <div class="tags">
          <span>Tags:</span>
          @for (t of store.tags(); track t.id) {
            <button type="button" class="fb-chip" [class.active]="tagIds().includes(t.id)" (click)="toggleTag(t.id)">
              <span class="fb-dot" [style.background]="t.color"></span>{{ t.name }}
            </button>
          }
          @if (store.tags().length === 0) {
            <button type="button" class="fb-chip" (click)="addTag()">+ New tag</button>
          }
        </div>

        @if (item()) {
          <div class="substeps">
            <span>Sub-steps:</span>
            @for (s of substeps(); track s.id) {
              <div class="substep">
                <input type="checkbox" [checked]="!!s.done" (change)="toggleSubstep(s)" />
                <span class="done" [class.done]="!!s.done">{{ s.title }}</span>
                <button type="button" class="fb-chip" (click)="deleteSubstep(s)">×</button>
              </div>
            }
            <input
              placeholder="Add sub-step…"
              [value]="newSubstep()"
              (input)="newSubstep.set($any($event.target).value)"
              (keydown.enter)="addSubstep()"
            />
          </div>
        }

        <div class="actions">
          <button type="submit" class="fb-chip active">Save</button>
          @if (item()) {
            <button type="button" class="fb-chip" (click)="delete()">Delete</button>
          }
          <button type="button" class="fb-chip" (click)="cancelled.emit()">Cancel</button>
        </div>
      </form>
    </div>
  `,
  styleUrl: "./edit-item.component.scss",
})
export class EditItemComponent {
  readonly store = inject(Store);
  private readonly sync = inject(SyncService);

  readonly item = input<Item | null>(null);
  @Output() saved = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  readonly title = signal("");
  readonly type = signal<"todo" | "event">("todo");
  readonly personId = signal<string | null>(null);
  readonly dueLocal = signal("");
  readonly notes = signal("");
  readonly freq = signal<string>("");
  readonly tagIds = signal<string[]>([]);
  readonly newSubstep = signal("");
  readonly substeps = computed(() => {
    const id = this.item()?.id;
    return id ? (this.store.substepsForItem().get(id) ?? []) : [];
  });

  constructor() {
    const it = this.item();
    if (it) {
      this.title.set(it.title);
      this.type.set(it.type);
      this.personId.set(it.person_id);
      this.notes.set(it.notes);
      this.dueLocal.set(it.due_at ? toLocalInput(it.due_at) : "");
      const r = parseRecurrence(it.recurrence);
      this.freq.set(r?.freq ?? "");
      this.tagIds.set(this.store.tagsForItem().get(it.id) ?? []);
    }
  }

  personChanged(value: string): void {
    this.personId.set(value || null);
  }

  toggleTag(tagId: string): void {
    const cur = this.tagIds();
    this.tagIds.set(cur.includes(tagId) ? cur.filter((x) => x !== tagId) : [...cur, tagId]);
  }

  addTag(): void {
    const name = window.prompt("Tag name?");
    if (!name || !name.trim()) return;
    const tag = {
      id: crypto.randomUUID(),
      name: name.trim(),
      color: "#2f855a",
      created_at: new Date().toISOString(),
    };
    this.store.upsertTagLocal(tag);
    void this.sync.enqueue("tag.upsert", { id: tag.id, name: tag.name, color: tag.color });
    this.tagIds.update((ids) => [...ids, tag.id]);
  }

  addSubstep(): void {
    const title = this.newSubstep().trim();
    if (!title) return;
    const id = this.item()?.id;
    if (!id) return;
    const existing = this.store.substepsForItem().get(id) ?? [];
    const substep = {
      id: crypto.randomUUID(),
      item_id: id,
      title,
      done: 0 as const,
      position: existing.length,
      updated_at: new Date().toISOString(),
    };
    this.store.upsertSubstepLocal(substep);
    void this.sync.enqueue("substep.upsert", {
      id: substep.id,
      itemId: id,
      title,
      done: 0,
      position: substep.position,
    });
    this.newSubstep.set("");
  }

  toggleSubstep(substep: { id: string; item_id: string; title: string; done: 0 | 1; position: number }): void {
    const done = substep.done ? 0 : 1;
    this.store.upsertSubstepLocal({ ...substep, done, updated_at: new Date().toISOString() });
    void this.sync.enqueue("substep.upsert", {
      id: substep.id,
      itemId: substep.item_id,
      title: substep.title,
      done,
      position: substep.position,
    });
  }

  deleteSubstep(substep: { id: string }): void {
    this.store.removeSubstepLocal(substep.id);
    void this.sync.enqueue("substep.delete", { id: substep.id });
  }

  delete(): void {
    const it = this.item();
    if (!it) return;
    this.store.markDeletedLocal(it.id);
    void this.sync.enqueue("item.delete", { id: it.id });
    this.saved.emit();
  }

  save(): void {
    const title = this.title().trim();
    if (!title) return;
    const dueAt = this.dueLocal() ? new Date(this.dueLocal()).toISOString() : null;
    const recurrence = this.freq() ? JSON.stringify({ freq: this.freq(), interval: 1 }) : null;
    const id = this.item()?.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const item: Item = {
      id,
      type: this.type(),
      title,
      notes: this.notes(),
      person_id: this.personId(),
      due_at: dueAt,
      recurrence,
      completed_at: this.item()?.completed_at ?? null,
      deleted: 0,
      updated_at: now,
      created_at: this.item()?.created_at ?? now,
    };
    this.store.upsertItemLocal(item);
    this.store.setItemTagsLocal(id, this.tagIds());
    void this.sync.enqueue("item.upsert", {
      id,
      type: item.type,
      title,
      notes: item.notes,
      person_id: item.person_id,
      due_at: item.due_at,
      recurrence: item.recurrence,
      tags: this.tagIds(),
    });
    this.saved.emit();
  }
}

/** Convert an ISO timestamp to the value format datetime-local expects. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
