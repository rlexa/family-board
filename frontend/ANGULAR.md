# Angular component rules

These rules apply to everything under `frontend/src/app`. Styling rules live in
`STYLING.md`; component structure and change-detection rules live here.

## 1. Templates in HTML files

Every component's template lives in a sibling `<name>.component.html` file wired
via `templateUrl`. Do **not** use inline `template:` backtick strings.

```
frontend/src/app/…/
  x.component.ts        # decorator + class
  x.component.html      # template via templateUrl
  x.component.scss      # styles via styleUrl
```

Prettier formats these HTML files on save (the root `.vscode/settings.json`
includes an `[html]` formatter override).

## 2. Omit `standalone`

Standalone components are the default (Angular 19+; this app is on Angular 22).
Do **not** write `standalone: true` — it is redundant noise.

## 3. Decorator property order

Properties inside `@Component({...})` are ordered by level:

| Level          | Properties                                |
| -------------- | ----------------------------------------- |
| selector level | `selector`, `templateUrl`, `styleUrl`     |
| import level   | `imports`                                 |
| provider level | `providers`                               |
| host level     | `host`, `hostDirectives`, `encapsulation` |

```ts
@Component({
  selector: 'fb-example',
  templateUrl: './example.component.html',
  styleUrl: './example.component.scss',
  imports: [FormsModule, ExampleChildComponent],
  providers: [SomeService],
})
export class ExampleComponent {}
```

## 4. Sort the `imports` array

Sort `imports` entries: framework modules (`@angular/*`) first alphabetically,
then local components/services by path — mirroring the sorted import statements
at the top of the file. Top-level import statements are sorted automatically by
`prettier-plugin-organize-imports`.

## 5. Member visibility: `protected` / `private`, never `public`

Component members get the narrowest modifier that works:

- Members referenced in the component's own template → `protected` (uniform
  convention; templates can access protected members since Angular 14, private
  members only from Angular 22.2+).
- Members used only inside the class → `private`.
- No `public` members. The sole exception is the component's public API:
  inputs and outputs bound from _another_ component's template (e.g.
  `item`, `saved`, `cancelled` on `EditItemComponent`).

Signals keep their `readonly` modifier.

```ts
export class ExampleComponent {
  private readonly store = inject(Store); // service — always private (section 12)
  protected readonly title = signal(""); // template
  protected save() { ... } // template event handler

  private readonly syncService = inject(SyncService); // class-only
  private tick() { ... } // class-only

  readonly item = input<Item | null>(null); // public API: bound by parent template
  readonly saved = output<void>(); // public API: bound by parent template
}
```

## 6. Type annotations: let TypeScript infer

Omit return-type annotations on methods and functions; let TS infer them.
Also omit explicit type annotations on fields when the initializer already
determines the type (e.g. `current$ = combineLatestInObject({ ... })` —
not `current$: Observable<PhotoMeta | null> = ...`). Annotate only where it
genuinely adds value (ambiguous inference, or an annotation that documents
the contract). Parameter types stay — they carry real information. Generics
on constructors/factories (`signal<PhotoMeta[]>([])`,
`new BehaviorSubject<PhotoMeta[]>([])`) are type arguments, not annotations —
keep those.

```ts
// before
private occurrences(start: Date, end: Date): Occurrence[] { ... }
private tick(): void { ... }
function toLocalInput(iso: string): string { ... }
protected readonly current$: Observable<PhotoMeta | null> = combineLatestInObject({ ... });

// after
private occurrences(start: Date, end: Date) { ... }
private tick() { ... }
function toLocalInput(iso: string) { ... }
protected readonly current$ = combineLatestInObject({ ... });
```

## 7. Class member order

Members inside a component class are grouped into buckets, in this order:

1. `inject()` fields — **sorted as whole lines** (the only sorted bucket): the
   access modifier sorts first (`private` before `protected`), then the member
   name alphabetically
2. inputs (`input()`, `@Input()`)
3. outputs (`output()`, `@Output()`)
4. host queries (`viewChild`/`viewChildren`, `contentChild`/`contentChildren`,
   legacy `@ViewChild`/`@ViewChildren`)
5. `readonly` fields — private first, then protected (signals live here)
6. non-`readonly` fields
7. `computed`
8. `constructor`
9. lifecycle: `ngOnDestroy`, then `ngOnInit`, then other ng lifecycle methods
10. methods — private first, then protected (arrow-function members count
    as methods; public-facing methods stay regular methods — arrows are only
    for private members)

Within each bucket keep a natural, semantic order — only the inject group is
alphabetized.

Adjacent buckets must be separated by **at least one blank line** — buckets never
run directly into each other. Empty buckets are simply skipped (the blank line
falls between the neighboring buckets).

