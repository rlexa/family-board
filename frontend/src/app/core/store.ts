import { computed, Service, signal } from '@angular/core';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { ItemTagDto } from 'generated-sources/family-board/models/item-tag-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import type { SnapshotDto } from 'generated-sources/family-board/models/snapshot-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import type { TagDto } from 'generated-sources/family-board/models/tag-dto';
import { arrayFind, arrayIncludes } from '../shared/array/index.js';
import { dateToIso } from '../shared/date/index.js';
import { uuid } from '../shared/uuid.js';

@Service()
export class Store {
  /** Toast messages (id -> text), trimmed as they expire. */
  private readonly toastMessages = new Map<string, string>();

  readonly members = signal<MemberDto[]>([]);
  readonly tags = signal<TagDto[]>([]);
  readonly items = signal<ItemDto[]>([]);
  readonly substeps = signal<SubstepDto[]>([]);
  readonly itemTags = signal<ItemTagDto[]>([]);

  /** Selected person filter on the board (null = everyone). */
  readonly filterMember = signal<string | null>(null);
  /** Selected tag filter (null = no tag filter). */
  readonly filterTag = signal<string | null>(null);

  readonly toasts = signal<string[]>([]);

  readonly activeItems = computed(() => this.items().filter((item) => !item.deleted));

  readonly tagsForItem = computed(() => {
    const map = new Map<string, string[]>();
    for (const link of this.itemTags()) {
      const list = map.get(link.item_id) ?? [];
      list.push(link.tag_id);
      map.set(link.item_id, list);
    }
    return map;
  });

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
    this.tags.set(snapshot.tags);
    this.items.set(snapshot.items);
    this.substeps.set(snapshot.substeps);
    this.itemTags.set(snapshot.itemTags);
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

  tagById = (id: string) => arrayFind((tag: TagDto) => tag.id === id)(this.tags());

  passesFilters(item: ItemDto) {
    if (this.filterMember() && item.person_id !== this.filterMember()) return false;
    const tag = this.filterTag();
    if (tag) {
      const ids = this.tagsForItem().get(item.id) ?? [];
      if (!arrayIncludes(tag)(ids)) return false;
    }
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

  setItemTagsLocal(itemId: string, tagIds: string[]) {
    this.itemTags.update((list) => [
      ...list.filter((link) => link.item_id !== itemId),
      ...tagIds.map((tag_id) => ({ item_id: itemId, tag_id })),
    ]);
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
    // own (with their substeps and tag links). Unassigned items are untouched.
    const ownedIds = new Set(
      this.items()
        .filter((item) => item.person_id === id)
        .map((item) => item.id),
    );
    this.members.update((list) => list.filter((member) => member.id !== id));
    this.items.update((list) => list.filter((item) => item.person_id !== id));
    if (ownedIds.size > 0) {
      this.substeps.update((list) => list.filter((substep) => !ownedIds.has(substep.item_id)));
      this.itemTags.update((list) => list.filter((link) => !ownedIds.has(link.item_id)));
    }
  }

  upsertTagLocal(tag: TagDto) {
    this.tags.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === tag.id);
      if (idx === -1) return [...list, tag];
      const copy = [...list];
      copy[idx] = tag;
      return copy;
    });
  }
}
