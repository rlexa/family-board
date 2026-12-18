import { Component, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucidePlus, LucideTrash } from '@lucide/angular';
import type { MemberDto } from 'generated-sources/family-board/models/member-dto';
import { translations } from '../../loca/index.js';
import { Store } from '../core/store.js';
import { SyncService } from '../core/sync.service.js';
import { dateToIso } from '../shared/date/stringify.js';
import { compose } from '../shared/fp/compose.js';
import { strNonNull, strTrim } from '../shared/str/index.js';

const asTrimmedString = compose(strTrim, strNonNull);

/** Mirrors the backend default applied to members created without a color. */
const DEFAULT_MEMBER_COLOR = '#4b6cb7';

@Component({
  selector: 'fb-members',
  templateUrl: './members.component.html',
  styleUrl: './members.component.scss',
  imports: [FormsModule, LucidePlus, LucideTrash],
})
export class MembersComponent {
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly members = this.store.members;
  protected readonly labels = translations.app;
  protected readonly actions = translations.edit.action;

  /** Add-member modal open state + pending name input. */
  protected readonly addOpen = signal(false);
  protected readonly newName = signal('');
  protected readonly nameTaken = signal(false);

  /** Member awaiting delete confirmation (null = modal closed). */
  protected readonly deleteTarget = signal<MemberDto | null>(null);

  constructor() {
    // Focus the name field once the add modal has rendered.
    effect(() => {
      if (!this.addOpen()) return;
      const input = this.nameInput();
      if (input) {
        input.nativeElement.focus();
      }
    });
  }

  private isNameTaken(name: string) {
    const lowered = name.toLowerCase();
    return this.members().some((member) => member.name.toLowerCase() === lowered);
  }

  protected setName(value: string) {
    this.newName.set(value);
    this.nameTaken.set(false);
  }

  protected openAdd() {
    this.addOpen.set(true);
  }

  protected closeAdd() {
    this.addOpen.set(false);
    this.newName.set('');
    this.nameTaken.set(false);
  }

  protected submitAdd() {
    const name = asTrimmedString(this.newName());
    if (!name) return;
    if (this.isNameTaken(name)) {
      this.nameTaken.set(true);
      return;
    }
    const member = {
      avatar: null,
      color: DEFAULT_MEMBER_COLOR,
      created_at: dateToIso(new Date()),
      id: crypto.randomUUID(),
      name,
    };
    this.store.upsertMemberLocal(member);
    // Color stays unset on the wire — the backend applies its own default.
    this.syncService.enqueue('member.upsert', { id: member.id, name: member.name });
    this.closeAdd();
  }

  /** Color dot committed — optimistic local update + sync enqueue. */
  protected setColor(member: MemberDto, color: string) {
    this.store.upsertMemberLocal({ ...member, color });
    this.syncService.enqueue('member.upsert', { color, id: member.id, name: member.name });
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
