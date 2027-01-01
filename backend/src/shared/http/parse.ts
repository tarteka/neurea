import type { z } from 'zod';
import { InvalidInputError } from '../domain/errors.ts';

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new InvalidInputError('Datos no válidos.', 'invalid_data');
  return result.data;
}
