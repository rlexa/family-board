import { DatePipe } from '@angular/common';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { BehaviorSubject, of } from 'rxjs';
import { AppComponent } from './app.component.js';
import type { Member } from './core/models.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { DiIsIdle } from './di/is-idle.di.js';
import { DiIsNightTime } from './di/is-night-time.di.js';
import { DiTime } from './di/time.di.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from './unit-test-util/index.js';

describe('AppComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<AppComponent>;

  const isIdle$ = new BehaviorSubject(false);
  const isNightTime$ = new BehaviorSubject(false);

  vitest.useFakeTimers({ now: new Date('2000-01-01T12:00:00.000') });

  beforeEach(async () => {
    await MockBuilder(AppComponent)
      .mock(DatePipe, (val: any, format: any) => `${val}#date#${format}`)
      .mock(Store, {
        currentMember: signal('m2'),
        members: signal([
          { id: 'm1', color: 'clr1', name: 'nam1' },
          { id: 'm2', color: 'clr2', name: 'nam2' },
        ] satisfies Partial<Member>[] as Member[]),
        toastText: vi.fn((id: string) => `toast#${id}`),
        toasts: signal(['t1']),
      })
      .mock(SyncService)
      .mock(DiIsIdle, isIdle$)
      .mock(DiIsNightTime, isNightTime$)
      .mock(DiTime, of('time' as any));

    isIdle$.next(false);
    isNightTime$.next(false);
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

    it(`sets as active`, () => expect(ngMocks.findInstance(Store).setCurrentMember).toHaveBeenLastCalledWith('m1'));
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
