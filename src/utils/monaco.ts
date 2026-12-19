import stringify from 'json-stringify-pretty-compact';
import {parse as parseJSONC} from 'jsonc-parser';
import type * as Monaco from 'monaco-editor';
import {mergeDeep} from 'vega-lite';
import addMarkdownProps from './markdownProps.js';

import vegaLiteSchema from 'vega-lite/vega-lite-schema.json';

import {loader} from '@monaco-editor/react';

addMarkdownProps(vegaLiteSchema);

const vegaLiteSchemas = [
  {
    schema: vegaLiteSchema,
    uri: 'https://vega.github.io/schema/vega-lite/v6.json',
  },
  {
    schema: mergeDeep({}, vegaLiteSchema, {
      $ref: '#/definitions/Config',
      definitions: {
        Config: {
          properties: {
            $schema: {
              type: 'string',
            },
          },
        },
      },
    }),
    uri: 'https://vega.github.io/schema/vega-lite/v6.json#Config',
  },
];

let jsonDefaults: typeof Monaco.json.jsonDefaults;
let diagnostics: Parameters<typeof jsonDefaults.setDiagnosticsOptions>[0];

export function setVegaSchema(schema: object, uri: string) {
  addMarkdownProps(schema);
  diagnostics = {
    comments: 'warning',
    trailingCommas: 'warning',
    enableSchemaRequest: true,
    schemas: [
      ...vegaLiteSchemas,
      {schema, uri},
      {schema: {$schema: 'http://json-schema.org/draft-06/schema#', type: 'object'}, uri: `${uri}#Config`},
    ],
    validate: true,
  };
  jsonDefaults?.setDiagnosticsOptions(diagnostics);
}

export default async function setupMonaco() {
  const monaco = await loader.init();
  jsonDefaults = monaco.languages.json.jsonDefaults;
  if (diagnostics) {
    jsonDefaults.setDiagnosticsOptions(diagnostics);
  }
  monaco.languages.json.jsonDefaults.setModeConfiguration({
    documentFormattingEdits: false,
    documentRangeFormattingEdits: false,
    completionItems: true,
    hovers: true,
    documentSymbols: true,
    tokens: true,
    colors: true,
    foldingRanges: true,
    diagnostics: true,
  });

  monaco.languages.registerDocumentFormattingEditProvider('json', {
    provideDocumentFormattingEdits(model: Monaco.editor.ITextModel): Monaco.languages.TextEdit[] {
      return [
        {
          range: model.getFullModelRange(),
          text: stringify(parseJSONC(model.getValue())),
        },
      ];
    },
  });
}
