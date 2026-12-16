/*
 * Portiert aus jest-preset-angular (MIT-Lizenz, © thymikee): Serializer `html-comment`.
 * Blendet HTML-Kommentarknoten (z. B. Angular-Platzhalter `<!--container-->`) in Snapshots aus.
 */
import type { NewPlugin } from '@vitest/pretty-format';

const HTML_ELEMENT_REGEXP = /Comment/;

export const htmlComment: NewPlugin = {
  test: (value: { nodeType?: number; constructor?: { name: string } } | null | undefined): boolean =>
    value?.nodeType === 8 && value.constructor !== undefined && HTML_ELEMENT_REGEXP.test(value.constructor.name),
  serialize: (): string => '',
};
