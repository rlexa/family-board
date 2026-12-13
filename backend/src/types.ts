export type ItemType = "todo" | "event";

export interface Member {
  id: string;
  name: string;
  color: string;
  avatar: string | null;
  created_at: string;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  created_at: string;
}

/**
 * recurrence is a JSON string: null, or
 * { "freq": "daily" | "weekly" | "monthly" | "yearly",
 *   "interval": 1, "byDow"?: 0-6, "byDom"?: 1-31 }
 */
export interface Item {
  id: string;
  type: ItemType;
  title: string;
  notes: string;
  person_id: string | null;
  due_at: string | null;
  recurrence: string | null;
  completed_at: string | null;
  deleted: 0 | 1;
  updated_at: string;
  created_at: string;
}

export interface Substep {
  id: string;
  item_id: string;
  title: string;
  done: 0 | 1;
  position: number;
  updated_at: string;
}

export interface ItemTag {
  item_id: string;
  tag_id: string;
}

export interface Snapshot {
  serverTime: string;
  stateVersion: number;
  members: Member[];
  tags: Tag[];
  items: Item[];
  substeps: Substep[];
  itemTags: ItemTag[];
}

export type SyncOpKind =
  | "member.upsert"
  | "tag.upsert"
  | "item.upsert"
  | "item.patch"
  | "item.delete"
  | "item.complete"
  | "substep.upsert"
  | "substep.delete"
  | "item.tags";

export interface SyncOp {
  opId: string;
  kind: SyncOpKind;
  payload: Record<string, unknown>;
  clientTs?: string;
}