```ts
export class ExampleComponent {
  // 1. injects, sorted as whole lines (private first)
  private readonly store = inject(Store);
  private readonly syncService = inject(SyncService);
  protected readonly isIdle$ = inject(DiIsIdle);

  // 2. inputs
  readonly item = input<Item | null>(null);

  // 3. outputs
  readonly saved = output<void>();

  // 5. readonly fields
  private readonly photos = signal<PhotoMeta[]>([]);
  protected readonly title = signal("");

  // 6. non-readonly fields
  private draft = "";

  // 7. computed
  protected readonly substeps = computed(() => []);

  // 8. constructor
  constructor() { ... }

  // 9. lifecycle: ngOnDestroy, then ngOnInit
  ngOnDestroy() { ... }
  ngOnInit() { ... }

  // 10. methods: private, then protected
  private tick() { ... }
  protected save() { ... }
}
```

## 8. Sorted type members and object-literal keys

Members of `interface` / object-type declarations are sorted alphabetically
(case-insensitive). Object-literal keys are sorted the same way — shorthand
properties sort under their implicit key name. Spread elements (`...x`) stay at
the front of the literal: a spread placed later overrides earlier keys, so
moving one would change semantics.

Unions keep their semantic order (e.g. the frequency ladder of
`Recurrence['freq']`) — only _members_ of object types and literals are sorted.

Exception: decorator metadata objects (`@Component({...})`,
`@Service({...})`) keep the section-3 order, not alphabetical.

```ts
export interface Tag {
  color: string;
  created_at: string;
  id: string;
  name: string;
}

const tag = {
  color: '#2f855a',
  created_at: new Date().toISOString(),
  id: crypto.randomUUID(),
  name: name.trim(),
};
```

## 9. Naming

Every variable name is at least 2 characters — no single-letter identifiers
(`x`, `i`, `d`, `m`) anywhere in `frontend/src`, including loop variables,
callback parameters, and arrow-function arguments. Prefer short but
meaningful names (`item`, `next`, `rec`, `hour`) over cryptic ones, and avoid
shadowing an outer name (e.g. use `candidate` instead of `item` inside a
function that already takes an `item`).

No UPPER_SNAKE_CASE for constants. TS code is nearly always immutable
anyway, so module-level consts use normal camelCase naming: `nightStart`,
`idleMs`, `dbName` — not `NIGHT_START`, `IDLE_MS`, `DB_NAME`.

Flag variables (booleans) get an `is`/`has` prefix: `isNightTime`, `isIdle`,
`isEditOpen` — not bare `night`, `idle`, `editOpen`.

Injected services are named after the class they inject — `inject(SyncService)`
goes into `syncService`, `inject(WindowService)` into `windowService` — never
shortened aliases like `sync` or `window`. Injection tokens keep semantic names
(`DiIsIdle` → `isIdle$`); only service classes mirror their own name.

## 10. RxJS over signals (new state)

New state should be RxJS observables consumed with the `async` pipe, not
signals — except where a signal `computed` is clearly simpler (e.g. derived
selectors like `Store.activeItems`).

- Observable members bound in templates end in `$` (`time$`, `isIdle$`,
  `isNightTime$`) and are `protected readonly`; class-only observables are
  `private readonly`. Flag observables keep the `is`/`has` prefix before the `$`
  (`isNightTime$`, not `night$`).
- Cross-cutting streams live in `frontend/src/app/di/` as `InjectionToken`s with
  `providedIn: 'root'` and a `factory`, named `Di*` (`DiTime`, `DiIsIdle`,
  `DiIsNightTime`). The `di/` directory holds **only** these tokens — directives
  and components live beside their consumers.
- Inside a token object, `providedIn` is written **above** `factory` — an
  exception to the sorted-keys rule, because it is critical information.
- A token factory injects everything it needs up front in one block
  (`const doc = inject(DOCUMENT); const time$ = inject(DiTime);`) instead of
  injecting inline at the point of use, followed by a blank line before the
  stream construction. Prefer injected `DOCUMENT` over the global `document`.
- Hot streams use `shareReplay({ refCount: true, bufferSize: 1 })`.
- RxJS subjects are `$`-suffixed too (`photos$`, `pending$`) and are completed
  on clean-up by the `@AutoDestroy()` field decorator
  (`shared/rxjs/auto-destroy.decorator.ts`) instead of manual `complete()`
  calls in `ngOnDestroy`.
- Streams with no template consumer (e.g. timers kept alive app-wide) are held
  hot by a host directive via `hostDirectives` on the component, subscribing in
  `ngOnInit` with `takeUntilDestroyed(this.destroyRef)` (see
  `app/fb-app-watch.directive.ts`).
- When an observable is piped through `async` more than once in a template,
  hoist it to a top-of-template `@let` variable (`@let time = time$ | async;`)
  and use the plain variable in the branches.
