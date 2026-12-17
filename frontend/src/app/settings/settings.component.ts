import { CommonModule } from '@angular/common';
import { Component, inject, output } from '@angular/core';
import { translations } from '../../loca/index.js';
import { DiTheme } from '../di/theme.di.js';

@Component({
  selector: 'fb-settings',
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  imports: [CommonModule],
})
export class SettingsComponent {
  protected readonly theme$ = inject(DiTheme);

  protected readonly closed = output<void>();

  protected readonly labels = translations.settings;

  protected cancel() {
    this.closed.emit();
  }

  protected setTheme(value: string) {
    if (value === 'dark' || value === 'dark-green' || value === 'dark-amber' || value === 'light') {
      this.theme$.next(value);
    }
  }
}
