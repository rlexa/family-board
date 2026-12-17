---
name: angular-unit-test
description: Write or maintain frontend unit tests — vitest via @angular/build:unit-test with ng-mocks, snapshot testing, and the project's partial-mock conventions
---

# Angular Unit Test

Stack: vitest (runner of the `@angular/build:unit-test` target in `frontend/angular.json`), ng-mocks, jsdom.
Spec files live next to their source file as `<name>.spec.ts`. Globals (`describe`, `it`, `expect`, `vi`) come from `tsconfig.spec.json` (`types: ["vitest/globals"]`) — never import them.

## Running tests

```
cd frontend
npm test                                          # all specs, no watch
node script/test-file.js src/app/app.component.spec.ts        # single spec
node script/test-file.js src/app/app.component.spec.ts --update  # rewrite changed snapshots
npm run format:check                              # prettier, must stay green
```

Snapshots live in `__snapshots__/<spec>.snap` next to the spec.

## Structure of a component spec

Follow `frontend/src/app/app.component.spec.ts` as the canonical example:

```typescript
describe("ComponentName", () => {
  let fixture: MockedComponentFixtureWithSignalInputs<ComponentName>;

  vitest.useFakeTimers({ now: new Date("2000-01-01T12:00:00.000") }); // pin time for deterministic snapshots if needed

  beforeEach(async () => {
    await MockBuilder(ComponentName)
      .mock(Store, {
        /* partial mock, see below */
      })
      .mock(SyncService) // bare mock = prototype spies via autoSpy
      .mock(DiIsIdle, isIdle$) // mock a DI token with a value/observable
      .mock(DatePipe, (val: any, format: any) => `${val}#date#${format}`); // deterministic stub

    fixture = mockRenderWithSignalInputs(ComponentName, {}); // required signal inputs must be preset
    fixture.detectChanges();
  });

  it(`creates instance`, () => expect(fixture.componentInstance).toBeTruthy());
  it(`renders`, () => expect(fixture).toMatchSnapshot());
  it(`starts sync`, () =>
    expect(ngMocks.findInstance(SyncService).start).toHaveBeenCalled());
});
```

## Mocking rules

- **Declare only what the unit actually uses** in each `.mock(...)`. No `as unknown as Store` casts, no full mock objects.
- **Never mock deterministic project pipes** (`FbApplyPipe` and friends) — they are pure functions at the level of `AsyncPipe`, which ng-mocks doesn't mock either. MockBuilder replaces them with mocks that return `undefined` and silently blank bindings, so always `.keep(FbApplyPipe)` in the `MockBuilder` chain instead. Only non-deterministic pipes (e.g. `DatePipe`) get stubbed.
- `ngMocks.autoSpy('vitest')` (in `frontend/src/app/unit-test-util/vitest-setup.ts`) turns every method on the prototype into a spy automatically — you do not need to list methods in the mock object. Only list them when you need custom behavior (e.g. `toastText: vi.fn((id) => ...)`).
- **Signal-valued properties**: mock with real `signal(...)` from `@angular/core`. Plain values in a mock object will not work for signals.
- **Store mock** — type-safe partial:

  ```typescript
  .mock(Store, {
    currentMember: signal('m2'),
    members: signal([
      { id: 'm1', color: 'clr1', name: 'nam1' },
    ] satisfies Partial<Member>[] as Member[]),
    toastText: vi.fn((id: string) => `toast#${id}`),
    toasts: signal(['t1']),
  })
  ```

  `satisfies Partial<Member>[]` catches typos at compile time (a bare `as Member[]` would silently allow `ids` instead of `id`). Methods the unit calls but that need no custom behavior (`setCurrentMember`, `upsertMemberLocal`) stay undeclared — autoSpy provides them.

- Fixtures use minimal, obviously fake data (`'m1'`, `'clr1'`, `'nam1'`) — snapshots must be readable and stable.

## Rendering & bindings

- **The rendered HTML is covered by the snapshot** (`expect(fixture).toMatchSnapshot()`), so do not test DOM structure/markup in code — only bindings and behavior need explicit tests.
- Test bindings with the util helpers from `./unit-test-util/index.js`, based on the values:
  - `expectInstanceInputsToBe(component, { inputA: 123 })` — primitives / identity comparison (`.toBe`).
  - `expectInstanceInputsToStrictEqual(component, { inputA: {...} })` — objects/arrays where structural equality matters (`.toStrictEqual`).
- Use `mockRenderWithSignalInputs` from `./unit-test-util/index.js` — required signal inputs must be pre-set or newer Angular versions throw. Pass input values as plain unwrapped values (`{ inputA: 123 }`), the util handles the signal wrapping.
- After state changes in a test: mutate (e.g. `isIdle$.next(true)`), then `fixture.detectChanges()` again.
- Query DOM via `fixture.debugElement.queryAll(By.css(...))` and trigger with `.triggerEventHandler('click', {})`. Use `data-testId` attributes in templates as stable hooks.
- Inspect instances with `ngMocks.findInstance(Service)` — its methods are autoSpy'd.

## Snapshots

Three serializers are registered in `vitest-setup.ts` and make output clean:

- `ngSnapshot` — Angular-aware fixture serialization
- `noNgAttributes` — strips Angular implementation attributes (`ng-version`, `_nghost` etc.)
- `htmlComment` — strips HTML comments

Registration order matters (last registered wins in vitest) — keep the order in `vitest-setup.ts` unchanged.

When a snapshot legitimately changes, rewrite it with `--update` (above), never hand-edit the `.snap` file. Always confirm the diff is the intended change.

## Determinism checklist

- Fake timers pinned (`vitest.useFakeTimers({ now })`).
- Non-deterministic pipes/services stubbed (DatePipe → deterministic string).
- BehaviorSubjects reset in `beforeEach` (`isIdle$.next(false)`).
- No `Math.random`, no real `Date`, no network.

## Pure-function specs (no Angular)

Plain specs for utilities/RxJS helpers (`common.spec.ts`, `rxjs-stable-stream.spec.ts`) use `vi.fn()` + `Subject`s directly; no MockBuilder needed. Keep assertions explicit (`toHaveBeenCalledTimes`, `toHaveBeenNthCalledWith`).

## TS project membership

- Spec files and test utils belong to `tsconfig.spec.json`, NOT `tsconfig.app.json`.
- Test utils (`unit-test-util/`) must not leak into the app build.
- Both projects must type-check: run `npm run build` after touching test infra.

## Workflow for a new spec

1. Read the component source; list its real dependency surface (injected services, signals used, pipes used).
2. Write the spec skeleton above; mock only those dependencies.
3. `node script/test-file.js <path>` — first run creates the snapshot; review it.
4. Iterate binding tests (`expectInstanceInputsToBe` / `expectInstanceInputsToStrictEqual`) and behavior tests: click tests via `data-testId`, state tests via `ngMocks.findInstance(Store).<method>`.
5. Run `npm test` (all green), `npm run build`, `npm run format:check`.
