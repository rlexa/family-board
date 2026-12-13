import { DestroyRef, Directive, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DiIsIdle } from './di/is-idle.di.js';

/**
 * Keeps the idle stream hot for the app's lifetime via a host directive on
 * `fb-app`, so the idle timer runs regardless of which view is rendered.
 */
@Directive({ selector: '[fbAppWatch]' })
export class FbAppWatchDirective implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly isIdle$ = inject(DiIsIdle);

  ngOnInit() {
    this.isIdle$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }
}
