import { defineConfig } from 'vitest/config';

// Nur zum Aktualisieren von Snapshots. Wird von script/test-file.js (--update) über
// `ng test <projekt> --runner-config=vitest.update.config.ts` eingebunden.
// fsModuleCache: false, weil Vitest Tests sonst auf Basis eines veralteten
// Angular-Caches baut und dadurch alte Ergebnisse liefert.
export default defineConfig({ test: { update: true, fsModuleCache: false } });
