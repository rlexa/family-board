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
    _breakpoints.scss      # shared responsive breakpoints (SCSS variables)
  app/…/*.component.scss   # per-component styles via styleUrl
```

## 2. `fb-` prefix on global styles

Every **global** class is prefixed `fb-` (`.fb-topbar`, `.fb-chip`, `.fb-btn-icon`,
`.fb-dot`, `.fb-bar-h`, …). This keeps the global namespace unambiguous and avoids
collisions with component styles.

Text buttons (`.fb-chip`, `.fb-member-chip`) render terminal-style: transparent
at rest, no background fills and no special colors for now — the label is
wrapped in dim brackets, `[ label ]`, via `::before`/`::after`. Selection
(`.active`) is expressed by bold weight and brighter brackets; hover only
brightens the brackets one neutral step — no accent tint for now.

Icon-only buttons (⚙, +, ×) use `.fb-btn-icon`: an explicit quadratic hit area
(`calc(--fb-size-glance + 2 * --fb-space-xs)` — a square, never skewed by glyph
advance) with a way-bigger bold glyph. The 2px border is transparent at rest —
the rectangle only appears on hover/focus in a neutral border color.
`.selected` inverts the button (filled `--fb-clr-text` block, glyph in the
background color) while its panel is open — e.g. the gear while the settings
dialog is up.

Inline form errors use `.fb-form-error`: alert text with a thick rail on the
inline-start edge (no background fill), mono type, seated inside the field
label right beneath the input.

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
| `--fb-clr-alert-bg` / `-alert-text`          | toasts / alerts          |
| `--fb-clr-on-accent`                         | text on accent/tag fills |
| `--fb-clr-backdrop`                          | modal overlay            |

Spacing and radii are also tokens (`--fb-space-xs…xl`, `--fb-radius-s/m`) and
are theme-independent. Radii are sharp (brutalist): `--fb-radius-s: 2px`,
`--fb-radius-m: 4px` — no pill.

Borders are thick by design: `--fb-border-w: 2px` everywhere. Cheap wall
panels wash out 1px hairlines, so every bordered element uses this token.

Typography is tokenized too: font stacks `--fb-font-mono` / `--fb-font-sans`
(system fonts only — DejaVu Sans Mono ships with Raspberry Pi OS), and a type
scale `--fb-size-s/m/l/xl/glance`. The glance sizes (`xl`, `glance`) are for
wall-display legibility at 1.5–2 m on a 10"+ 1080p panel (~218 PPI). Headings
and data/labels (times, chips, tags, field labels) use the mono stack;
readable body text uses the sans stack. No font weights below 400.

Dynamic colors that come from **data** (member/tag `color` fields, bound via
`[style.background]`) are not theme tokens — they stay as-is.

## 4. Theme switching

Dark is the default (`:root`). Three more palettes are defined under
`html[data-theme="dark-green"]` (green phosphor terminal look),
`html[data-theme="dark-amber"]` (amber phosphor terminal look), and
`html[data-theme="light"]`, each overriding the same token names.

```html
<html lang="de" data-theme="light"></html>
```

The accent palette (`--fb-clr-accent` blue by default) is fixed — no switching
axis for now. The settings dialog (`fb-settings`, opened by the ⚙ icon button)
exposes only the theme: the `DiTheme` BehaviorSubject token
(`frontend/src/app/di/theme.di.ts`) mirrors the choice onto `<html data-theme>`
and persists it through the versioned localStorage cache. Do not branch
component styles on theme.

## 5. Declarative layout

Layout is expressed in the template with `fb-*` utility classes from
`_layout.scss`, not by writing flex/gap/pad/margin rules inside components.

| Class                     | Effect                             |
| ------------------------- | ---------------------------------- |
| `.fb-bar-h`               | flex row, vertically centered      |
| `.fb-bar-v`               | flex column, horizontally centered |
| `.fb-list-h`              | flex row, default stretch          |
| `.fb-list-v`              | flex column, default stretch       |
| `.fb-center`              | flex, centered on both axes        |
| `.fb-grow`                | `flex: 1`                          |
| `.fb-wrap`                | `flex-wrap: wrap`                  |
| `.fb-gap-{step}`          | gap from spacing tokens            |
| `.fb-pad-{step}`          | padding on all four sides          |
| `.fb-pad-t/b/l/r-{step}`  | padding on one side                |
| `.fb-marg-{step}`         | margin on all four sides           |
| `.fb-marg-t/b/l/r-{step}` | margin on one side                 |

Steps are `xs` (0.3rem), `s` (0.4), `sm` (0.5), `md` (0.6), `m` (0.7), `l` (1),
`xl` (1.2) — all defined as `--fb-space-*` tokens in `_tokens.scss`. One scale
feeds gap, padding, and margin, so they stay mutually consistent.

Naming note: `.fb-pad-l` / `.fb-marg-l` are the all-four-sides "large" classes;
directional variants put the side first (`.fb-pad-l-md` = padding-left at the
medium step). No selector collisions, but keep the distinction in mind.

Example:

```html
<div class="fb-bar-h fb-wrap fb-gap-m">
  <span class="fb-grow">title</span>
  <button class="fb-chip">action</button>
</div>
```

Use these instead of duplicating `display: flex; align-items: center; gap: …`
in component SCSS. Component SCSS should then only carry visual styling
(colors, borders, radii, typography), heights/positions that utilities can't
express, and element-internal padding whose values are off the spacing scale.

Global rules that need flex layout `@extend` the placeholders from
`_layout.scss` (`%bar-h`, `%bar-v`, `%list-h`, `%list-v`, `%center`, `%grow`,
`%wrap`) instead of
re-declaring the same declarations — e.g. `.fb-topbar` extends `%bar-h` and
`%wrap`. The utility classes themselves extend the placeholders, so each
primitive is declared exactly once.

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
- Modifier classes used across more than one context — they decorate several
  different elements, so no single ancestor exists to nest them under.

## Checklist for new code

- [ ] Styles in a `.component.scss` via `styleUrl`, not inline.
- [ ] Global classes prefixed `fb-`; component classes unprefixed.
- [ ] Colors via `var(--fb-clr-…)`; no hex literals outside `_tokens.scss`.
- [ ] Layout via `fb-*` utility classes in the template; global rules `@extend`
      the `%…` placeholders — no flex/gap/pad/margin rules in component SCSS.
- [ ] Theme handled only by tokens + `data-theme`; no per-component theme logic.
- [ ] Component SCSS nested under the ancestor its selector is scoped to (section 6).
