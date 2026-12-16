import { computed, Injectable, signal } from '@angular/core';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { ItemTagDto } from 'generated-sources/family-board/models/item-tag-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import type { SnapshotDto } from 'generated-sources/family-board/models/snapshot-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import type { TagDto } from 'generated-sources/family-board/models/tag-dto';

const memberKey = 'fb.member';

@Injectable({ providedIn: 'root' })
export class Store {
  readonly members = signal<MemberDto[]>([]);
  readonly tags = signal<TagDto[]>([]);
  readonly items = signal<ItemDto[]>([]);
  readonly substeps = signal<SubstepDto[]>([]);
  readonly itemTags = signal<ItemTagDto[]>([]);
  readonly stateVersion = signal(0);
  readonly hydrated = signal(false);

  /** Selected person filter on the board (null = everyone). */
  readonly filterMember = signal<string | null>(null);
  /** Selected tag filter (null = no tag filter). */
  readonly filterTag = signal<string | null>(null);

  /** Who "is using" this screen — persisted per device. */
  readonly currentMember = signal<string | null>(localStorage.getItem(memberKey));

  readonly toasts = signal<string[]>([]);

  hydrate(snapshot: SnapshotDto) {
    this.members.set(snapshot.members);
    this.tags.set(snapshot.tags);
    this.items.set(snapshot.items);
    this.substeps.set(snapshot.substeps);
    this.itemTags.set(snapshot.itemTags);
    this.stateVersion.set(snapshot.stateVersion);
    this.hydrated.set(true);
  }

  setCurrentMember(id: string | null) {
    this.currentMember.set(id);
    if (id) localStorage.setItem(memberKey, id);
    else localStorage.removeItem(memberKey);
  }

  /** Toast messages (id -> text), trimmed as they expire. */
  private readonly toastMessages = new Map<string, string>();

  toast(message: string) {
    const id = crypto.randomUUID();
    this.toastMessages.set(id, message);
    this.toasts.update((list) => [...list, id]);
    setTimeout(() => {
      this.toasts.update((list) => list.filter((entry) => entry !== id));
      this.toastMessages.delete(id);
    }, 5000);
  }

  toastText(id: string) {
    return this.toastMessages.get(id) ?? '';
  }

  // ---- selectors ----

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

  memberById(id: string | null) {
    return id ? this.members().find((member) => member.id === id) : undefined;
  }

  tagById(id: string) {
    return this.tags().find((tag) => tag.id === id);
  }

  passesFilters(item: ItemDto) {
    if (this.filterMember() && item.person_id !== this.filterMember()) return false;
    const tag = this.filterTag();
    if (tag) {
      const ids = this.tagsForItem().get(item.id) ?? [];
      if (!ids.includes(tag)) return false;
    }
    return true;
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
      list.map((item) => (item.id === id ? { ...item, deleted: 1, updated_at: new Date().toISOString() } : item)),
    );
  }

  setCompletedLocal(id: string, completedAt: string | null) {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, completed_at: completedAt, updated_at: new Date().toISOString() } : item,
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
