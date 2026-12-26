import { Types } from 'mongoose';

export function isValidObjectId(value: string): boolean {
  return Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;
}

export function assertValidObjectId(value: string, fieldName = 'id'): Types.ObjectId {
  if (!isValidObjectId(value)) {
    throw new Error(`Invalid ObjectId for ${fieldName}`);
  }
  return new Types.ObjectId(value);
}

/**
 * Recursively rejects keys containing MongoDB operators (`$` prefix or `.` path injection)
 * in untrusted user input objects.
 */
export function assertNoMongoOperators(value: unknown, path = 'input'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoMongoOperators(item, `${path}[${index}]`));
    return;
  }

  if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        throw new Error(`Forbidden MongoDB operator or dotted key "${key}" at ${path}`);
      }
      assertNoMongoOperators(nested, `${path}.${key}`);
    }
  }
}
