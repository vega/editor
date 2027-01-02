import {describe, expect, it} from 'vitest';
import {LocalLogger} from '../../src/utils/logger';
import {addSankeyTransforms, extendSchemaWithSankey} from '../../src/utils/sankey';
import {createRuntime, defaultRuntime} from '../../src/utils/vega-runtime';
import {isSankeyImporter} from '../../vite.config';

const sankeySpec = {
  $schema: 'https://vega.github.io/schema/vega/v6.json',
  width: 520,
  height: 260,
  signals: [{name: 'minTotal', value: 5}],
  data: [
    {
      name: 'flows',
      values: [
        {source: 'Coal', target: 'Electricity', value: 5},
        {source: 'Solar', target: 'Electricity', value: 2},
      ],
    },
    {
      name: 'nodes',
      values: [
        {id: 'Coal', intensity: 95},
        {id: 'Solar', intensity: 5},
        {id: 'Electricity', intensity: 50},
      ],
      transform: [
        {
          type: 'sankey',
          signal: 'flowLayout',
          links: 'flows',
          id: 'id',
          size: [{signal: 'width'}, {signal: 'height'}],
          nodeWidth: 18,
          nodePadding: 16,
        },
      ],
    },
    {
      name: 'links',
      source: 'nodes',
      transform: [
        {type: 'sankeylinks', layout: {signal: 'flowLayout'}},
        {
          type: 'lookup',
          from: 'nodes',
          key: 'id',
          fields: ['source', 'target'],
          as: ['sourceNode', 'targetNode'],
        },
      ],
    },
  ],
  scales: [
    {
      name: 'color',
      type: 'linear',
      domain: {data: 'nodes', field: 'intensity'},
      range: ['#000000', '#ffffff'],
    },
  ],
  marks: [
    {
      type: 'path',
      from: {data: 'links'},
      encode: {
        update: {
          stroke: [
            {test: 'datum.sourceNode.total >= minTotal', scale: 'color', field: 'sourceNode.intensity'},
            {value: '#dddddd'},
          ],
          strokeWidth: {field: 'width'},
        },
      },
      transform: [
        {
          type: 'linkpath',
          orient: 'horizontal',
          shape: 'diagonal',
          sourceX: 'datum.x0',
          sourceY: 'datum.y0',
          targetX: 'datum.x1',
          targetY: 'datum.y1',
        },
      ],
    },
  ],
};

describe('vega-sankey editor integration', () => {
  it('registers sankey and sankeylinks on the default runtime and validates specs without warnings', async () => {
    const logger = new LocalLogger();
    defaultRuntime.validate(sankeySpec, logger);
    expect(logger.warns).toEqual([]);

    const {vega} = defaultRuntime;
    const view = await new vega.View(vega.parse(sankeySpec as any), {renderer: 'none'}).runAsync();
    const links = view.data('links') as Array<{source: string; width: number; sourceNode: {total: number}}>;
    expect(links).toHaveLength(2);
    expect(links[0].width).toBeGreaterThan(0);
    expect(links[0].sourceNode.total).toBe(5);
    expect(links[1].sourceNode.total).toBe(2);
  });

  it('flags missing required sankeylinks.layout during schema validation', () => {
    const logger = new LocalLogger();
    const invalidSpec = {
      ...sankeySpec,
      data: [...sankeySpec.data.slice(0, 2), {name: 'links', source: 'nodes', transform: [{type: 'sankeylinks'}]}],
    };
    defaultRuntime.validate(invalidSpec, logger);
    expect(logger.warns.length).toBeGreaterThan(0);
  });

  it('does not attach sankey transforms or mutate schemas for remote Vega runtimes', () => {
    const foreignVega = {
      ...defaultRuntime.vega,
      version: '5.33.1',
      transforms: {},
    } as typeof defaultRuntime.vega;
    const foreignSchema = {
      type: 'object',
      definitions: {transform: {oneOf: [{type: 'object'}]}},
    };
    const runtime = createRuntime(foreignVega, foreignSchema);
    expect(runtime.schema).toBe(foreignSchema);
    expect(foreignVega.transforms).toEqual({});
  });

  it('validates mark-level sankey transforms and handles partial schema or transform pairs', () => {
    const logger = new LocalLogger();
    const markSpec = {
      $schema: 'https://vega.github.io/schema/vega/v6.json',
      width: 200,
      height: 100,
      data: [
        {name: 'flows', values: [{source: 'a', target: 'b', value: 1}]},
        {name: 'nodes', values: [{id: 'a'}, {id: 'b'}]},
      ],
      marks: [
        {
          type: 'rect',
          from: {data: 'nodes'},
          transform: [{type: 'sankey', links: 'flows', id: 'id', size: [200, 100]}],
        },
      ],
    };
    defaultRuntime.validate(markSpec, logger);
    expect(logger.warns).toEqual([]);

    const partialVega = {
      ...defaultRuntime.vega,
      transforms: {sankey: class ForeignSankey {}},
    } as unknown as typeof defaultRuntime.vega;
    addSankeyTransforms(partialVega);
    expect(partialVega.transforms.sankey).toBe(defaultRuntime.vega.transforms.sankey);
    expect(partialVega.transforms.sankeylinks).toBe(defaultRuntime.vega.transforms.sankeylinks);

    const partialSchema = {
      type: 'object',
      definitions: {
        sankeyTransform: {type: 'object'},
        transform: {oneOf: [{$ref: '#/definitions/sankeyTransform'}, {$ref: '#/definitions/sankeylinksTransform'}]},
        transformMark: {oneOf: [{type: 'object'}]},
      },
    };
    const extended = extendSchemaWithSankey(partialSchema) as {
      definitions: {
        sankeylinksTransform?: unknown;
        transform: {oneOf: unknown[]};
        transformMark: {oneOf: unknown[]};
      };
    };
    expect(extended.definitions.sankeylinksTransform).toBeDefined();
    expect(extended.definitions.transform.oneOf).toHaveLength(2);
    expect(extended.definitions.transformMark.oneOf).toContainEqual({$ref: '#/definitions/sankeyTransform'});
    expect(extendSchemaWithSankey(extended)).toBe(extended);
  });

  it('matches renamed and Windows vega-sankey checkout paths in Vite resolver', () => {
    expect(isSankeyImporter('/work/sankey-dev/build/Sankey.js', '/work/sankey-dev')).toBe(true);
    expect(isSankeyImporter('C:\\work\\sankey-dev\\src\\dataflow.ts?v=1', 'C:\\work\\sankey-dev')).toBe(true);
    expect(isSankeyImporter('C:\\repo\\node_modules\\vega-sankey\\build\\index.js', null)).toBe(true);
    expect(isSankeyImporter('/work/sankey-dev-other/build/Sankey.js', '/work/sankey-dev')).toBe(false);
    expect(isSankeyImporter('/work/vega-transforms/build/index.js', '/work/sankey-dev')).toBe(false);
  });
});
