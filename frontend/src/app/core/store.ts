import { computed, Injectable, signal } from '@angular/core';
import type { Item, ItemTag, Member, Snapshot, Substep, Tag } from './models.js';

const MEMBER_KEY = 'fb.member';

@Injectable({ providedIn: 'root' })
export class Store {
  readonly members = signal<Member[]>([]);
  readonly tags = signal<Tag[]>([]);
  readonly items = signal<Item[]>([]);
  readonly substeps = signal<Substep[]>([]);
  readonly itemTags = signal<ItemTag[]>([]);
  readonly stateVersion = signal(0);
  readonly hydrated = signal(false);

  /** Selected person filter on the board (null = everyone). */
  readonly filterMember = signal<string | null>(null);
  /** Selected tag filter (null = no tag filter). */
  readonly filterTag = signal<string | null>(null);

  /** Who "is using" this screen — persisted per device. */
  readonly currentMember = signal<string | null>(localStorage.getItem(MEMBER_KEY));

  readonly toasts = signal<string[]>([]);

  hydrate(snapshot: Snapshot): void {
    this.members.set(snapshot.members);
    this.tags.set(snapshot.tags);
    this.items.set(snapshot.items);
    this.substeps.set(snapshot.substeps);
    this.itemTags.set(snapshot.itemTags);
    this.stateVersion.set(snapshot.stateVersion);
    this.hydrated.set(true);
  }

  setCurrentMember(id: string | null): void {
    this.currentMember.set(id);
    if (id) localStorage.setItem(MEMBER_KEY, id);
    else localStorage.removeItem(MEMBER_KEY);
  }

  /** Toast messages (id -> text), trimmed as they expire. */
  private readonly toastMessages = new Map<string, string>();

  toast(message: string): void {
    const id = crypto.randomUUID();
    this.toastMessages.set(id, message);
    this.toasts.update((list) => [...list, id]);
    setTimeout(() => {
      this.toasts.update((list) => list.filter((entry) => entry !== id));
      this.toastMessages.delete(id);
    }, 5000);
  }

  toastText(id: string): string {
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
    const map = new Map<string, Substep[]>();
    for (const substep of this.substeps()) {
      const list = map.get(substep.item_id) ?? [];
      list.push(substep);
      map.set(substep.item_id, list);
    }
    return map;
  });

  memberById(id: string | null): Member | undefined {
    return id ? this.members().find((member) => member.id === id) : undefined;
  }

  tagById(id: string): Tag | undefined {
    return this.tags().find((tag) => tag.id === id);
  }

  passesFilters(item: Item): boolean {
    if (this.filterMember() && item.person_id !== this.filterMember()) return false;
    const tag = this.filterTag();
    if (tag) {
      const ids = this.tagsForItem().get(item.id) ?? [];
      if (!ids.includes(tag)) return false;
    }
    return true;
  }

  // ---- local optimistic mutations (paired with sync queue enqueues) ----

  upsertItemLocal(item: Item): void {
    this.items.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === item.id);
      if (idx === -1) return [...list, item];
      const copy = [...list];
      copy[idx] = item;
      return copy;
    });
  }

  markDeletedLocal(id: string): void {
    this.items.update((list) =>
      list.map((item) => (item.id === id ? { ...item, deleted: 1, updated_at: new Date().toISOString() } : item)),
    );
  }

  setCompletedLocal(id: string, completedAt: string | null): void {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, completed_at: completedAt, updated_at: new Date().toISOString() } : item,
      ),
    );
  }

  upsertSubstepLocal(substep: Substep): void {
    this.substeps.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === substep.id);
      if (idx === -1) return [...list, substep];
      const copy = [...list];
      copy[idx] = substep;
      return copy;
    });
  }

  removeSubstepLocal(id: string): void {
    this.substeps.update((list) => list.filter((substep) => substep.id !== id));
  }

  setItemTagsLocal(itemId: string, tagIds: string[]): void {
    this.itemTags.update((list) => [
      ...list.filter((link) => link.item_id !== itemId),
      ...tagIds.map((tag_id) => ({ item_id: itemId, tag_id })),
    ]);
  }

  upsertMemberLocal(member: Member): void {
    this.members.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === member.id);
      if (idx === -1) return [...list, member];
      const copy = [...list];
      copy[idx] = member;
      return copy;
    });
  }

  upsertTagLocal(tag: Tag): void {
    this.tags.update((list) => {
      const idx = list.findIndex((candidate) => candidate.id === tag.id);
      if (idx === -1) return [...list, tag];
      const copy = [...list];
      copy[idx] = tag;
      return copy;
    });
  }
}