- `@let` variables are sorted alphabetically — unless one depends on another,
  in which case dependency order wins.
- `Store` remains signal-based for now (its derived selectors are computed
  signals); do not convert it piecemeal.

## 11. Change detection: OnPush by default, zoneless

The app is **zoneless**: there is no `zone.js` polyfill and no zone provider in
`bootstrapApplication`, so Angular runs its zoneless scheduler and `NgZone` is a
no-op. Every component therefore uses `ChangeDetectionStrategy.OnPush` — the
Angular 22 default.

- Never write `changeDetection: ChangeDetectionStrategy.Eager` — it opts out of
  the default and defeats zoneless change detection.
- Never write `changeDetection: ChangeDetectionStrategy.OnPush` either — it is
  the default, so it is redundant noise (same rule as `standalone`).
- A view updates only through supported notification channels: signal writes
  (`signal()`, `computed()`, store mutations), template event handlers,
  `@Input()`/signal-input changes, or an observable consumed with the `async`
  pipe (it calls `markForCheck` on each emission). Mutating plain fields or
  calling plain methods outside these channels will not trigger change
  detection.
- Do not inject `NgZone` or schedule work through zones; there is no zone.
- **No function calls in templates.** Because every component is OnPush and the
  app is zoneless, a function invoked in a template has no reliable invalidation
  or caching — its result is recomputed at unpredictable times and side effects
  escape the change-detection channels above. Instead:
  - If the computation is simple enough, calculate it as a template variable
    (`@let label = item.title;`) and bind the variable.
  - Otherwise apply the function with the `fbApply` pipe (`{{ item | fbApply:
formatName }}`). The pipe is pure, so the result is memoized against the
    input value. Angular does not bind `this` when a function is passed as a
    pipe argument, so a computation that needs no instance state belongs in a
    sibling `<name>.ts` module next to the component (`slideshow.ts` beside
    `slideshow.component.ts`), imported and exposed as a `protected readonly`
    field. Keep it a component method only when it reads instance members. If
    the value also depends on store data, precompute it into a `computed()`
    signal instead of piping it.
  - If the functionality is needed in several different templates, extract it
    into a dedicated pipe in `frontend/src/app/shared/pipe/<name>/`
    (`fb`-prefixed name, e.g. `FbApplyPipe` → `fbApply`).

## 12. Services are private; templates use local mirror members

Injected services are always `private` — never `protected` — even when the
template needs data from them. The slice of a service's API that the template
uses is exposed as additional `protected readonly` fields that mirror the
service's members:

```ts
export class ExampleComponent {
  private readonly store = inject(Store);

  protected readonly members = this.store.members; // template reads members()
  protected readonly filterMember = this.store.filterMember;
}
```

The template writes `members()` / `filterMember()` — never `store.members()` /
`store.filterMember()`. Event handlers bind the local member too
(`(click)="filterMember.set(member.id)"`, not `store.filterMember.set(...)`).
Class-only code — `computed()` selectors, methods — may read the service
directly; the rule governs the template surface.

Why:

- The template surface stays explicit: the component declares exactly which
  service state it renders, and nothing else can reach into the service.
- Aliases are declared after the injects — bucket order (section 7) puts
  injects first, so the field initializers run in the right order
  (`members = this.store.members` needs `store` to exist).

## Checklist for new components

- [ ] Template in `.component.html` via `templateUrl`, not inline.
- [ ] No `standalone: true`.
- [ ] No `changeDetection` annotation — OnPush is the v22 default; never `Eager` (section 11).
- [ ] Decorator order: selector → templateUrl → styleUrl → imports → providers → host-level.
- [ ] `imports` sorted: framework first, then local.
- [ ] Template-used members `protected`, class-only members `private`; no `public` except bound inputs/outputs.
- [ ] No explicit return types or field type annotations when the initializer determines the type (section 6, except where the annotation genuinely helps).
- [ ] Class members in bucket order (section 7); inject group sorted as whole lines (private before protected).
- [ ] At least one blank line between adjacent member buckets.
- [ ] Interface members and object-literal keys sorted alphabetically (section 8); spreads stay first; decorator metadata keeps section-3 order.
- [ ] Variable names at least 2 characters, no shadowing (section 9).
- [ ] Injected service fields mirror their class name (`SyncService` → `syncService`).
- [ ] Injected services are `private`; template-needed service API is mirrored as
      `protected readonly` fields — no `store.x()` reach-through in templates (section 12).
- [ ] No function calls in templates — use an `@let` variable, `fbApply` pipe,
      or a dedicated pipe; instance-free helpers live in a sibling `<name>.ts`
      module bound as a `protected readonly` field (section 11).
- [ ] Styles in `.component.scss` via `styleUrl` (see `STYLING.md`).
