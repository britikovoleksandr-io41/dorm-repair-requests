export type QueueActor = {
  id: string;
  role: 'resident' | 'technician';
};

const statuses = ['open', 'in_progress', 'resolved'] as const;
const categories = ['plumbing', 'electrical', 'furniture', 'other'] as const;
export type QueueStatus = (typeof statuses)[number];
export type QueueCategory = (typeof categories)[number];

export function isQueueCategory(value: string): value is QueueCategory {
  return categories.some((category) => category === value);
}

export const queueOrder = ['createdAt', 'id'] as const; // descending, before pagination

export type QueueFilters = {
  status: QueueStatus | null;
  category: QueueCategory | null;
  limit: number;
  offset: number;
  cursor: { createdAt: string; id: string } | null;
};

type FilterInput = Partial<Record<keyof QueueFilters, string | null>>;
type FilterResult =
  | { filters: QueueFilters }
  | {
      error:
        | 'invalid_status'
        | 'invalid_category'
        | 'invalid_limit'
        | 'invalid_offset'
        | 'invalid_cursor';
    };

export function parseQueueFilters(input: FilterInput): FilterResult {
  const status = input.status ?? null;
  const category = input.category ?? null;
  const rawLimit = input.limit ?? '20';
  const rawOffset = input.offset ?? '0';
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  if (status !== null && !isQueueStatus(status))
    return { error: 'invalid_status' };
  if (category !== null && !isQueueCategory(category))
    return { error: 'invalid_category' };
  if (!/^\d+$/.test(rawLimit) || limit < 1 || limit > 100)
    return { error: 'invalid_limit' };
  if (!/^\d+$/.test(rawOffset) || offset > 100_000)
    return { error: 'invalid_offset' };
  let cursor = null;
  if (input.cursor != null) {
    const match =
      /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3})(\d{3})Z_([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(
        input.cursor,
      );
    if (!match || input.offset != null || match[1].startsWith('0000'))
      return { error: 'invalid_cursor' };
    const millis = match[1] + 'Z';
    const date = new Date(millis);
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== millis)
      return { error: 'invalid_cursor' };
    cursor = { createdAt: match[1] + match[2] + 'Z', id: match[3] };
  }
  return { filters: { status, category, limit, offset, cursor } };
}

function isQueueStatus(value: string): value is QueueStatus {
  return statuses.some((status) => status === value);
}

export type QueueItem = {
  id: string;
  residentId: string;
  assigneeId: string | null;
  location: string;
  category: QueueCategory;
  description: string;
  status: QueueStatus;
  createdAt: string;
};

export type QueueSelection = QueueFilters & {
  ownerId: string | null;
};

export interface QueueReader {
  /** Apply owner and filters, then the exclusive cursor, then descending order.
   * Return UTC createdAt with six fractional digits to preserve PostgreSQL precision. */
  read(selection: QueueSelection): Promise<QueueItem[]>;
}

export function createRepairQueue(reader: QueueReader) {
  return {
    async list(
      actor: QueueActor,
      filters: QueueFilters,
    ): Promise<{ items: QueueItem[]; nextCursor: string | null }> {
      const items = await reader.read({
        ...filters,
        limit: filters.limit + 1,
        ownerId: actor.role === 'resident' ? actor.id : null,
      });
      const more = items.length > filters.limit;
      const page = items.slice(0, filters.limit);
      const last = page.at(-1);
      const nextCursor = more && last ? `${last.createdAt}_${last.id}` : null;
      return {
        items: page.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt).toISOString(),
        })),
        nextCursor,
      };
    },
  };
}
