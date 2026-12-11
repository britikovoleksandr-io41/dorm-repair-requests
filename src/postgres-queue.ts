import {
  queueOrder,
  type QueueItem,
  type QueueReader,
} from '@dorm/repair-queue';

interface QueueDatabase {
  query(
    operation: string,
    sql: string,
    values: (string | number | null)[],
  ): Promise<{ rows: QueueItem[] }>;
}

const orderColumns = { createdAt: 'created_at', id: 'id' };
const orderBy = queueOrder.map((key) => `${orderColumns[key]} DESC`).join(', ');

export const queueSql = `SELECT id, resident_id AS "residentId", assignee_id AS "assigneeId",
    location, category, description, status,
    to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
  FROM repair_requests
  WHERE ($1::text IS NULL OR resident_id = $1)
    AND ($2::text IS NULL OR status = $2)
    AND ($3::text IS NULL OR category = $3)
    AND ($6::timestamptz IS NULL OR (created_at, id) < ($6::timestamptz, $7::uuid))
  ORDER BY ${orderBy} LIMIT $4 OFFSET $5`;

export function postgresQueueReader(db: QueueDatabase): QueueReader {
  return {
    async read({ ownerId, status, category, limit, offset, cursor }) {
      const { rows } = await db.query('requests.list', queueSql, [
        ownerId,
        status,
        category,
        limit,
        offset,
        cursor?.createdAt ?? null,
        cursor?.id ?? null,
      ]);
      return rows;
    },
  };
}
