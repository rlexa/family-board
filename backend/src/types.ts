// Named aliases over the generated contract types (src/generated/schema.d.ts,
// produced by `npm run openapi` from openapi.yaml). Never edit the generated
// file; edit the contract instead. See docs/API.md / AGENTS.md.
import type { components } from "./generated/schema.js";

/** ISO 8601 UTC timestamp. */
export type Timestamp = components["schemas"]["Timestamp"];

export type ItemType = components["schemas"]["ItemType"];

export type MemberDto = components["schemas"]["MemberDto"];
export type TagDto = components["schemas"]["TagDto"];

/**
 * recurrence is a JSON string: null, or
 * { "freq": "daily" | "weekly" | "monthly" | "yearly",
 *   "interval": 1, "byDow"?: 0-6, "byDom"?: 1-31 }
 * (contract schema: RecurrenceDto)
 */
export type ItemDto = components["schemas"]["ItemDto"];
export type SubstepDto = components["schemas"]["SubstepDto"];
export type ItemTagDto = components["schemas"]["ItemTagDto"];
export type SnapshotDto = components["schemas"]["SnapshotDto"];
export type SyncOpKind = components["schemas"]["SyncOpKind"];
export type SyncOpDto = components["schemas"]["SyncOpDto"];

// ---- test surface (src/generated/test-schema.d.ts, from openapi.test.yaml) ----
import type { components as testComponents } from "./generated/test-schema.js";

export type SeedMemberDto = testComponents["schemas"]["SeedMemberDto"];
export type SeedTagDto = testComponents["schemas"]["SeedTagDto"];
export type SeedItemDto = testComponents["schemas"]["SeedItemDto"];
export type SeedSubstepDto = testComponents["schemas"]["SeedSubstepDto"];
export type SeedItemTagDto = testComponents["schemas"]["SeedItemTagDto"];
export type SeedRequestDto = testComponents["schemas"]["SeedRequestDto"];
export type SeedResponseDto = testComponents["schemas"]["SeedResponseDto"];