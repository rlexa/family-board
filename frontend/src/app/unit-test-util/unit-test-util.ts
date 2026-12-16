import type { EventEmitter, InputSignal, ModelSignal, OutputEmitterRef } from '@angular/core';
import { AnyType, MockedComponentFixture, MockRender, ngMocks } from 'ng-mocks';

type Signal<T> = InputSignal<T> | ModelSignal<T>;
type UnwrapSignal<S> = S extends Signal<infer T> ? T : never;
type SignalKeys<C> = { [K in keyof C]: C[K] extends Signal<any> ? K : never }[keyof C];

type OutputKeys<C> = {
  [K in keyof C]: C[K] extends OutputEmitterRef<any> | EventEmitter<any> ? K : never;
}[keyof C];

type HostProperties<C> = { [K in SignalKeys<C>]: UnwrapSignal<C[K]> } & { [K in OutputKeys<C>]: C[K] };

/** prepared type mock fixture to be able to just "set" signal inputs */
export type MockedComponentFixtureWithSignalInputs<C> = MockedComponentFixture<C, HostProperties<C>>;

/**
 * - with newer ng versions ngMocks has to create the wrapper with pre-known inputs else they won't be "settable"
 * - in newer ng versions test will throw error if `required` inputs are not set so need to pre-set them in MockRender
 **/
export const mockRenderWithSignalInputs = <C>(
  component: AnyType<C>,
  inputs: { [K in SignalKeys<C>]: UnwrapSignal<C[K]> },
  detectChanges?: boolean,
): MockedComponentFixtureWithSignalInputs<C> =>
  MockRender(component, inputs, detectChanges) as MockedComponentFixtureWithSignalInputs<C>;

/**
 * - for `ngMocks`-mocked Components checks inputs with `.toBe`
 *
 * @example
 * ```typescript
 * it('binds MyComponent', () =>
 *   expectInstanceInputsToBe(MyComponent, { inputA: 123, inputB: 'hi' })
 * );
 * ```
 **/
export function expectInstanceInputsToBe<C>(component: AnyType<C>, inputs: Partial<{ [K in SignalKeys<C>]: any }>) {
  const instance = ngMocks.findInstance(component);
  for (const inputName of Object.keys(inputs)) {
    try {
      expect((instance as any)[inputName]()).toBe(inputs[inputName as keyof typeof inputs]);
    } catch (error: any) {
      error.message = `[Input: ${inputName}] -> ${error.message}`;
      throw error;
    }
  }
}

/**
 * - for `ngMocks`-mocked Components checks inputs with `.toStrictEqual`
 *
 * @example
 * ```typescript
 * it('binds MyComponent', () =>
 *   expectInstanceInputsToStrictEqual(MyComponent, { inputA: [1, 2], inputB: new Date() })
 * );
 * ```
 **/
export function expectInstanceInputsToStrictEqual<C>(
  component: AnyType<C>,
  inputs: Partial<{ [K in SignalKeys<C>]: any }>,
) {
  const instance = ngMocks.findInstance(component);
  for (const inputName of Object.keys(inputs)) {
    try {
      expect((instance as any)[inputName]()).toStrictEqual(inputs[inputName as keyof typeof inputs]);
    } catch (error: any) {
      error.message = `[Input: ${inputName}] -> ${error.message}`;
      throw error;
    }
  }
}
