# Frontend styling rules

These rules apply to everything under `frontend/src`. They exist so styling stays
consistent, theme-able, and free of scattered magic values.

## 1. SCSS everywhere

- Global styles live in `frontend/src/styles.scss` (the entry referenced by
  `angular.json`), which `@use`s the partials in `frontend/src/styles/`.
- Every component keeps its styles in a sibling `.component.scss` file wired via
  `styleUrl`. Do **not** use inline `styles: []` template strings.
- `sass` is provided by `@angular-devkit/build-angular`; no extra dependency.

```
frontend/src/
  styles.scss              # entry: @use tokens, base, layout
  styles/
    _tokens.scss           # CSS custom properties (colors, spacing, radii)
    _base.scss             # element defaults (reset, body, button, main)
    _layout.scss           # declarative layout utility classes
  app/…/*.component.scss   # per-component styles via styleUrl
```

## 2. `fb-` prefix on global styles

Every **global** class is prefixed `fb-` (`.fb-topbar`, `.fb-chip`, `.fb-dot`,
`.fb-bar-h`, …). This keeps the global namespace unambiguous and avoids
collisions with component styles.

Component-level classes stay **unprefixed** (`.occ`, `.dialog`, `.toast`) —
Angular scopes them per component, so the prefix would be noise.

Element defaults (`body`, `button`, `main`) are unprefixed by nature.

## 3. Semantic color tokens — no hardcoded hex

All colors are CSS custom properties defined in `_tokens.scss`. Never write a
literal hex/rgb value outside that file; reference tokens via `var(--fb-…)`.

| Token                                        | Purpose                  |
| -------------------------------------------- | ------------------------ |
| `--fb-clr-bg`                                | page background          |
| `--fb-clr-surface`                           | raised surfaces (topbar) |
| `--fb-clr-surface-2`                         | chips, cards, dialogs    |
| `--fb-clr-surface-hover`                     | hover state              |
| `--fb-clr-border` / `--fb-clr-border-strong` | muted / strong borders   |
| `--fb-clr-text` / `-muted` / `-dim`          | text emphasis levels     |
| `--fb-clr-accent` / `-accent-border`         | primary accent           |
| `--fb-clr-success` / `-success-bg`           | success / add actions    |
| `--fb-clr-alert-bg` / `-alert-text`          | toasts / alerts          |
| `--fb-clr-on-accent`                         | text on accent/tag fills |
| `--fb-clr-backdrop`                          | modal overlay            |

Spacing and radii are also tokens (`--fb-gap-s/m/l`, `--fb-pad-s/m/l`,
`--fb-radius-s/m/pill`) and are theme-independent.

Dynamic colors that come from **data** (member/tag `color` fields, bound via
`[style.background]`) are not theme tokens — they stay as-is.

## 4. Theme switching

Dark is the default (`:root`). A light theme is defined under
`html[data-theme="light"]` and overrides the same token names. There is **no UI
for switching yet**, but the styling fully supports it: toggling the attribute on
`<html>` re-themes the whole app with zero component changes.

```html
<html lang="en" data-theme="light"></html>
```

When a theme UI is added, it only needs to set/clear `data-theme` on `<html>`
(and persist the choice). Do not branch component styles on theme.

## 5. Declarative layout

Layout is expressed in the template with `fb-*` utility classes from
`_layout.scss`, not by writing flex/gap/pad rules inside components.

| Class                     | Effect                        |
| ------------------------- | ----------------------------- |
| `.fb-bar-h`               | flex row, vertically centered |
| `.fb-col`                 | flex column                   |
| `.fb-center`              | flex, centered on both axes   |
| `.fb-grow`                | `flex: 1`                     |
| `.fb-wrap`                | `flex-wrap: wrap`             |
| `.fb-gap-s` / `-m` / `-l` | gap from spacing tokens       |
| `.fb-pad-s` / `-m` / `-l` | padding from spacing tokens   |

Example:

```html
<div class="fb-bar-h fb-wrap fb-gap-m">
  <span class="fb-grow">title</span>
  <button class="fb-chip">action</button>
</div>
```

Use these instead of duplicating `display: flex; align-items: center; gap: …`
in component SCSS. Component SCSS should then only carry visual styling
(colors, borders, radii, typography) that utilities can't express.

## 6. Nesting mirrors the template

A selector that only ever matches elements inside another element styled by
the **same stylesheet** is written **nested under that ancestor**, so the
stylesheet mirrors the DOM. `.toast` only exists inside `.toasts`, so it lives
inside the `.toasts` rule — not as a sibling top-level rule. The same applies
to subtree element selectors (`label`, `input`, … inside `.dialog`) and deeper
descendants (`.substep` inside `.substeps`).

State modifiers on the rule's own element use `&`:

```scss
.occ {
  cursor: pointer;

  &:hover {
    background: var(--fb-clr-surface-hover);
  }

  &.done .title {
    text-decoration: line-through;
  }
}
```

Two things stay flat:

- Component root/container selectors (`.backdrop`, `.dialog`, `.occ`,
  `.columns`) — the outermost styled element of the component.
- Modifier classes used across more than one context (`.fb-chip.add`,
  `.fb-chip.active`) — they decorate several different elements, so no single
  ancestor exists to nest them under.

## Checklist for new code

- [ ] Styles in a `.component.scss` via `styleUrl`, not inline.
- [ ] Global classes prefixed `fb-`; component classes unprefixed.
- [ ] Colors via `var(--fb-clr-…)`; no hex literals outside `_tokens.scss`.
- [ ] Layout via `fb-*` utility classes in the template.
- [ ] Theme handled only by tokens + `data-theme`; no per-component theme logic.
- [ ] Component SCSS nested under the ancestor its selector is scoped to (section 6).
