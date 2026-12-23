import { computed, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { ItemDto } from 'generated-sources/family-board/models/item-dto';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import type { SubstepDto } from 'generated-sources/family-board/models/substep-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { EditItemComponent } from './edit-item.component.js';

describe('EditItemComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<EditItemComponent>;

  beforeEach(async () => {
    await MockBuilder(EditItemComponent)
      .mock(Store, {
        members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
      })
      .mock(SyncService);

    fixture = mockRenderWithSignalInputs(EditItemComponent, { item: null });
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  it(`create dialog focuses the title input`, () => {
    expect(document.activeElement).toBe(fixture.debugElement.query(By.css('input')).nativeElement);
  });

  /** A stored todo — the edit-mode fixture. */
  const existing = {
    completed_at: null,
    created_at: '2000-01-01T00:00:00.000Z',
    deleted: 0,
    due_at: null,
    id: 'i1',
    notes: '',
    person_id: null,
    priority: 0,
    recurrence: null,
    title: 'Umzug planen',
    type: 'todo',
    updated_at: '2000-01-01T00:00:00.000Z',
  } satisfies ItemDto;

  describe(`type invariant `, () => {
    /** The type select is the first select in the form. */
    const setType = async (value: 'event' | 'todo') => {
      fixture.debugElement.queryAll(By.css('select'))[0].triggerEventHandler('change', { target: { value } });
      fixture.detectChanges();
    };

    it(`todo hides the due date and recurrence fields`, () => {
      expect(fixture.debugElement.query(By.css('input[type="datetime-local"]'))).toBeNull();
    });

    it(`event shows the due date field as required`, () => {
      setType('event');
      const due = fixture.debugElement.query(By.css('input[type="datetime-local"]'));
      expect(due).toBeTruthy();
      expect(due.attributes.required).toBeDefined();
    });

    it(`event without a due date is not saved`, () => {
      setType('event');
      fixture.debugElement.query(By.css('input'))?.triggerEventHandler('input', { target: { value: 'Zahnarzt' } });
      fixture.debugElement.query(By.css('form'))?.triggerEventHandler('ngSubmit', {});
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`save nulls due date and recurrence for todo even when filled as event`, () => {
      setType('event');
      fixture.debugElement.query(By.css('input[type="datetime-local"]')).triggerEventHandler('input', {
        target: { value: '2026-12-16T13:00' },
      });
      setType('todo');
      fixture.debugElement.query(By.css('input'))?.triggerEventHandler('input', { target: { value: 'Milch kaufen' } });
      // ngSubmit is a directive output, not a DOM event — fire the template listener by name.
      fixture.debugElement.query(By.css('form'))?.triggerEventHandler('ngSubmit', {});
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith(
        'item.upsert',
        expect.objectContaining({ due_at: null, recurrence: null }),
      );
    });
  });

  describe(`type lock `, () => {
    /** The type select is the first select in the form. */
    const typeSelect = () => fixture.debugElement.query(By.css('select'));

    it(`create mode leaves the type select changeable`, () => {
      expect(typeSelect().nativeElement.disabled).toBe(false);
    });

    it(`edit mode disables the type select — the stored classification must not change`, async () => {
      await MockBuilder(EditItemComponent)
        .mock(Store, {
          members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(EditItemComponent, { item: existing });
      fixture.detectChanges();
      expect(typeSelect().nativeElement.disabled).toBe(true);
    });
  });

  describe(`dialog actions `, () => {
    beforeEach(async () => {
      await MockBuilder(EditItemComponent)
        .mock(Store, {
          members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(EditItemComponent, { item: existing });
      fixture.detectChanges();
    });

    it(`edit dialog offers only save and cancel — deletion stays a board action`, () => {
      const texts = fixture.debugElement
        .queryAll(By.css('.actions button'))
        .map((button) => button.nativeElement.textContent.trim());
      expect(texts).toEqual(['Speichern', 'Abbrechen']);
    });
  });

  describe(`prefill in edit mode `, () => {
    /** Event fixture — todo defaults would mask a missing prefill. */
    const event = {
      ...existing,
      due_at: '2026-12-16T09:00:00.000Z',
      type: 'event',
    } satisfies ItemDto;

    beforeEach(async () => {
      await MockBuilder(EditItemComponent)
        .mock(Store, {
          members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
          substepsForItem: computed(() => new Map<string, SubstepDto[]>()),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(EditItemComponent, { item: event });
      fixture.detectChanges();
    });

    it(`prefills the stored title`, () => {
      expect(fixture.debugElement.query(By.css('input')).nativeElement.value).toBe('Umzug planen');
    });

    it(`prefills the stored type`, () => {
      expect(fixture.debugElement.query(By.css('select')).nativeElement.value).toBe('event');
    });

    it(`prefills the stored due date`, () => {
      expect(fixture.debugElement.query(By.css('input[type="datetime-local"]')).nativeElement.value).not.toBe('');
    });
  });

  describe(`sub-points in the create dialog `, () => {
    /** The substep draft input (the only placeholder-bearing input). */
    const draftInput = () => fixture.debugElement.query(By.css('input[placeholder]'));

    const draftAdd = (title: string) => {
      draftInput().triggerEventHandler('input', { target: { value: title } });
      draftInput().triggerEventHandler('keydown.enter', { key: 'Enter', preventDefault: () => {} });
      fixture.detectChanges();
    };

    it(`todo shows the substep section, event hides it`, async () => {
      expect(fixture.debugElement.query(By.css('.substeps'))).toBeTruthy();
      fixture.debugElement.queryAll(By.css('select'))[0].triggerEventHandler('change', { target: { value: 'event' } });
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.substeps'))).toBeNull();
    });

    it(`drafting a sub-point renders it without enqueueing`, () => {
      draftAdd('Kartons');
      expect(fixture.debugElement.query(By.css('.substeps .substep span')).nativeElement.textContent).toBe('Kartons');
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`toggling a drafted sub-point stays local`, () => {
      draftAdd('Kartons');
      const check = fixture.debugElement.query(By.css('.substeps input[type="checkbox"]'));
      check.triggerEventHandler('change', {});
      fixture.detectChanges();
      expect((check.nativeElement as HTMLInputElement).checked).toBe(true);
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`deleting a drafted sub-point removes it without enqueueing`, () => {
      draftAdd('Kartons');
      fixture.debugElement.query(By.css('.substeps .fb-btn-icon')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.substeps .substep'))).toBeNull();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`save enqueues the item row before its drafted sub-points`, () => {
      fixture.debugElement.query(By.css('input')).triggerEventHandler('input', { target: { value: 'Umzug planen' } });
      draftAdd('Kartons');
      fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', {});
      const enqueue = ngMocks.findInstance(SyncService).enqueue;
      expect(enqueue).toHaveBeenNthCalledWith(1, 'item.upsert', expect.objectContaining({ title: 'Umzug planen' }));
      expect(enqueue).toHaveBeenNthCalledWith(2, 'substep.upsert', {
        done: 0,
        id: expect.any(String),
        itemId: expect.any(String),
        position: 0,
        title: 'Kartons',
      });
    });
  });

  describe(`sub-points in edit mode `, () => {
    const attached: SubstepDto[] = [
      { done: 0, id: 's1', item_id: 'i1', position: 0, title: 'Kartons', updated_at: '2000-01-01T00:00:00.000Z' },
    ];

    beforeEach(async () => {
      await MockBuilder(EditItemComponent)
        .mock(Store, {
          members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
          substepsForItem: computed(() => new Map([[existing.id, attached]])),
        })
        .mock(SyncService);
      fixture = mockRenderWithSignalInputs(EditItemComponent, { item: existing });
      fixture.detectChanges();
    });

    it(`renders the attached sub-points`, () => {
      expect(fixture.debugElement.queryAll(By.css('.substeps .substep'))).toHaveLength(1);
    });

    it(`adding a sub-point enqueues with the item id and the next position`, () => {
      const draft = fixture.debugElement.query(By.css('input[placeholder]'));
      draft.triggerEventHandler('input', { target: { value: 'Autos' } });
      draft.triggerEventHandler('keydown.enter', { key: 'Enter', preventDefault: () => {} });
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('substep.upsert', {
        done: 0,
        id: expect.any(String),
        itemId: 'i1',
        position: 1,
        title: 'Autos',
      });
    });

    it(`toggling a sub-point updates the store row and enqueues`, () => {
      fixture.debugElement.query(By.css('.substeps input[type="checkbox"]')).triggerEventHandler('change', {});
      expect(ngMocks.findInstance(Store).upsertSubstepLocal).toHaveBeenCalledWith(
        expect.objectContaining({ done: 1, id: 's1', updated_at: expect.any(String) }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('substep.upsert', {
        done: 1,
        id: 's1',
        itemId: 'i1',
        position: 0,
        title: 'Kartons',
      });
    });
  });
});
