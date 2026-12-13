export type ItemType = 'todo' | 'event';

export interface Member {
  avatar: string | null;
  color: string;
  created_at: string;
  id: string;
  name: string;
}

export interface Tag {
  color: string;
  created_at: string;
  id: string;
  name: string;
}

export interface Recurrence {
  byDom?: number;
  byDow?: number;
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
}

export interface Item {
  completed_at: string | null;
  created_at: string;
  deleted: 0 | 1;
  due_at: string | null;
  id: string;
  notes: string;
  person_id: string | null;
  recurrence: string | null;
  title: string;
  type: ItemType;
  updated_at: string;
}

export interface Substep {
  done: 0 | 1;
  id: string;
  item_id: string;
  position: number;
  title: string;
  updated_at: string;
}

export interface ItemTag {
  item_id: string;
  tag_id: string;
}

export interface Snapshot {
  items: Item[];
  itemTags: ItemTag[];
  members: Member[];
  serverTime: string;
  stateVersion: number;
  substeps: Substep[];
  tags: Tag[];
}

export type SyncOpKind =
  | 'member.upsert'
  | 'tag.upsert'
  | 'item.upsert'
  | 'item.patch'
  | 'item.delete'
  | 'item.complete'
  | 'item.tags'
  | 'substep.upsert'
  | 'substep.delete';

export interface SyncOp {
  clientTs?: string;
  kind: SyncOpKind;
  opId: string;
  payload: Record<string, unknown>;
}

export interface Occurrence {
  at: Date;
  item: Item;
}
