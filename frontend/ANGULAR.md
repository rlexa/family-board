# Angular component rules

These rules apply to everything under `frontend/src/app`. Styling rules live in
`STYLING.md`; component structure rules live here.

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

Standalone components are the default (Angular 19+; this app is on Angular 20).
Do **not** write `standalone: true` — it is redundant noise.

## 3. Decorator property order

Properties inside `@Component({...})` are ordered by level:

| Level          | Properties                                 |
| -------------- | ------------------------------------------ |
| selector level | `selector`, `templateUrl`, `styleUrl`      |
| import level   | `imports`                                  |
| provider level | `providers`                                |
| host level     | `host`, `changeDetection`, `encapsulation` |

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

- Members referenced in the component's own template → `protected`
  (templates can access protected members since Angular 14; private members
  are template-visible only from Angular 22.2+ — this app is on Angular 20).
- Members used only inside the class → `private`.
- No `public` members. The sole exception is the component's public API:
  inputs and outputs bound from _another_ component's template (e.g.
  `item`, `saved`, `cancelled` on `EditItemComponent`).

Signals keep their `readonly` modifier.

```ts
export class ExampleComponent {
  protected readonly store = inject(Store); // template
  protected readonly title = signal(""); // template
  protected save() { ... } // template event handler

  private readonly sync = inject(SyncService); // class-only
  private tick() { ... } // class-only

  readonly item = input<Item | null>(null); // public API: bound by parent template
  @Output() saved = new EventEmitter<void>(); // public API: bound by parent template
}
```

## 6. Return types: let TypeScript infer

Omit return-type annotations on methods and functions; let TS infer them.
Annotate only where it genuinely adds value (ambiguous inference, or an
annotation that documents the contract). Parameter types stay — they carry
real information. Signal generics (`signal<PhotoMeta[]>([])`) are type
arguments, not return types — keep those.

```ts
// before
private occurrences(start: Date, end: Date): Occurrence[] { ... }
private tick(): void { ... }
function toLocalInput(iso: string): string { ... }

// after
private occurrences(start: Date, end: Date) { ... }
private tick() { ... }
function toLocalInput(iso: string) { ... }
```

## 7. Class member order

Members inside a component class are grouped into buckets, in this order:

1. `inject()` fields — **sorted as whole lines** (the only sorted bucket): the
   access modifier sorts first (`private` before `protected`), then the member
   name alphabetically
2. inputs (`input()`, `@Input()`)
3. outputs (`@Output()`)
4. host queries (`viewChild`/`viewChildren`, `contentChild`/`contentChildren`,
   legacy `@ViewChild`/`@ViewChildren`)
5. `readonly` fields — private first, then protected (signals live here)
6. non-`readonly` fields
7. `computed`
8. `constructor`
9. lifecycle: `ngOnDestroy`, then `ngOnInit`, then other ng lifecycle methods
10. methods — private first, then protected (arrow-function members count
    as methods)

Within each bucket keep a natural, semantic order — only the inject group is
alphabetized.

Adjacent buckets must be separated by **at least one blank line** — buckets never
run directly into each other. Empty buckets are simply skipped (the blank line
falls between the neighboring buckets).

```ts
export class ExampleComponent {
  // 1. injects, sorted as whole lines (private first)
  private readonly sync = inject(SyncService);
  protected readonly idle = inject(IdleService);
  protected readonly store = inject(Store);

  // 2. inputs
  readonly item = input<Item | null>(null);

  // 3. outputs
  @Output() saved = new EventEmitter<void>();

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
`@Injectable({...})`) keep the section-3 order, not alphabetical.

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

## Checklist for new components

- [ ] Template in `.component.html` via `templateUrl`, not inline.
- [ ] No `standalone: true`.
- [ ] Decorator order: selector → templateUrl → styleUrl → imports → providers → host-level.
- [ ] `imports` sorted: framework first, then local.
- [ ] Template-used members `protected`, class-only members `private`; no `public` except bound inputs/outputs.
- [ ] No explicit return types (except where the annotation genuinely helps).
- [ ] Class members in bucket order (section 7); inject group sorted as whole lines (private before protected).
- [ ] At least one blank line between adjacent member buckets.
- [ ] Interface members and object-literal keys sorted alphabetically (section 8); spreads stay first; decorator metadata keeps section-3 order.
- [ ] Variable names at least 2 characters, no shadowing (section 9).
- [ ] Styles in `.component.scss` via `styleUrl` (see `STYLING.md`).
