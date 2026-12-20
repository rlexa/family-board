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
    recurrence: null,
    title: 'nam1',
    type: 'event',
    updated_at: '2000-01-01T00:00:00.000Z',
  } satisfies ItemDto;

  beforeEach(async () => {
    await MockBuilder(BoardComponent)
      .mock(Store, {
        activeItems: computed(() => [item]),
        filterMember: signal<string | null>(null),
        filterTag: signal<string | null>(null),
        memberById: () => undefined,
        members: signal([]),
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
          memberById: () => undefined,
          members: signal([]),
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
          memberById: () => undefined,
          members: signal([]),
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
          memberById: () => member,
          members: signal([]),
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
