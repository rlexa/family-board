import { By } from '@angular/platform-browser';
import { MockBuilder } from 'ng-mocks';
import { BehaviorSubject } from 'rxjs';
import { DiTheme, ThemeName } from '../di/theme.di.js';
import { MockedComponentFixtureWithSignalInputs, mockRenderWithSignalInputs } from '../unit-test-util/index.js';
import { SettingsComponent } from './settings.component.js';

describe('SettingsComponent', () => {
  let fixture: MockedComponentFixtureWithSignalInputs<SettingsComponent>;

  const theme$ = new BehaviorSubject<ThemeName>('dark');

  beforeEach(async () => {
    await MockBuilder(SettingsComponent).mock(DiTheme, theme$);

    theme$.next('dark');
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

    it(`sets the dark-green theme`, () => {
      changeTheme('dark-green');
      expect(theme$.value).toBe('dark-green');
    });

    it(`sets the dark-amber theme`, () => {
      changeTheme('dark-amber');
      expect(theme$.value).toBe('dark-amber');
    });

    it(`ignores corrupted values`, () => {
      changeTheme('nonsense');
      expect(theme$.value).toBe('dark');
    });
  });
});
