import { Pipe, PipeTransform } from '@angular/core';

/** Mask URL for an avatar file — the SVG acts as a CSS mask, tinted by the member's color. */
const avatarMaskUrl = (name: string) => `url('avatars/${name}.svg')`;

@Pipe({ name: 'fbAvatarMask', pure: true })
export class FbAvatarMaskPipe implements PipeTransform {
  public transform(name: string | null | undefined): string | null {
    return name ? avatarMaskUrl(name) : null;
  }
}
