import {sankey, sankeylinks} from 'vega-sankey';
import type {Vega} from './vega-runtime.js';

const fieldRef = {
  oneOf: [{$ref: '#/definitions/scaleField'}, {$ref: '#/definitions/paramField'}, {$ref: '#/definitions/expr'}],
};

const numberOrSignal = {
  anyOf: [{type: 'number'}, {$ref: '#/definitions/signalRef'}],
};

const sankeyTransformSchema = {
  type: 'object',
  description: 'Computes a Sankey diagram node layout and publishes an opaque layout signal for sankeylinks.',
  properties: {
    type: {enum: ['sankey']},
    signal: {type: 'string'},
    links: {type: 'string'},
    id: fieldRef,
    source: {...fieldRef, default: 'source'},
    target: {...fieldRef, default: 'target'},
    value: {...fieldRef, default: 'value'},
    size: {
      oneOf: [{type: 'array', items: numberOrSignal, minItems: 2, maxItems: 2}, {$ref: '#/definitions/signalRef'}],
    },
    nodeWidth: {...numberOrSignal, default: 20},
    nodePadding: {...numberOrSignal, default: 10},
  },
  additionalProperties: false,
  required: ['type', 'links', 'id', 'size'],
};

const sankeylinksTransformSchema = {
  type: 'object',
  description: 'Generates positioned flow tuples for selected nodes from a Sankey layout signal.',
  properties: {
    type: {enum: ['sankeylinks']},
    signal: {type: 'string'},
    layout: {$ref: '#/definitions/signalRef'},
  },
  additionalProperties: false,
  required: ['type', 'layout'],
};

/**
 * Registers the opt-in vega-sankey transforms as an inseparable pair on a Vega
 * instance that shares its vega-dataflow runtime.
 */
export function addSankeyTransforms(vega: Vega) {
  const transforms = vega.transforms as Record<string, unknown>;
  if (transforms.sankey && transforms.sankeylinks) {
    return;
  }
  transforms.sankey = sankey;
  transforms.sankeylinks = sankeylinks;
}

interface VegaSchemaLike {
  definitions?: {
    transform?: {oneOf?: unknown[]};
    transformMark?: {oneOf?: unknown[]};
    sankeyTransform?: unknown;
    sankeylinksTransform?: unknown;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

const sankeyRef = '#/definitions/sankeyTransform';
const sankeyLinksRef = '#/definitions/sankeylinksTransform';

const hasRef = (items: unknown[], target: string) =>
  items.some((item) => typeof item === 'object' && item !== null && (item as {$ref?: unknown}).$ref === target);

/** Returns a copy of a Vega JSON schema extended with the opt-in sankey and sankeylinks transforms. */
export function extendSchemaWithSankey(schema: object): object {
  const typed = schema as VegaSchemaLike;
  const definitions = typed.definitions;
  if (!definitions?.transform?.oneOf) {
    return schema;
  }

  const addSankeyDef = !definitions.sankeyTransform;
  const addSankeyLinksDef = !definitions.sankeylinksTransform;
  const addSankeyRef = !hasRef(definitions.transform.oneOf, sankeyRef);
  const addSankeyLinksRef = !hasRef(definitions.transform.oneOf, sankeyLinksRef);
  const addMarkRef = Boolean(definitions.transformMark?.oneOf && !hasRef(definitions.transformMark.oneOf, sankeyRef));

  if (!addSankeyDef && !addSankeyLinksDef && !addSankeyRef && !addSankeyLinksRef && !addMarkRef) {
    return schema;
  }

  const nextDefinitions: NonNullable<VegaSchemaLike['definitions']> = {
    ...definitions,
  };

  if (addSankeyDef) {
    nextDefinitions.sankeyTransform = structuredClone(sankeyTransformSchema);
  }
  if (addSankeyLinksDef) {
    nextDefinitions.sankeylinksTransform = structuredClone(sankeylinksTransformSchema);
  }
  if (addSankeyRef || addSankeyLinksRef) {
    nextDefinitions.transform = {
      ...definitions.transform,
      oneOf: [
        ...definitions.transform.oneOf,
        ...(addSankeyRef ? [{$ref: sankeyRef}] : []),
        ...(addSankeyLinksRef ? [{$ref: sankeyLinksRef}] : []),
      ],
    };
  }
  if (addMarkRef && definitions.transformMark?.oneOf) {
    nextDefinitions.transformMark = {
      ...definitions.transformMark,
      oneOf: [...definitions.transformMark.oneOf, {$ref: sankeyRef}],
    };
  }

  return {
    ...typed,
    definitions: nextDefinitions,
  };
}
