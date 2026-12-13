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
  selector: "fb-example",
  templateUrl: "./example.component.html",
  styleUrl: "./example.component.scss",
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

## Checklist for new components

- [ ] Template in `.component.html` via `templateUrl`, not inline.
- [ ] No `standalone: true`.
- [ ] Decorator order: selector → templateUrl → styleUrl → imports → providers → host-level.
- [ ] `imports` sorted: framework first, then local.
- [ ] Styles in `.component.scss` via `styleUrl` (see `STYLING.md`).
