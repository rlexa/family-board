import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { translations } from '../../loca/index.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { WindowService } from '../shared/service/window/window.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { MembersComponent } from './members.component.js';

describe('MembersComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<MembersComponent>;

  const prompt = vi.fn();

  beforeEach(async () => {
    await MockBuilder(MembersComponent)
      .mock(Store, {
        members: signal([
          { id: 'm1', color: 'clr1', name: 'nam1' },
          { id: 'm2', color: 'clr2', name: 'nam2' },
        ] satisfies Partial<MemberDto>[] as MemberDto[]),
      })
      .mock(SyncService)
      .mock(WindowService, { prompt });

    fixture = mockRenderWithSignalInputs(MembersComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  describe(`add member `, () => {
    const clickAdd = () =>
      fixture.debugElement.query(By.css('button[data-testId="member-button-add"]')).triggerEventHandler('click', {});

    it(`prompts for the name`, () => {
      clickAdd();
      expect(prompt).toHaveBeenCalledWith(translations.app.addMember);
    });

    it(`upserts and enqueues when a name is given`, () => {
      prompt.mockReturnValue('new-member');
      clickAdd();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'new-member' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith(
        'member.upsert',
        expect.objectContaining({ name: 'new-member' }),
      );
    });

    it(`does nothing when the prompt is cancelled`, () => {
      prompt.mockReturnValue(null);
      clickAdd();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });
  });

  describe(`delete member `, () => {
    const clickTrashOfFirst = () =>
      fixture.debugElement.query(By.css('button[data-testId="member-button-delete"]')).triggerEventHandler('click', {});

    it(`opens the confirmation modal on trash click`, () => {
      clickTrashOfFirst();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-delete-confirm"]'))).toBeTruthy();
    });

    it(`confirming removes locally and enqueues member.delete`, () => {
      clickTrashOfFirst();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-delete-confirm"]')).triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).removeMemberLocal).toHaveBeenCalledWith('m1');
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('member.delete', { id: 'm1' });
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-delete-confirm"]'))).toBeNull();
    });

    it(`cancelling closes the modal without deleting`, () => {
      clickTrashOfFirst();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-delete-cancel"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-delete-confirm"]'))).toBeNull();
      expect(ngMocks.findInstance(Store).removeMemberLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });
  });
});
