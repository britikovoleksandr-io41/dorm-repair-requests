import { isQueueCategory, parseQueueFilters } from '@dorm/repair-queue';
import { AppError } from './errors.js';

function text(input, name, max) {
  const value = typeof input[name] === 'string' ? input[name].trim() : '';
  if (
    !value ||
    value.length > max ||
    value.includes('\0') ||
    !value.isWellFormed()
  ) {
    throw new AppError(400, `invalid_${name}`);
  }
  return value;
}

export async function readObject(req) {
  if (
    !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')
  ) {
    throw new AppError(415, 'json_required');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16_384) {
      req.resume();
      throw new AppError(413, 'body_too_large');
    }
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)),
    );
  } catch {
    throw new AppError(400, 'invalid_json');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AppError(400, 'invalid_body');
  }
  return value;
}

export function creation(input, key) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(key)) {
    throw new AppError(400, 'invalid_idempotency_key');
  }
  const category = text(input, 'category', 20);
  if (!isQueueCategory(category)) {
    throw new AppError(400, 'invalid_category');
  }
  return {
    key,
    location: text(input, 'location', 120),
    category,
    description: text(input, 'description', 1200),
  };
}

export function repairNote(input) {
  return text(input, 'note', 600);
}

export function queueFilters(params) {
  const result = parseQueueFilters({
    status: params.get('status'),
    category: params.get('category'),
    limit: params.get('limit'),
    offset: params.get('offset'),
    cursor: params.get('cursor'),
  });
  if ('error' in result) throw new AppError(400, result.error);
  return result.filters;
}
