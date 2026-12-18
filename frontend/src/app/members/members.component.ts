import { Component, inject, signal } from '@angular/core';
import { LucidePlus, LucideTrash } from '@lucide/angular';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { translations } from '../../loca/index.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { dateToIso } from '../shared/date/stringify.js';
import { compose } from '../shared/fp/compose.js';
import { WindowService } from '../shared/service/window/window.service.js';
import { strNonNull, strTrim } from '../shared/str/index.js';

const asTrimmedString = compose(strTrim, strNonNull);

@Component({
  selector: 'fb-members',
  templateUrl: './members.component.html',
  styleUrl: './members.component.scss',
  imports: [LucidePlus, LucideTrash],
})
export class MembersComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);
  private readonly windowService = inject(WindowService);

  protected readonly members = this.store.members;
  protected readonly labels = translations.app;
  protected readonly actions = translations.edit.action;

  /** Member awaiting delete confirmation (null = modal closed). */
  protected readonly deleteTarget = signal<MemberDto | null>(null);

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

  protected requestDelete(member: MemberDto) {
    this.deleteTarget.set(member);
  }

  protected cancelDelete() {
    this.deleteTarget.set(null);
  }

  protected confirmDelete() {
    const member = this.deleteTarget();
    if (!member) return;
    this.store.removeMemberLocal(member.id);
    this.syncService.enqueue('member.delete', { id: member.id });
    this.deleteTarget.set(null);
  }
}
