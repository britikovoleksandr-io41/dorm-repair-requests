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
};

type FilterInput = Partial<Record<keyof QueueFilters, string | null>>;
type FilterResult =
  | { filters: QueueFilters }
  | {
      error:
        | 'invalid_status'
        | 'invalid_category'
        | 'invalid_limit'
        | 'invalid_offset';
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
  return { filters: { status, category, limit, offset } };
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
  /** Filter by owner when present and sort by createdAt DESC, id DESC before pagination. */
  read(selection: QueueSelection): Promise<QueueItem[]>;
}

export function createRepairQueue(reader: QueueReader) {
  return {
    async list(
      actor: QueueActor,
      filters: QueueFilters,
    ): Promise<{ items: QueueItem[] }> {
      const items = await reader.read({
        ...filters,
        ownerId: actor.role === 'resident' ? actor.id : null,
      });
      return { items };
    },
  };
}
