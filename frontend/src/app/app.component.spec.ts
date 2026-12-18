import { DatePipe } from '@angular/common';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { MockBuilder, ngMocks } from 'ng-mocks';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { AppComponent } from './app.component.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { DiIsIdle, DiTriggerIdle } from './di/is-idle.di.js';
import { DiIsNightTime } from './di/is-night-time.di.js';
import { DiTime } from './di/time.di.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from './unit-test-util/index.js';

describe('AppComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<AppComponent>;

  const isIdle$ = new BehaviorSubject(false);
  const isNightTime$ = new BehaviorSubject(false);
  const triggerIdle$ = new Subject<void>();

  beforeEach(async () => {
    await MockBuilder(AppComponent)
      .mock(DatePipe, (val: any, format: any) => `${val}#date#${format}`)
      .mock(Store, {
        toastText: vi.fn((id: string) => `toast#${id}`),
        toasts: signal(['t1']),
      })
      .mock(SyncService)
      .mock(DiIsIdle, isIdle$)
      .mock(DiTriggerIdle, triggerIdle$)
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

  describe(`clicking the clock `, () => {
    beforeEach(() => {
      vi.spyOn(triggerIdle$, 'next');
      fixture.debugElement.query(By.css('button[data-testId="clock"]')).triggerEventHandler('click', {});
    });

    it(`triggers idle`, () => expect(triggerIdle$.next).toHaveBeenCalled());
  });

  describe(`switching to members `, () => {
    beforeEach(() => {
      fixture.debugElement.query(By.css('button[data-testId="nav-members"]')).triggerEventHandler('click', {});
      fixture.detectChanges();
    });

    it(`renders the members view`, () => {
      expect(fixture.debugElement.query(By.css('fb-members'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('fb-board'))).toBeFalsy();
    });

    it(`renders`, () => expect(fixture).toMatchSnapshot());
  });

  describe(`switching back to dashboard `, () => {
    beforeEach(() => {
      const nav = (testId: string) =>
        fixture.debugElement.query(By.css(`button[data-testId="${testId}"]`)).triggerEventHandler('click', {});
      nav('nav-members');
      fixture.detectChanges();
      nav('nav-dashboard');
      fixture.detectChanges();
    });

    it(`renders the dashboard view`, () => {
      expect(fixture.debugElement.query(By.css('fb-board'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('fb-members'))).toBeFalsy();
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
