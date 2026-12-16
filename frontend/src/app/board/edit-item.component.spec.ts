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
});
