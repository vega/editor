import {describe, it, expect} from 'vitest';
import * as vega from 'vega';
import {Runtime} from 'vega-typings';
import {runtimeToGraph} from '../../src/features/dataflow/utils/runtimeToGraph';
import {filterEdges} from '../../src/features/dataflow/utils/graph';

const toGraph = (data: vega.Spec['data']) => runtimeToGraph(vega.parse({data}) as unknown as Runtime);
const edges = (graph: ReturnType<typeof toGraph>, ids = Object.keys(graph.edges)) => ids.map((id) => graph.edges[id]);
const has = (es: {source: string; target: string}[], s: string, t: string) =>
  es.some((e) => e.source === s && e.target === t);
const derived = [
  {name: 'table', values: [{a: 1}]},
  {name: 'derived', source: 'table', transform: [{type: 'filter', expr: 'datum.a > 0'}]},
];

describe('runtimeToGraph data dependencies', () => {
  it('connects a data set to its source data set', () => {
    expect(has(edges(toGraph(derived as vega.Spec['data'])), 'data.root.table.output', 'data.root.derived.input')).toBe(
      true,
    );
  });
  it('keeps the edge when only data nodes are visible (operators off)', () => {
    const graph = toGraph(derived as vega.Spec['data']);
    const dataNodes = new Set(Object.keys(graph.nodes).filter((id) => graph.nodes[id].type === 'data'));
    expect(
      has(edges(graph, [...filterEdges(graph, dataNodes)]), 'data.root.table.output', 'data.root.derived.input'),
    ).toBe(true);
  });
  it('connects every source of a multi-source data set', () => {
    const es = edges(
      toGraph([
        {name: 'a', values: [{x: 1}]},
        {name: 'b', values: [{x: 2}]},
        {name: 'both', source: ['a', 'b']},
      ]),
    );
    expect(
      has(es, 'data.root.a.output', 'data.root.both.input') && has(es, 'data.root.b.output', 'data.root.both.input'),
    ).toBe(true);
  });
});
