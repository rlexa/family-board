import { ngMocks } from 'ng-mocks';
import { htmlComment } from './snapshot-serializers/html-comment.js';
import { ngSnapshot } from './snapshot-serializers/ng-snapshot.js';
import { noNgAttributes } from './snapshot-serializers/no-ng-attributes.js';

ngMocks.autoSpy('vitest');

// Serializer: addSnapshotSerializer stellt voran (zuletzt registrierter gewinnt), Jest bevorzugt den ersten
// Eintrag von `snapshotSerializers` – daher die umgekehrte Reihenfolge
expect.addSnapshotSerializer(htmlComment);
expect.addSnapshotSerializer(ngSnapshot);
expect.addSnapshotSerializer(noNgAttributes);
