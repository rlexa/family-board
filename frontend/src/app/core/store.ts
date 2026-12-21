import { computed, Service, signal } from '@angular/core';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import type { SnapshotDto } from 'generated-sources/family-board/models/snapshot-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import { arrayFind } from '../shared/array/index.js';
import { dateToIso } from '../shared/date/index.js';
import { uuid } from '../shared/uuid.js';

@Service()
export class Store {
  /** Toast messages (id -> text), trimmed as they expire. */
  private readonly toastMessages = new Map<string, string>();

  readonly members = signal<MemberDto[]>([]);
  readonly items = signal<ItemDto[]>([]);
  readonly substeps = signal<SubstepDto[]>([]);

  /** Selected person filter on the board (null = everyone). */
  readonly filterMember = signal<string | null>(null);

  readonly toasts = signal<string[]>([]);

  readonly activeItems = computed(() => this.items().filter((item) => !item.deleted));

  readonly substepsForItem = computed(() => {
    const map = new Map<string, SubstepDto[]>();
    for (const substep of this.substeps()) {
      const list = map.get(substep.item_id) ?? [];
      list.push(substep);
      map.set(substep.item_id, list);
    }
    return map;
  });

  hydrate(snapshot: SnapshotDto) {
    this.members.set(snapshot.members);
    this.items.set(snapshot.items);
    this.substeps.set(snapshot.substeps);
  }

  toast(message: string) {
    const id = uuid();
    this.toastMessages.set(id, message);
    this.toasts.update((list) => [...list, id]);
    setTimeout(() => {
      this.toasts.update((list) => list.filter((entry) => entry !== id));
      this.toastMessages.delete(id);
    }, 5000);
  }

  toastText = (id: string) => this.toastMessages.get(id) ?? '';

  memberById = (id: string | null) =>
    id ? arrayFind((member: MemberDto) => member.id === id)(this.members()) : undefined;

  passesFilters(item: ItemDto) {
    if (this.filterMember() && item.person_id !== this.filterMember()) return false;
    return true;
  }

  /** Bucket membership, mirroring the server's BUCKET_CONDITION: live todos
   * and legacy undated events — the Aufgaben column. */
  isAufgabe(item: ItemDto) {
    return !item.deleted && (item.type === 'todo' || item.due_at === null);
  }

  /** Bottom slot for a new bucket item: one past the highest live bucket
   * priority (0 when empty) — identical to the server's nextBucketPriority(),
   * so both sides agree without coordination. */
  nextPriority() {
    const priorities = this.items()
      .filter((item) => this.isAufgabe(item))
      .map((item) => item.priority);
    return priorities.length === 0 ? 0 : Math.max(...priorities) + 1;
  }

  // ---- local optimistic mutations (paired with sync queue enqueues) ----

  upsertItemLocal(item: ItemDto) {
    this.items.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === item.id);
      if (idx === -1) return [...list, item];
      const copy = [...list];
      copy[idx] = item;
      return copy;
    });
  }

  markDeletedLocal(id: string) {
    this.items.update((list) =>
      list.map((item) => (item.id === id ? { ...item, deleted: 1, updated_at: dateToIso(new Date()) } : item)),
    );
  }

  setCompletedLocal(id: string, completedAt: string | null) {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, completed_at: completedAt, updated_at: dateToIso(new Date()) } : item,
      ),
    );
  }

  upsertSubstepLocal(substep: SubstepDto) {
    this.substeps.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === substep.id);
      if (idx === -1) return [...list, substep];
      const copy = [...list];
      copy[idx] = substep;
      return copy;
    });
  }

  removeSubstepLocal(id: string) {
    this.substeps.update((list) => list.filter((substep) => substep.id !== id));
  }

  upsertMemberLocal(member: MemberDto) {
    this.members.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === member.id);
      if (idx === -1) return [...list, member];
      const copy = [...list];
      copy[idx] = member;
      return copy;
    });
  }

  removeMemberLocal(id: string) {
    // Mirror the server cascade: hard-delete the member and every item they
    // own (with their substeps). Unassigned items are untouched.
    const ownedIds = new Set(
      this.items()
        .filter((item) => item.person_id === id)
        .map((item) => item.id),
    );
    this.members.update((list) => list.filter((member) => member.id !== id));
    this.items.update((list) => list.filter((item) => item.person_id !== id));
    if (ownedIds.size > 0) {
      this.substeps.update((list) => list.filter((substep) => !ownedIds.has(substep.item_id)));
    }
  }
}
