import { MockBuilder, ngMocks } from 'ng-mocks';
import { FbApplyPipe } from './apply.pipe';

describe('FbApplyPipe', () => {
  let instance: FbApplyPipe;

  const mappy = (arg: number) => `#${arg}`;

  beforeEach(async () => {
    await MockBuilder().provide(FbApplyPipe);

    instance = ngMocks.findInstance(FbApplyPipe);
  });

  test('has instance', () => expect(instance).toBeTruthy());

  test('transforms', () => expect(instance.transform(123, mappy)).toBe('#123'));

  test('returns undefined on no fn', () => expect(instance.transform(123, null)).toBe(undefined));
});
