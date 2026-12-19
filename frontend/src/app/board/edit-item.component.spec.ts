import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { translations } from '../../loca/index.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { WindowService } from '../shared/service/window/window.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { EditItemComponent } from './edit-item.component.js';

describe('EditItemComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<EditItemComponent>;

  const prompt = vi.fn();

  beforeEach(async () => {
    await MockBuilder(EditItemComponent)
      .mock(Store, {
        members: signal([] satisfies Partial<MemberDto>[] as MemberDto[]),
        tags: signal([]),
      })
      .mock(SyncService)
      .mock(WindowService, { prompt });

    fixture = mockRenderWithSignalInputs(EditItemComponent, { item: null });
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  describe(`add tag `, () => {
    const clickAdd = () =>
      fixture.debugElement.query(By.css('button[data-testId="tag-button-add"]')).triggerEventHandler('click', {});

    it(`prompts for the tag name`, () => {
      clickAdd();
      expect(prompt).toHaveBeenCalledWith(translations.edit.promptTagName);
    });

    it(`upserts and enqueues when a name is given`, () => {
      prompt.mockReturnValue('new-tag');
      clickAdd();
      expect(ngMocks.findInstance(Store).upsertTagLocal).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'new-tag' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith(
        'tag.upsert',
        expect.objectContaining({ name: 'new-tag' }),
      );
    });

    it(`does nothing when the prompt is cancelled`, () => {
      prompt.mockReturnValue(null);
      clickAdd();
      expect(ngMocks.findInstance(Store).upsertTagLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });
  });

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
});
