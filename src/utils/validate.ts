import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import {LocalLogger} from './logger.js';
import vegaLiteSchema from 'vega-lite/vega-lite-schema.json';
import schema from 'ajv/lib/refs/json-schema-draft-06.json';

// Each release can reuse a schema ID. Keep its compiled validator with its runtime.
export function createValidator(specSchema: object) {
  const ajv = new Ajv({strict: false});
  addFormats(ajv);
  ajv.addMetaSchema(schema);
  ajv.addFormat('color-hex', () => true);
  const validate = ajv.compile(specSchema);
  return (spec: unknown, logger: LocalLogger) => {
    if (!validate(spec)) {
      for (const error of validate.errors) {
        logger.warn(`Validation: ${error.instancePath ?? '/'} ${error.message} of ${error.schemaPath}`);
      }
    }
  };
}

export const validateVegaLite = createValidator(vegaLiteSchema);
