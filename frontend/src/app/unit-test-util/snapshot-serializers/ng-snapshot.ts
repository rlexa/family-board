/*
 * Portiert aus jest-preset-angular (MIT-Lizenz, © thymikee): Serializer `ng-snapshot`.
 * Gibt eine `ComponentFixture` (auch die von ng-mocks `MockRender`) als Elementbaum der Komponente aus,
 * statt das Fixture-Objekt zu dumpen.
 */
import type { OldPlugin } from '@vitest/pretty-format';

const attributesToRemovePatterns = ['__ngContext__'];

const removeTrailingWhiteSpaces = (serializedComponent: string): string =>
  serializedComponent.replace(/\n^\s*\n/gm, '\n');

const serializeAttributeValue = (value: unknown): string => {
  try {
    if (value && (value as object).constructor) {
      return `{[Function ${(value as object).constructor.name}]}`;
    }
    return `"${value}"`;
  } catch {
    return '{[Function Function]}';
  }
};

interface FixtureLike {
  componentRef: { componentType: { ɵcmp: { selectors: string[][] } }; location: { nativeElement: Element } };
  componentInstance: Record<string, unknown>;
}

export const ngSnapshot: OldPlugin = {
  test: (val: unknown): boolean => !!val && typeof val === 'object' && 'componentRef' in val,
  print: (val, printer, indent, opts, colors): string => {
    const { componentRef, componentInstance } = val as FixtureLike;
    const componentDef = componentRef.componentType.ɵcmp;
    const componentName = componentDef.selectors[0][0];
    const nodes = Array.from(componentRef.location.nativeElement.childNodes)
      .map((node) => printer(node))
      .join('');

    let serializedComponent: string;
    if ((opts as { omitAllCompAttrs?: boolean }).omitAllCompAttrs) {
      serializedComponent = '<' + componentName + '>\n' + indent(nodes) + '\n</' + componentName + '>';
    } else {
      const attributes = Object.keys(componentInstance).filter((key) => !attributesToRemovePatterns.includes(key));
      const componentAttrs = attributes
        .sort()
        .map((attribute) => {
          const compAttrVal = componentInstance[attribute];
          return (
            opts.spacing +
            indent(`${colors.prop.open}${attribute}${colors.prop.close}=`) +
            colors.value.open +
            serializeAttributeValue(compAttrVal) +
            colors.value.close
          );
        })
        .join('');

      serializedComponent =
        '<' +
        componentName +
        componentAttrs +
        (componentAttrs.length ? '\n' : '') +
        '>\n' +
        indent(nodes) +
        '\n</' +
        componentName +
        '>';
    }
    return removeTrailingWhiteSpaces(serializedComponent);
  },
};
