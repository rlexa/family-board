import { EventEmitter } from "node:events";

/**
 * Tiny in-process event hub. Routes call broadcastChanged() after any
 * mutation; the /api/events SSE route fans these out to connected clients.
 */
const bus = new EventEmitter();

export type ServerEvent = "changed" | "hello";

export function broadcastChanged(detail: Record<string, unknown> = {}): void {
  bus.emit("changed", detail);
}

export function onChanged(handler: (detail: Record<string, unknown>) => void): () => void {
  bus.on("changed", handler);
  return () => bus.off("changed", handler);
}
