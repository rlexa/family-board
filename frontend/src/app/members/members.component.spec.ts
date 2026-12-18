import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { MembersComponent } from './members.component.js';

describe('MembersComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<MembersComponent>;

  beforeEach(async () => {
    await MockBuilder(MembersComponent)
      .mock(Store, {
        members: signal([
          { avatar: null, color: '#abcdef', id: 'm1', name: 'nam1' },
          { avatar: null, color: '#fedcba', id: 'm2', name: 'nam2' },
        ] satisfies Partial<MemberDto>[] as MemberDto[]),
      })
      .mock(SyncService);

    fixture = mockRenderWithSignalInputs(MembersComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  describe(`add member `, () => {
    const clickAdd = () =>
      fixture.debugElement.query(By.css('button[data-testId="member-button-add"]')).triggerEventHandler('click', {});
    const clickSave = () => {
      // ngSubmit is a directive output, not a DOM event — fire the template listener by name.
      fixture.debugElement.query(By.css('form.dialog')).triggerEventHandler('ngSubmit', {});
      fixture.detectChanges();
    };
    const typeName = (value: string) => {
      fixture.debugElement.query(By.css('[data-testId="member-input-name"]')).triggerEventHandler('input', {
        target: { value },
      });
      fixture.detectChanges();
    };

    it(`opens the modal on add click`, () => {
      clickAdd();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-input-name"]'))).toBeTruthy();
    });

    it(`focuses the name input when the modal opens`, () => {
      clickAdd();
      fixture.detectChanges();
      const input = fixture.debugElement.query(By.css('[data-testId="member-input-name"]'));
      expect(input.nativeElement).toBe(document.activeElement);
    });

    it(`upserts and enqueues when a name is given`, () => {
      clickAdd();
      fixture.detectChanges();
      typeName('  new-member  ');
      clickSave();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'new-member' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith(
        'member.upsert',
        expect.objectContaining({ name: 'new-member' }),
      );
    });

    it(`enqueues without a color so the backend default applies`, () => {
      clickAdd();
      fixture.detectChanges();
      typeName('new-member');
      clickSave();
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('member.upsert', {
        id: expect.any(String),
        name: 'new-member',
      });
    });

    it(`does nothing when the name is blank`, () => {
      clickAdd();
      fixture.detectChanges();
      clickSave();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });

    it(`rejects an already-taken name`, () => {
      clickAdd();
      fixture.detectChanges();
      typeName('nam1');
      clickSave();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).not.toHaveBeenCalled();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
      expect(fixture.debugElement.query(By.css('[data-testId="member-error-name-taken"]'))).toBeTruthy();
    });

    it(`rejects duplicates case-insensitively`, () => {
      clickAdd();
      fixture.detectChanges();
      typeName('NAM1');
      clickSave();
      expect(ngMocks.findInstance(Store).upsertMemberLocal).not.toHaveBeenCalled();
      expect(fixture.debugElement.query(By.css('[data-testId="member-error-name-taken"]'))).toBeTruthy();
    });

    it(`clears the taken-name error while typing`, () => {
      clickAdd();
      fixture.detectChanges();
      typeName('nam1');
      clickSave();
      typeName('fresh');
      expect(fixture.debugElement.query(By.css('[data-testId="member-error-name-taken"]'))).toBeNull();
    });

    it(`cancel closes the modal without saving`, () => {
      clickAdd();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-add-cancel"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-input-name"]'))).toBeNull();
      expect(ngMocks.findInstance(SyncService).enqueue).not.toHaveBeenCalled();
    });
  });

  describe(`pick color `, () => {
    it(`enqueues member.upsert with the new color`, () => {
      fixture.debugElement.query(By.css('[data-testId="member-color"]')).triggerEventHandler('change', {
        target: { value: '#123456' },
      });
      expect(ngMocks.findInstance(Store).upsertMemberLocal).toHaveBeenCalledWith(
        expect.objectContaining({ color: '#123456', id: 'm1' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('member.upsert', {
        color: '#123456',
        id: 'm1',
        name: 'nam1',
      });
    });
  });

  describe(`pick avatar `, () => {
    const clickAvatar = () =>
      fixture.debugElement.query(By.css('[data-testId="member-avatar"]')).triggerEventHandler('click', {});

    it(`opens the dialog on avatar click`, () => {
      clickAvatar();
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-avatar-none"]'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('[data-testId="member-avatar-option"]'))).toBeTruthy();
    });

    it(`selecting an avatar upserts, enqueues, and closes the dialog`, () => {
      clickAvatar();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-avatar-option"]')).triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertMemberLocal).toHaveBeenCalledWith(
        expect.objectContaining({ avatar: 'alex-face', id: 'm1' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('member.upsert', {
        avatar: 'alex-face',
        id: 'm1',
        name: 'nam1',
      });
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-avatar-none"]'))).toBeNull();
    });

    it(`choosing none clears the avatar`, () => {
      clickAvatar();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-avatar-none"]')).triggerEventHandler('click', {});
      expect(ngMocks.findInstance(Store).upsertMemberLocal).toHaveBeenCalledWith(
        expect.objectContaining({ avatar: null, id: 'm1' }),
      );
      expect(ngMocks.findInstance(SyncService).enqueue).toHaveBeenCalledWith('member.upsert', {
        avatar: null,
        id: 'm1',
        name: 'nam1',
      });
    });

    it(`cancel closes the dialog without saving`, () => {
      clickAvatar();
      fixture.detectChanges();
      fixture.debugElement.query(By.css('[data-testId="member-avatar-cancel"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('[data-testId="member-avatar-none"]'))).toBeNull();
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
