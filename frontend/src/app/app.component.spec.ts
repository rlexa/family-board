import { DatePipe } from '@angular/common';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { BehaviorSubject, of } from 'rxjs';
import { translations } from '../loca/index.js';
import { AppComponent } from './app.component.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { DiIsIdle } from './di/is-idle.di.js';
import { DiIsNightTime } from './di/is-night-time.di.js';
import { DiMemberId } from './di/member-id.di.js';
import { DiTime } from './di/time.di.js';
import { WindowService } from './shared/service/window/window.service.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from './unit-test-util/index.js';

describe('AppComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<AppComponent>;

  const isIdle$ = new BehaviorSubject(false);
  const isNightTime$ = new BehaviorSubject(false);
  const memberId$ = new BehaviorSubject<string | null>('m2');
  const prompt = vi.fn();

  beforeEach(async () => {
    await MockBuilder(AppComponent)
      .mock(DatePipe, (val: any, format: any) => `${val}#date#${format}`)
      .mock(Store, {
        members: signal([
          { id: 'm1', color: 'clr1', name: 'nam1' },
          { id: 'm2', color: 'clr2', name: 'nam2' },
        ] satisfies Partial<MemberDto>[] as MemberDto[]),
        toastText: vi.fn((id: string) => `toast#${id}`),
        toasts: signal(['t1']),
      })
      .mock(SyncService)
      .mock(WindowService, { prompt })
      .mock(DiIsIdle, isIdle$)
      .mock(DiIsNightTime, isNightTime$)
      .mock(DiMemberId, memberId$)
      .mock(DiTime, of('time' as any));

    isIdle$.next(false);
    isNightTime$.next(false);
    memberId$.next('m2');
    fixture = mockRenderWithSignalInputs(AppComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  it(`starts sync`, () => expect(ngMocks.findInstance(SyncService).start).toHaveBeenCalled());

  describe(`on click member `, () => {
    beforeEach(() => {
      fixture.debugElement.queryAll(By.css('button[data-testId="member-button"]'))[0].triggerEventHandler('click', {});
    });

    it(`sets as active`, () => expect(memberId$.value).toBe('m1'));
  });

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

  describe(`when idle`, () => {
    beforeEach(() => {
      isIdle$.next(true);
      fixture.detectChanges();
    });

    it(`renders`, () => expect(fixture).toMatchSnapshot());

    describe(`when nighttime`, () => {
      beforeEach(() => {
        isNightTime$.next(true);
        fixture.detectChanges();
      });

      it(`renders`, () => expect(fixture).toMatchSnapshot());
    });
  });
});
