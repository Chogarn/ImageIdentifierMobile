export interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: string[];
}

// true si value cumple el esquema. Cubre solo lo que usan nuestros esquemas: hace falta
// porque Gemma, a diferencia de Gemini, puede saltearse un campo o inventar un valor.
export function matchesSchema(schema: JsonSchema, value: unknown): boolean {
  switch (schema.type) {
    case 'string':
      return (
        typeof value === 'string' &&
        value.trim() !== '' &&
        (!schema.enum || schema.enum.includes(value))
      );
    case 'integer':
      return Number.isInteger(value);
    case 'array':
      return (
        Array.isArray(value) &&
        value.every(
          (item) => !schema.items || matchesSchema(schema.items, item),
        )
      );
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
      }
      const record = value as Record<string, unknown>;
      return Object.entries(schema.properties ?? {}).every(([key, child]) =>
        record[key] === undefined
          ? !schema.required?.includes(key)
          : matchesSchema(child, record[key]),
      );
    }
    default:
      return false;
  }
}
