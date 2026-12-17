import { getPhoto$Jpeg, GetPhoto$Jpeg$Params } from 'generated-sources/family-board/fn/api/get-photo-jpeg.js';

export const photoNameToUrl = (name: string) =>
  getPhoto$Jpeg.PATH.replace(`{${'file' satisfies keyof GetPhoto$Jpeg$Params}}`, encodeURIComponent(name));
