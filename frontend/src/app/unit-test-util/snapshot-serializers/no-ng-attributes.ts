/*
 * Portiert aus jest-preset-angular (MIT-Lizenz, © thymikee): Serializer `no-ng-attributes`.
 * Entfernt Angular-interne Attribute (`ng-reflect-*`, `_nghost-*`, `_ngcontent-*`, `ng-version`) und
 * zählergenerierte Klassen/IDs (`mat-*-123-4`, `ng-star-inserted`) aus DOM-Snapshots.
 */
import { plugins, type NewPlugin } from '@vitest/pretty-format';

const domElementSerializer = plugins.DOMElement;

const attributesToRemovePatterns = ['ng-reflect', '_nghost', '_ngcontent', 'ng-version'];

const generatedIdPattern = /^(?:mat|cdk|ng).*-\w*\d+(?:-\w+)*$/;

const attributesToClean: Record<string, RegExp[]> = {
  class: [/^(?:mat|cdk|ng).*-\w*\d+-\d+$/, /^ng-star-inserted$/],
  id: [generatedIdPattern],
  for: [generatedIdPattern],
  name: [/^(?:(?:mat|cdk|ng).*-\w*\d+(?:-\w+)*|a\.form\d+\.value)$/],
  'aria-owns': [generatedIdPattern],
  'aria-labelledby': [generatedIdPattern],
  'aria-controls': [generatedIdPattern],
};

const hasAttributesToRemove = (attribute: Attr): boolean =>
  attributesToRemovePatterns.some((removePattern) => attribute.name.startsWith(removePattern));

const hasAttributesToClean = (attribute: Attr): boolean =>
  Object.keys(attributesToClean).some((removePatternKey) => attribute.name === removePatternKey);

const removeAngularAttributes = (node: Element): Element => {
  const nodeCopy = node.cloneNode(true) as Element;
  if (node.parentElement?.tagName === 'BODY') {
    nodeCopy.removeAttribute('id');
  }
  Object.values(nodeCopy.attributes)
    .filter(hasAttributesToRemove)
    .forEach((attribute) => nodeCopy.attributes.removeNamedItem(attribute.name));
  return nodeCopy;
};

const cleanAngularClasses = (node: Element): Element => {
  const nodeCopy = node.cloneNode(true) as Element;
  Object.values(nodeCopy.attributes)
    .filter(hasAttributesToClean)
    .forEach((attribute) => {
      const cleanPatterns = attributesToClean[attribute.name];
      attribute.value = attribute.value
        .split(' ')
        .filter((attrValue) => !cleanPatterns.some((cleanRegex) => cleanRegex.test(attrValue)))
        .join(' ');
      if (attribute.value === '') {
        nodeCopy.attributes.removeNamedItem(attribute.name);
      } else {
        nodeCopy.attributes.setNamedItem(attribute);
      }
    });
  return nodeCopy;
};

const shouldSerializeElement = (val: Element): boolean =>
  Object.values(val.attributes).some(
    (attribute) => hasAttributesToRemove(attribute) || hasAttributesToClean(attribute),
  );

export const noNgAttributes: NewPlugin = {
  test: (val: unknown): boolean => {
    if (!val || !(val instanceof Element)) {
      return false;
    }
    return domElementSerializer.test(val) && shouldSerializeElement(val);
  },
  serialize: (node: Element, config, indentation, depth, refs, printer): string => {
    let nodeCopy = removeAngularAttributes(node);
    nodeCopy = cleanAngularClasses(nodeCopy);
    return domElementSerializer.serialize(nodeCopy, config, indentation, depth, refs, printer);
  },
};
