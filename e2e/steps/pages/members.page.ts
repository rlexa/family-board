import type { Page } from '@playwright/test';

export class MembersPage {
  constructor(readonly page: Page) {}

  get addButton() {
    return this.page.getByTestId('member-button-add');
  }

  get nameInput() {
    return this.page.getByTestId('member-input-name');
  }

  get nameTakenError() {
    return this.page.getByTestId('member-error-name-taken');
  }

  get saveButton() {
    return this.page.getByTestId('member-add-save');
  }

  get cancelButton() {
    return this.page.getByTestId('member-add-cancel');
  }

  tile(name: string) {
    return this.page.getByTestId('member-tile').filter({ hasText: name });
  }

  deleteButton(name: string) {
    return this.tile(name).getByTestId('member-button-delete');
  }

  get deleteConfirm() {
    return this.page.getByTestId('member-delete-confirm');
  }

  get deleteCancel() {
    return this.page.getByTestId('member-delete-cancel');
  }
}