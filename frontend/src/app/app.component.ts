import { Component, LOCALE_ID, inject, signal } from '@angular/core';
import { translations } from '../loca/index.js';
import { BoardComponent } from './board/board.component.js';
import { IdleService } from './core/idle.service.js';
import { Store } from './core/store.js';
import { SyncService } from './core/sync.service.js';
import { SlideshowComponent } from './slideshow/slideshow.component.js';

@Component({
  selector: 'fb-app',
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  imports: [BoardComponent, SlideshowComponent],
})
export class AppComponent {
  private readonly locale = inject(LOCALE_ID);
  private readonly sync = inject(SyncService);
  protected readonly idle = inject(IdleService);
  protected readonly store = inject(Store);

  protected readonly labels = translations.app;
  protected readonly clock = signal('');

  constructor() {
    this.sync.start();
    this.idle.start();
    this.tick();
    setInterval(() => this.tick(), 1000);
  }

  private tick() {
    this.clock.set(new Date().toLocaleTimeString(this.locale, { hour: '2-digit', minute: '2-digit' }));
  }

  protected addMember() {
    const name = window.prompt(translations.app.addMember);
    if (!name || !name.trim()) return;
    const member = {
      avatar: null,
      color: '#4b6cb7',
      created_at: new Date().toISOString(),
      id: crypto.randomUUID(),
      name: name.trim(),
    };
    this.store.upsertMemberLocal(member);
    void this.sync.enqueue('member.upsert', {
      color: member.color,
      id: member.id,
      name: member.name,
    });
  }
}
