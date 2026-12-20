import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';

/** Typing pace in milliseconds per character — stays under E2E retry budgets. */
const CHAR_MS = 25;

/**
 * Alien-console typewriter reveal.
 *
 * Pure-text hosts (only direct text nodes) are restructured on first reveal
 * into a hidden **ghost** span wrapping the Angular-bound text node — it
 * reserves the final text size in-flow, so the panel never grows while the
 * text types, and Angular keeps updating the node inside it, so the
 * reservation follows every rewrite. An absolutely positioned **live** layer
 * overlays the ghost and types the text character by character; every
 * arriving character flashes with a phosphor glow (`.fb-tw-char` animation in
 * styles.scss). Whitespace-only text nodes stay untouched.
 *
 * Hosts with mixed content (form controls, child elements) and `<option>`
 * elements keep the in-place fallback: the first meaningful text node is
 * typed in its own place, without restructuring. Templates should therefore
 * wrap just the text part of a mixed host in its own element carrying the
 * directive — that child is a pure-text host and gets the reserved treatment.
 *
 * Inert without `requestAnimationFrame` (unit-test jsdom) and under
 * `prefers-reduced-motion: reduce` — the text then stays fully visible.
 */
@Directive({ selector: '[fbTypewriter]' })
export class FbTypewriterDirective implements OnInit, OnDestroy {
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;

  private node: Text | null = null;
  private lastWritten = '';
  private frame: number | undefined;
  private observer: MutationObserver | null = null;
  private ghost: HTMLElement | null = null;
  private live: HTMLElement | null = null;

  ngOnInit() {
    if (typeof window.requestAnimationFrame !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.observer = new MutationObserver((records) => this.onMutations(records));
    this.observer.observe(this.element, { characterData: true, childList: true, subtree: true });
    this.node = this.meaningfulText();
    if (this.node) this.reveal(this.node, this.node.data);
  }

  ngOnDestroy() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
  }

  private meaningfulText(): Text | null {
    // After the ghost/live restructure the bound node lives inside the ghost.
    const root = this.ghost ?? this.element;
    for (const child of root.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && (child as Text).data.trim() !== '') {
        return child as Text;
      }
    }
    return null;
  }

  /** True when the host holds nothing but text nodes (pure-text host). */
  private isPureText(): boolean {
    for (const child of this.element.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE) return false;
    }
    return true;
  }

  /** Start the reveal of `full` for the bound node; restructure once, if due. */
  private reveal(node: Text, full: string) {
    this.node = node;
    if (!this.ghost && this.isPureText() && this.element.tagName !== 'OPTION') {
      this.reserve();
    }
    this.type(node, full);
  }

  /**
   * Ghost/live restructure for pure-text hosts: the ghost wraps every child
   * (including the bound node), the live layer overlays it. The live layer
   * copies the host's padding so both text boxes align and wrap identically;
   * `position: relative` on the host anchors the absolute layer.
   */
  private reserve() {
    const { padding } = getComputedStyle(this.element);

    const ghost = document.createElement('span');
    ghost.className = 'fb-tw-ghost';
    while (this.element.firstChild) ghost.appendChild(this.element.firstChild);
    this.element.appendChild(ghost);

    const live = document.createElement('span');
    live.className = 'fb-tw-live';
    live.style.padding = padding;
    this.element.appendChild(live);

    this.element.classList.add('fb-tw-host');
    this.ghost = ghost;
    this.live = live;
  }

  /** Dispatch: reserved hosts type into the live layer, others in place. */
  private type(node: Text, full: string) {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.lastWritten = '';
    if (this.live) {
      this.typeReserved(full);
    } else {
      this.typeInPlace(node, full);
    }
  }

  /** Appends one character span per rAF tick to the live layer; each span
   * flashes its glow animation when it arrives. */
  private typeReserved(full: string) {
    const live = this.live!;
    live.textContent = '';
    const started = performance.now();
    const step = (now: number) => {
      const shown = Math.min(full.length, Math.max(1, Math.floor((now - started) / CHAR_MS)));
      for (let i = this.lastWritten.length; i < shown; i++) {
        const char = document.createElement('span');
        char.className = 'fb-tw-char';
        char.textContent = full[i];
        live.appendChild(char);
      }
      this.lastWritten = full.slice(0, shown);
      if (shown < full.length) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Fallback: reveals `full` one character per rAF tick in the node itself. */
  private typeInPlace(node: Text, full: string) {
    node.data = '';
    const started = performance.now();
    const step = (now: number) => {
      const shown = full.slice(0, Math.max(1, Math.floor((now - started) / CHAR_MS)));
      this.lastWritten = shown;
      node.data = shown;
      if (shown.length < full.length) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  private onMutations(records: MutationRecord[]) {
    for (const record of records) {
      if (record.type === 'characterData') {
        const target = record.target as Text;
        if (target === this.node) {
          // Ignore writes this directive made itself; restart on foreign rewrites.
          if (target.data !== this.lastWritten) this.type(target, target.data);
        } else if (target.parentElement === (this.ghost ?? this.element) && target.data.trim() !== '') {
          // Text arrived after init (Angular filled the interpolation later) — first reveal.
          this.reveal(target, target.data);
        }
      } else if (record.type === 'childList') {
        // Angular may replace the text node — rebind to the new one.
        const node = this.meaningfulText();
        if (node && node !== this.node) {
          this.reveal(node, node.data);
        }
      }
    }
  }
}
