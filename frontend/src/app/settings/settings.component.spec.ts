import { By } from '@angular/platform-browser';
import { MockBuilder } from 'ng-mocks';
import { BehaviorSubject } from 'rxjs';
import { DiAccent, DiTheme } from '../di/theme.di.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { SettingsComponent } from './settings.component.js';

describe('SettingsComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<SettingsComponent>;

  const theme$ = new BehaviorSubject<'dark' | 'light'>('dark');
  const accent$ = new BehaviorSubject<'blue' | 'green' | 'amber'>('blue');

  beforeEach(async () => {
    await MockBuilder(SettingsComponent).mock(DiTheme, theme$).mock(DiAccent, accent$);

    theme$.next('dark');
    accent$.next('blue');
    fixture = mockRenderWithSignalInputs(SettingsComponent, {});
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());

  it(`renders`, () => expect(fixture).toMatchSnapshot());

  describe(`theme select `, () => {
    const changeTheme = (value: string) => {
      const select = fixture.debugElement.query(By.css('select'));
      select.nativeElement.value = value;
      select.nativeElement.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    it(`sets the theme token`, () => {
      changeTheme('light');
      expect(theme$.value).toBe('light');
    });

    it(`ignores corrupted values`, () => {
      changeTheme('nonsense');
      expect(theme$.value).toBe('dark');
    });
  });

  describe(`accent select `, () => {
    const changeAccent = (value: string) => {
      const selects = fixture.debugElement.queryAll(By.css('select'));
      const select = selects[1];
      select.nativeElement.value = value;
      select.nativeElement.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    it(`sets the accent token`, () => {
      changeAccent('amber');
      expect(accent$.value).toBe('amber');
    });

    it(`ignores corrupted values`, () => {
      changeAccent('nonsense');
      expect(accent$.value).toBe('blue');
    });
  });
});
