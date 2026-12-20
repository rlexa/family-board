import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { LucideHouse, LucideSettings, LucideUsersRound } from '@lucide/angular';
import { translations } from '../loca/index.js';
import { BoardComponent } from './board/board.component.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { DiIsIdle, DiTriggerIdle } from './di/is-idle.di.js';
import { DiIsNightTime } from './di/is-night-time.di.js';
import { DiTime } from './di/time.di.js';
import { FbAppWatchDirective } from './fb-app-watch.directive.js';
import { MembersComponent } from './members/members.component.js';
import { SettingsComponent } from './settings/settings.component.js';
import { FbTypewriterDirective } from './shared/directive/typewriter/typewriter.directive.js';
import { SlideshowComponent } from './slideshow/slideshow.component.js';

@Component({
  selector: 'fb-app',
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  imports: [
    BoardComponent,
    CommonModule,
    FbTypewriterDirective,
    LucideHouse,
    LucideSettings,
    LucideUsersRound,
    MembersComponent,
    SettingsComponent,
    SlideshowComponent,
  ],
  hostDirectives: [FbAppWatchDirective],
})
export class AppComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);
  private readonly triggerIdle$ = inject(DiTriggerIdle);
  protected readonly isIdle$ = inject(DiIsIdle);
  protected readonly isNightTime$ = inject(DiIsNightTime);
  protected readonly time$ = inject(DiTime);

  protected readonly labels = translations.app;

  /** Toast ids paired with their rendered text — lookups stay out of the template. */
  protected readonly toasts = computed(() => this.store.toasts().map((id) => ({ id, text: this.store.toastText(id) })));

  protected readonly view = signal<'dashboard' | 'members'>('dashboard');
  protected isSettingsOpen = signal(false);

  constructor() {
    this.syncService.start();
  }

  protected setView(view: 'dashboard' | 'members') {
    this.view.set(view);
  }

  protected openSettings() {
    this.isSettingsOpen.set(true);
  }

  protected closeSettings() {
    this.isSettingsOpen.set(false);
  }

  protected enterIdle() {
    this.triggerIdle$.next();
  }
}
