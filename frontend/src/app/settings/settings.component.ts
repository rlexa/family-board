import { CommonModule } from '@angular/common';
import { Component, inject, output } from '@angular/core';
import { translations } from '../../loca/index.js';
import { DiAccent, DiTheme } from '../di/theme.di.js';

@Component({
  selector: 'fb-settings',
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  imports: [CommonModule],
})
export class SettingsComponent {
  protected readonly accent$ = inject(DiAccent);
  protected readonly theme$ = inject(DiTheme);

  protected readonly closed = output<void>();

  protected readonly labels = translations.settings;

  protected cancel() {
    this.closed.emit();
  }

  protected setAccent(value: string) {
    if (value === 'blue' || value === 'green' || value === 'amber') {
      this.accent$.next(value);
    }
  }

  protected setTheme(value: string) {
    if (value === 'dark' || value === 'light') {
      this.theme$.next(value);
    }
  }
}
