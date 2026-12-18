import { MockBuilder, ngMocks } from 'ng-mocks';
import { FbAvatarMaskPipe } from './avatar-mask.pipe';

describe('FbAvatarMaskPipe', () => {
  let instance: FbAvatarMaskPipe;

  beforeEach(async () => {
    await MockBuilder().provide(FbAvatarMaskPipe);

    instance = ngMocks.findInstance(FbAvatarMaskPipe);
  });

  test('has instance', () => expect(instance).toBeTruthy());

  test('transforms to the mask url', () =>
    expect(instance.transform('alex-face')).toBe("url('avatars/alex-face.svg')"));

  test('returns null when no avatar is set', () => expect(instance.transform(null)).toBeNull());
});
