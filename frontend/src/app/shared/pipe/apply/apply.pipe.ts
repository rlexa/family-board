/* eslint-disable @typescript-eslint/explicit-module-boundary-types */

import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'fbApply', pure: true })
export class FbApplyPipe implements PipeTransform {
  public transform<T, R>(value: T, fn: (arg: T) => R): R;
  public transform<T, R>(value: T, fn: ((arg: T) => R) | null | undefined): R | undefined;
  public transform(value: unknown, fn: ((arg: unknown) => unknown) | null | undefined) {
    return fn?.(value);
  }
}
