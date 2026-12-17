import { BehaviorSubject } from 'rxjs';

/** `BehaviorSubject` which only `next`s a value if it's different. */
export class FbStateSubject<T> extends BehaviorSubject<T> {
  constructor(
    init: T,
    private readonly cfg?: { equal?: (a: T, b: T) => boolean },
  ) {
    super(init);
  }

  public override next(value: T) {
    if (this.value !== value && !this.cfg?.equal?.(this.value, value)) {
      super.next(value);
    }
  }
}
