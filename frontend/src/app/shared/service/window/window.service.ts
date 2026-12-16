import { Service } from '@angular/core';

@Service()
export class WindowService {
  prompt(message?: string | undefined) {
    return window.prompt(message);
  }
}
