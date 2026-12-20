import { computed, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { BoardComponent } from './board.component.js';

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
        filterTag: signal<string | null>(null),
        isAufgabe,
        items: signal([item]),
        memberById: () => undefined,
        members: signal([]),
        nextPriority: () => 1,
        passesFilters: () => true,
        tags: signal([]),
        tagsForItem: computed(() => new Map<string, string[]>()),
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
          filterTag: signal<string | null>(null),
          isAufgabe,
          items: signal([one]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          tags: signal([]),
          tagsForItem: computed(() => new Map<string, string[]>()),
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
          filterTag: signal<string | null>(null),
          isAufgabe,
          items: signal([]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          tags: signal([]),
          tagsForItem: computed(() => new Map<string, string[]>()),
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
          filterTag: signal<string | null>(null),
          isAufgabe,
          items: signal([assignedItem]),
          memberById: () => member,
          members: signal([]),
          nextPriority: () => 1,
          passesFilters: () => true,
          tags: signal([]),
          tagsForItem: computed(() => new Map<string, string[]>()),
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
          filterTag: signal<string | null>(null),
          isAufgabe,
          items: signal([todoA, todoB]),
          memberById: () => undefined,
          members: signal([]),
          nextPriority: () => 2,
          passesFilters: () => true,
          tags: signal([]),
          tagsForItem: computed(() => new Map<string, string[]>()),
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

    it(`hides chevrons while a member or tag filter is active`, async () => {
      await renderTwo();
      const store = ngMocks.findInstance(Store);
      store.filterMember.set('m1');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ-move'))).toBeNull();
      store.filterMember.set(null);
      store.filterTag.set('t1');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.col-tasks .occ-move'))).toBeNull();
    });
  });

  describe(`delete item `, () => {
    const clickTrash = () =>
      fixture.debugElement.query(By.css('button[data-testId="occ-button-delete"]')).triggerEventHandler('click', {});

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
});
