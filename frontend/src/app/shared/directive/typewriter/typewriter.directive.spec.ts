import type { WritableSignal } from '@angular/core';
import { Component, signal } from '@angular/core';
import { MockBuilder, MockedComponentFixture, MockRender } from 'ng-mocks';
import { FbTypewriterDirective } from './typewriter.directive';

@Component({
  selector: 'fb-tw-host',
  imports: [FbTypewriterDirective],
  template: `<p fbTypewriter>{{ text() }}</p>`,
})
class TwHostComponent {
  protected readonly text = signal('hello');
}

/** Mixed-content host: text node plus a form control — in-place fallback. */
@Component({
  selector: 'fb-tw-mixed',
  imports: [FbTypewriterDirective],
  template: `<label fbTypewriter>{{ text() }}<input /></label>`,
})
class TwMixedComponent {
  protected readonly text = signal('hello');
}

describe('FbTypewriterDirective', () => {
  let fixture: MockedComponentFixture<TwHostComponent>;

  /** rAF stand-in: callbacks queue up, tests flush them with chosen timestamps. */
  let frames: ((now: number) => void)[] = [];

  const paragraph = () => fixture.nativeElement.querySelector('p') as HTMLParagraphElement;
  const ghost = () => paragraph().querySelector('.fb-tw-ghost') as HTMLElement | null;
  const live = () => paragraph().querySelector('.fb-tw-live');

  const flush = (now: number) => {
    const pending = frames;
    frames = [];
    pending.forEach((callback) => callback(now));
  };

  /** jsdom provides neither animation global — stand in for both. */
  const stubAnimation = () => {
    vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  };

  const render = () => {
    fixture = MockRender(TwHostComponent);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await MockBuilder(TwHostComponent).keep(FbTypewriterDirective);
    frames = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test(`stays inert without requestAnimationFrame`, () => {
    render();
    expect(paragraph().textContent).toBe('hello');
    expect(ghost()).toBeNull();
    expect(live()).toBeNull();
  });

  test(`reserves the final size and types per-character glow spans`, async () => {
    stubAnimation();
    fixture = MockRender(TwHostComponent);
    // The interpolated text lands after the directive initialises; the
    // observer catches it and restructures the host into ghost + live layers.
    await Promise.resolve();
    expect(paragraph().classList).toContain('fb-tw-host');
    // The ghost holds the bound node with the full text — the panel reserves
    // its final size from the start.
    expect(ghost()!.textContent).toBe('hello');
    expect(live()!.textContent).toBe('');

    flush(0);
    expect(live()!.textContent).toBe('h');
    expect(paragraph().querySelectorAll('.fb-tw-char')).toHaveLength(1);
  });

  test(`retires the live layer and un-hides the ghost at completion`, async () => {
    stubAnimation();
    fixture = MockRender(TwHostComponent);
    await Promise.resolve();
    flush(0);
    flush(Number.MAX_SAFE_INTEGER);
    // Completion swaps to the rest state: the fragmented live layer (and its
    // per-char spans) is gone, the ghost's single run becomes the visible
    // text — no fragmented width drift, no spurious ellipsis.
    expect(live()).toBeNull();
    expect(paragraph().querySelectorAll('.fb-tw-char')).toHaveLength(0);
    expect(ghost()!.textContent).toBe('hello');
    expect(ghost()!.style.visibility).toBe('visible');
  });

  test(`restarts on foreign rewrites`, async () => {
    stubAnimation();
    render();
    // Angular fills the interpolation after the directive initialises; the
    // observer restructures into ghost + live layers, then typing completes
    // and the live layer is retired.
    await Promise.resolve();
    flush(Number.MAX_SAFE_INTEGER);
    expect(live()).toBeNull();

    const host = fixture.componentInstance as unknown as { text: WritableSignal<string> };
    host.text.set('world');
    fixture.detectChanges();
    // MutationObserver delivers its records as a microtask.
    await Promise.resolve();
    // The rewrite restores the live layer and re-hides the ghost; the ghost
    // reservation follows the rewrite.
    expect(ghost()!.textContent).toBe('world');
    expect(ghost()!.style.visibility).toBe('hidden');
    expect(live()!.textContent).toBe('');
    flush(0);
    expect(live()!.textContent).toBe('w');
    flush(Number.MAX_SAFE_INTEGER);
    expect(live()).toBeNull();
    expect(ghost()!.style.visibility).toBe('visible');
  });

  test(`mixed-content hosts keep the in-place fallback`, async () => {
    stubAnimation();
    await MockBuilder(TwMixedComponent).keep(FbTypewriterDirective);
    const mixed = MockRender(TwMixedComponent);
    mixed.detectChanges();
    // Angular fills the interpolation after the directive initialises.
    await Promise.resolve();
    const label = mixed.nativeElement.querySelector('label') as HTMLLabelElement;
    expect(label.querySelector('.fb-tw-ghost')).toBeNull();
    expect(label.querySelector('.fb-tw-live')).toBeNull();
    flush(0);
    expect(label.textContent).toBe('h');
    flush(Number.MAX_SAFE_INTEGER);
    expect(label.textContent).toBe('hello');
  });

  test(`skips under prefers-reduced-motion`, () => {
    stubAnimation();
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as unknown as MediaQueryList);
    render();
    expect(paragraph().textContent).toBe('hello');
    expect(ghost()).toBeNull();
  });
});
