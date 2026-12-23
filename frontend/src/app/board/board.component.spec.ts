import { computed, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import {
  expectInstanceInputsToStrictEqual,
  MockedComponentFixtureWithSignalInputs,
  mockRenderWithSignalInputs,
} from '../unit-test-util/index.js';
import { BoardComponent } from './board.component.js';
import { EditItemComponent } from './edit-item.component.js';

describe('BoardComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<BoardComponent>;

  vitest.useFakeTimers({ now: new Date('2000-01-01T12:00:00.000') });

  /** One-off event due at the pinned noon, so the today stack renders one row. */
  const item = {
    completed_at: null,
    created_at: '2000-01-01T00:00:00.000Z',
    deleted: 0,
    due_at: '2000-01-01T12:00:00.000Z',
    id: 'i1',
    notes: '',
    person_id: null,
    priority: 0,
    recurrence: null,
    title: 'nam1',
    type: 'event',
    updated_at: '2000-01-01T00:00:00.000Z',
  } satisfies ItemDto;

  /** Bucket membership, mirroring the server predicate. */
  const isAufgabe = (row: ItemDto) => !row.deleted && (row.type === 'todo' || row.due_at === null);

  beforeEach(async () => {
    await MockBuilder(BoardComponent)
      .mock(Store, {
        activeItems: computed(() => [item]),
        filterMember: signal<string | null>(null),
        isAufgabe,
        items: signal([item]),
        memberById: () => undefined,
        members: signal([]),
        nextPriority: () => 1,
        passesFilters: () => true,
        substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
      })
      .mock(SyncService);

    fixture = mockRenderWithSignalInputs(BoardComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  describe(`type split `, () => {
    /** Renders one item and returns the column container by class. */
    const renderWith = async (one: ItemDto) => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [one]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([one]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
    };

    it(`dated events land in the today stack, not Aufgaben`, async () => {
      await renderWith(item);
      expect(fixture.debugElement.query(By.css('.col-today .occ'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ'))).toBeNull();
    });

    it(`undated todos land in Aufgaben with a check button`, async () => {
      await renderWith({ ...item, due_at: null, type: 'todo' });
      expect(fixture.debugElement.query(By.css('.col-tasks .occ'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ-check'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.col-today .occ'))).toBeNull();
    });

    it(`dated todos still land in Aufgaben (type wins over date)`, async () => {
      await renderWith({ ...item, type: 'todo' });
      expect(fixture.debugElement.query(By.css('.col-tasks .occ'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.col-today .occ'))).toBeNull();
    });
  });

  describe(`empty Termine column `, () => {
    it(`shows one hint when today and upcoming are both empty`, async () => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => []),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
      expect(fixture.debugElement.queryAll(By.css('.col-terms .empty'))).toHaveLength(1);
      expect(fixture.debugElement.query(By.css('.col-terms .empty')).nativeElement.textContent).toBe('Nichts geplant.');
    });

    it(`shows no hint when only the upcoming stack is empty`, async () => {
      // The pinned item lands in the today stack; upcoming is empty.
      expect(fixture.debugElement.query(By.css('.col-terms .empty'))).toBeNull();
    });
  });

  describe(`member avatar `, () => {
    const assignedItem = { ...item, person_id: 'm1' };
    const member = {
      avatar: 'alex-face',
      color: '#abcdef',
      created_at: '2000-01-01T00:00:00.000Z',
      id: 'm1',
      name: 'nam1',
    } satisfies MemberDto;

    beforeEach(async () => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [assignedItem]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([assignedItem]),
          memberById: () => member,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);

      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
    });

    it(`shows the avatar glyph instead of the color dot`, () => {
      expect(fixture.debugElement.query(By.css('.occ-avatar'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.fb-dot'))).toBeNull();
    });
  });

  describe(`move Aufgabe `, () => {
    /** Two undated todos with distinct priorities: p0 first, p1 second.
     * Titles are alphabetical-reversed on purpose — priority order must win. */
    const todoA = { ...item, due_at: null, id: 'a', priority: 0, title: 'zzz', type: 'todo' } satisfies ItemDto;
    const todoB = { ...item, due_at: null, id: 'b', priority: 1, title: 'aaa', type: 'todo' } satisfies ItemDto;

    const renderTwo = async () => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [todoA, todoB]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([todoA, todoB]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 2,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
    };

    it(`renders buckets in priority order, not alphabetically`, async () => {
      await renderTwo();
      const rows = fixture.debugElement.queryAll(By.css('.col-tasks .occ .title'));
      expect(rows.map((row) => row.nativeElement.textContent)).toEqual(['zzz', 'aaa']);
    });

    it(`edge rows disable the outward chevron`, async () => {
      await renderTwo();
      const buttons = (testId: string) => fixture.debugElement.queryAll(By.css(`button[data-testId="${testId}"]`));
      expect(buttons('occ-button-up')[0].nativeElement.disabled).toBe(true);
      expect(buttons('occ-button-up')[1].nativeElement.disabled).toBe(false);
      expect(buttons('occ-button-down')[0].nativeElement.disabled).toBe(false);
      expect(buttons('occ-button-down')[1].nativeElement.disabled).toBe(true);
    });

    it(`swap locally and enqueue item.move on click`, async () => {
      await renderTwo();
      // Row b (priority 1) moves up: priorities swap with row a, move enqueued.
      fixture.debugElement.queryAll(By.css('button[data-testId="occ-button-up"]'))[1].triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertItemLocal).toHaveBeenCalledWith(
        expect.objectContaining({ ...todoB, priority: 0, updated_at: expect.any(String) }),
      );
      expect(ngMocks.findInstance(Store).upsertItemLocal).toHaveBeenCalledWith(
        expect.objectContaining({ ...todoA, priority: 1, updated_at: expect.any(String) }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('item.move', {
        direction: 'up',
        id: 'b',
      });
    });

    it(`no-op move at a bucket edge is ignored`, async () => {
      await renderTwo();
      // Row a's up button is disabled — the guard must swallow the click.
      fixture.debugElement.queryAll(By.css('button[data-testId="occ-button-up"]'))[0].triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertItemLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`hides chevrons while a member filter is active`, async () => {
      await renderTwo();
      ngMocks.findInstance(Store).filterMember.set('m1');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ-move'))).toBeNull();
    });
  });

  describe(`substeps `, () => {
    /** Undated todo landing in the Aufgaben column. */
    const todo = { ...item, due_at: null, type: 'todo' } satisfies ItemDto;
    const substeps: SubstepDto[] = [
      { done: 1, id: 's1', item_id: 'i1', position: 0, title: 'punkt 1', updated_at: '2000-01-01T00:00:00.000Z' },
      { done: 0, id: 's2', item_id: 'i1', position: 1, title: 'punkt 2', updated_at: '2000-01-01T00:00:00.000Z' },
      { done: 0, id: 's3', item_id: 'i1', position: 2, title: 'punkt 3', updated_at: '2000-01-01T00:00:00.000Z' },
    ];

    /** Renders the todo with the given substep set attached to it. */
    const renderTodo = async (attached: SubstepDto[]) => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [todo]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([todo]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map([[todo.id, attached]])),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
    };

    it(`shows the done counter after the title`, async () => {
      await renderTodo(substeps);
      const counter = fixture.debugElement.query(By.css('.col-tasks .task-progress'));
      expect(counter.nativeElement.textContent).toBe('1 / 3');
    });

    it(`expands on head click and collapses on a second click`, async () => {
      await renderTodo(substeps);
      const head = fixture.debugElement.query(By.css('.col-tasks .task-head'));
      expect(head.nativeElement.getAttribute('aria-expanded')).toBe('false');
      expect(fixture.debugElement.query(By.css('.col-tasks .substeps'))).toBeNull();
      head.triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(head.nativeElement.getAttribute('aria-expanded')).toBe('true');
      expect(fixture.debugElement.queryAll(By.css('.col-tasks .substeps .substep'))).toHaveLength(3);
      head.triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .substeps'))).toBeNull();
    });

    it(`clicking the counter also toggles — the whole head is the hit area`, async () => {
      await renderTodo(substeps);
      // Native click, not triggerEventHandler: the handler is bound on the
      // head, and the counter's click must bubble up to it — triggerEventHandler
      // would only invoke listeners registered on the counter span itself.
      fixture.debugElement.query(By.css('.col-tasks .task-progress'))!.nativeElement.click();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .substeps'))).toBeTruthy();
    });

    it(`renders sub-points sorted by position`, async () => {
      // Shuffled on purpose — position order must win.
      await renderTodo([substeps[2], substeps[0], substeps[1]]);
      fixture.debugElement.query(By.css('.col-tasks .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      const titles = fixture.debugElement.queryAll(By.css('.col-tasks .substep .substep-title'));
      expect(titles.map((row) => row.nativeElement.textContent)).toEqual(['punkt 1', 'punkt 2', 'punkt 3']);
    });

    it(`toggling a sub-point updates locally and enqueues substep.upsert`, async () => {
      await renderTodo(substeps);
      fixture.debugElement.query(By.css('.col-tasks .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      // Second sub-point (s2, position 1) — flipping done 0 → 1.
      fixture.debugElement
        .queryAll(By.css('.col-tasks .substeps button[data-testId="substep-check"]'))[1]
        .triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertSubstepLocal).toHaveBeenCalledWith(
        expect.objectContaining({ done: 1, id: 's2', updated_at: expect.any(String) }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('substep.upsert', {
        done: 1,
        id: 's2',
        itemId: 'i1',
        position: 1,
        title: 'punkt 2',
      });
    });

    it(`sub-point toggling leaves the entry itself untouched`, async () => {
      await renderTodo(substeps);
      fixture.debugElement.query(By.css('.col-tasks .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      fixture.debugElement
        .queryAll(By.css('.col-tasks .substeps button[data-testId="substep-check"]'))[0]
        .triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertItemLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalledWith('item.complete', expect.anything());
    });

    it(`rows without sub-points still get the head toggle, but no counter`, async () => {
      await renderTodo([]);
      expect(fixture.debugElement.query(By.css('.col-tasks .task-progress'))).toBeNull();
      const head = fixture.debugElement.query(By.css('.col-tasks .task-head'));
      expect(head.nativeElement.getAttribute('aria-expanded')).toBe('false');
      head.triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ.expanded'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.col-tasks .substeps'))).toBeNull();
    });
  });

  describe(`tile expansion `, () => {
    /** Click the today row's head segment. */
    const clickHead = () =>
      fixture.debugElement.query(By.css('.col-today .task-head')).triggerEventHandler('click', {});

    it(`today row expands on head click and collapses on a second click`, async () => {
      expect(fixture.debugElement.query(By.css('.col-today .occ.expanded'))).toBeNull();
      clickHead();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-today .occ.expanded'))).toBeTruthy();
      clickHead();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-today .occ.expanded'))).toBeNull();
    });

    it(`aria-expanded mirrors the tile state on the head`, async () => {
      const head = fixture.debugElement.query(By.css('.col-today .task-head'));
      expect(head.nativeElement.getAttribute('aria-expanded')).toBe('false');
      clickHead();
      fixture.detectChanges();
      expect(head.nativeElement.getAttribute('aria-expanded')).toBe('true');
    });

    it(`trash click leaves the tile open — the action pair stays outside the head`, async () => {
      // The edit/trash pair is expansion-only, so open the row first, then
      // native-click the trash button: it sits outside the head, so the click
      // must not reach the head's toggle listener and leaves the tile open.
      clickHead();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('.col-today .occ-trash')).nativeElement.click();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-today .occ.expanded'))).toBeTruthy();
    });
  });

  describe(`delete item `, () => {
    // The edit/trash pair is expansion-only — open the today row first so the
    // trash button exists, then click it.
    const clickTrash = () => {
      fixture.debugElement.query(By.css('.col-today .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      fixture.debugElement.query(By.css('button[data-testId="occ-button-delete"]')).triggerEventHandler('click', {});
    };

    it(`opens the confirmation modal on trash click`, () => {
      clickTrash();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="occ-delete-confirm"]'))).toBeTruthy();
    });

    it(`focuses the delete-confirm button when the modal opens`, () => {
      clickTrash();
      fixture.detectChanges();
      const button = fixture.debugElement.query(By.css('[data-testId="occ-delete-confirm"]'));
      expect(button.nativeElement).toBe(document.activeElement);
    });

    it(`confirming tombstones locally and enqueues item.delete`, () => {
      clickTrash();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="occ-delete-confirm"]')).triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).markDeletedLocal).toHaveBeenCalledWith('i1');
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('item.delete', { id: 'i1' });
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="occ-delete-confirm"]'))).toBeNull();
    });

    it(`cancelling closes the modal without deleting`, () => {
      clickTrash();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="occ-delete-cancel"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="occ-delete-confirm"]'))).toBeNull();
      expect(ngMocks.findInstance(Store).markDeletedLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });
  });

  describe(`edit action `, () => {
    /** Undated todo fixture — Aufgaben row. */
    const todo = { ...item, due_at: null, type: 'todo' } satisfies ItemDto;

    /** data-testId sequence of the row's buttons, in DOM order. */
    const buttonIds = (selector: string) =>
      fixture.debugElement
        .queryAll(By.css(`${selector} button`))
        .map((button) => button.nativeElement.getAttribute('data-testId'));

    it(`today rows carry the edit button left of the trash once expanded`, () => {
      fixture.debugElement.query(By.css('.col-today .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(buttonIds('.col-today .occ')).toEqual([null, 'occ-button-edit', 'occ-button-delete']);
    });

    it(`Aufgabe rows carry the edit button left of the trash, right of the chevrons, once expanded`, async () => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [todo]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([todo]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
      fixture.debugElement.query(By.css('.col-tasks .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(buttonIds('.col-tasks .occ')).toEqual([
        'occ-check',
        null,
        'occ-button-up',
        'occ-button-down',
        'occ-button-edit',
        'occ-button-delete',
      ]);
    });

    it(`edit click opens the dialog with the row item`, async () => {
      await MockBuilder(BoardComponent)
        .mock(Store, {
          activeItems: computed(() => [item]),
          filterMember: signal<string | null>(null),
          isAufgabe,
          items: signal([item]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(BoardComponent, {});
      fixture.detectChanges();
      // Open the today row first — the edit button is expansion-only.
      fixture.debugElement.query(By.css('.col-today .task-head')).triggerEventHandler('click', {});
      fixture.detectChanges();
      fixture.debugElement.query(By.css('button[data-testId="occ-button-edit"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
      // Pre-fill itself is covered by the edit-item spec; this asserts the
      // wiring — the dialog's `item` signal receives the row's base item.
      expectInstanceInputsToStrictEqual(EditItemComponent, { item });
    });
  });
});
