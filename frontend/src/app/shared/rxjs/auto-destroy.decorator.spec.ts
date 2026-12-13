import { Injectable } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { AutoDestroy } from './auto-destroy.decorator.js';

@Injectable()
class TestContext {
  public cleanedUp = 0;

  public ngOnDestroy(): void {
    ++this.cleanedUp;
  }
}

@Injectable()
class TestContext1 extends TestContext {
  public readonly subject$ = new Subject();
  public sub: Subscription | null = null;
  public override ngOnDestroy(): void {
    super.ngOnDestroy();
  }
}

@Injectable()
class TestContext2 extends TestContext {
  public readonly otherSubject$ = new Subject();
  public override ngOnDestroy(): void {
    super.ngOnDestroy();
  }
}

describe('AutoDestroy', () => {
  it('cleans up', () => {
    const subj$ = new Subject();
    const instance1 = new TestContext1();
    instance1.sub = subj$.subscribe();
    const instance2 = new TestContext2();

    AutoDestroy()(TestContext1.prototype, 'subject$');
    AutoDestroy()(TestContext1.prototype, 'sub');
    AutoDestroy()(TestContext2.prototype, 'otherSubject$');

    expect(instance1.cleanedUp).toBe(0);
    expect(instance1.subject$.isStopped).toBe(false);
    expect(instance1.sub.closed).toBe(false);
    instance1.ngOnDestroy();
    expect(instance1.cleanedUp).toBe(1);
    expect(instance1.subject$.isStopped).toBe(true);
    expect(instance1.sub.closed).toBe(true);

    expect(instance2.cleanedUp).toBe(0);
    expect(instance2.otherSubject$.isStopped).toBe(false);
    instance2.ngOnDestroy();
    expect(instance2.cleanedUp).toBe(1);
    expect(instance2.otherSubject$.isStopped).toBe(true);

    subj$.complete();
  });
});
