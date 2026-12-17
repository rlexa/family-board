import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { translations } from '../loca/index.js';
import { BoardComponent } from './board/board.component.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { DiIsIdle } from './di/is-idle.di.js';
import { DiIsNightTime } from './di/is-night-time.di.js';
import { DiMemberId } from './di/member-id.di.js';
import { DiTime } from './di/time.di.js';
import { FbAppWatchDirective } from './fb-app-watch.directive.js';
import { SettingsComponent } from './settings/settings.component.js';
import { dateToIso } from './shared/date/stringify.js';
import { compose } from './shared/fp/compose.js';
import { WindowService } from './shared/service/window/window.service.js';
import { strNonNull, strTrim } from './shared/str/index.js';
import { SlideshowComponent } from './slideshow/slideshow.component.js';

const asTrimmedString = compose(strTrim, strNonNull);

@Component({
  selector: 'fb-app',
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  imports: [BoardComponent, CommonModule, SettingsComponent, SlideshowComponent],
  hostDirectives: [FbAppWatchDirective],
})
export class AppComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);
  private readonly windowService = inject(WindowService);
  protected readonly isIdle$ = inject(DiIsIdle);
  protected readonly isNightTime$ = inject(DiIsNightTime);
  protected readonly memberId$ = inject(DiMemberId);
  protected readonly time$ = inject(DiTime);

  protected readonly labels = translations.app;
  protected readonly members = this.store.members;

  protected isSettingsOpen = signal(false);

  /** Toast ids paired with their rendered text — lookups stay out of the template. */
  protected readonly toasts = computed(() => this.store.toasts().map((id) => ({ id, text: this.store.toastText(id) })));

  constructor() {
    this.syncService.start();
  }

  protected addMember() {
    const name = asTrimmedString(this.windowService.prompt(translations.app.addMember));
    if (!name) return;
    const member = {
      avatar: null,
      color: '#4b6cb7',
      created_at: dateToIso(new Date()),
      id: crypto.randomUUID(),
      name,
    };
    this.store.upsertMemberLocal(member);
    this.syncService.enqueue('member.upsert', {
      color: member.color,
      id: member.id,
      name: member.name,
    });
  }

  protected setMemberId = (id: string) => this.memberId$.next(id);

  protected openSettings() {
    this.isSettingsOpen.set(true);
  }

  protected closeSettings() {
    this.isSettingsOpen.set(false);
  }
}
