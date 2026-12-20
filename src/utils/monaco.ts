import stringify from 'json-stringify-pretty-compact';
import {parse as parseJSONC} from 'jsonc-parser';
import type * as Monaco from 'monaco-editor';
import {mergeDeep} from 'vega-lite';
import addMarkdownProps from './markdownProps.js';

import {loader} from '@monaco-editor/react';

type Diagnostics = Parameters<typeof Monaco.json.jsonDefaults.setDiagnosticsOptions>[0];

let jsonDefaults: typeof Monaco.json.jsonDefaults;
let vegaSchemas: Diagnostics['schemas'] = [];
let vegaLiteSchemas: Diagnostics['schemas'] = [];

function updateDiagnostics() {
  jsonDefaults?.setDiagnosticsOptions({
    comments: 'warning',
    trailingCommas: 'warning',
    enableSchemaRequest: true,
    schemas: [...vegaLiteSchemas, ...vegaSchemas],
    validate: true,
  });
}

export function setVegaSchema(schema: object, uri: string) {
  addMarkdownProps(schema);
  vegaSchemas = [
    {schema, uri},
    {schema: {$schema: 'http://json-schema.org/draft-06/schema#', type: 'object'}, uri: `${uri}#Config`},
  ];
  updateDiagnostics();
}

export function setVegaLiteSchema(schema: object, uri: string) {
  addMarkdownProps(schema);
  const configSchema = mergeDeep({}, schema, {
    $ref: '#/definitions/Config',
    definitions: {Config: {properties: {$schema: {type: 'string'}}}},
  });
  vegaLiteSchemas = [
    {schema, uri},
    {schema: configSchema, uri: `${uri}#Config`},
  ];
  updateDiagnostics();
}

export default async function setupMonaco() {
  const monaco = await loader.init();
  jsonDefaults = monaco.languages.json.jsonDefaults;
  updateDiagnostics();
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
