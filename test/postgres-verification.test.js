import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { actors } from './actors.js';
import { client, repairJourney } from './api-scenario.js';
import { prepareDatabase } from './database-fixture.js';
import { startChild } from './start-child.js';

test(
  'PostgreSQL API works, correlates SQL results, survives lost source',
  { timeout: 20000 },
  async (t) => {
    const pool = await prepareDatabase(t);
    const { base, records } = await startChild(t);
    const call = client(base);
    const { resident, technician, otherTech } = actors;
    const journey = await repairJourney(call, randomUUID());
    const body = {
      location: 'Підвал',
      category: 'plumbing',
      description: 'Розхитана труба',
    };
    const create = { method: 'POST', actor: resident, key: randomUUID(), body };
    const bad = await call(400, '/requests', {
      ...create,
      body: { ...body, description: ' ' },
    });
    assert.equal(bad.value.error, 'invalid_description');

    const creation = await Promise.all(
      [201, 200].map(async () => {
        const response = await fetch(`${base}/requests`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${resident.token}`,
            'content-type': 'application/json',
            'idempotency-key': create.key,
          },
          body: JSON.stringify(body),
        });
        return { status: response.status, request: await response.json() };
      }),
    );
    assert.deepEqual(creation.map(({ status }) => status).sort(), [200, 201]);
    const id = creation[0].request.id;
    assert.ok(id);
    assert.equal(creation[1].request.id, id);

    const claims = await Promise.all(
      [technician, otherTech].map((actor) =>
        fetch(`${base}/requests/${id}/claim`, {
          method: 'POST',
          headers: { authorization: `Bearer ${actor.token}` },
        }),
      ),
    );
    assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 409]);
    const winner = claims[0].status === 200 ? technician : otherTech;
    await pool.query(`
    CREATE FUNCTION test_reject_note() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.note = 'forbidden_test_note' THEN RAISE EXCEPTION 'injected event failure'; END IF;
      RETURN NEW;
    END
    $$;
    CREATE TRIGGER test_reject_note BEFORE INSERT ON request_events
      FOR EACH ROW EXECUTE FUNCTION test_reject_note();
  `);
    try {
      await call(500, `/requests/${id}/resolve`, {
        method: 'POST',
        actor: winner,
        body: { note: 'forbidden_test_note' },
      });
      const { value } = await call(200, `/requests/${id}`, { actor: resident });
      assert.equal(value.status, 'in_progress');
      assert.equal(value.history.length, 2);
      assert.equal(value.history[1].actorId, winner.id);
    } finally {
      await pool.query(
        'DROP TRIGGER test_reject_note ON request_events; DROP FUNCTION test_reject_note()',
      );
    }

    for (const limit of [1, 20]) {
      const queue = await call(200, `/requests?limit=${limit}`, {
        actor: technician,
      });
      const byRequest = () =>
        records.filter((row) => row.businessProcessId === queue.processId);
      for (
        let attempt = 0;
        attempt < 50 && !byRequest().some((row) => row.event === 'http.finish');
        attempt++
      ) {
        await delay(10);
      }
      const entries = byRequest();
      assert.ok(entries.some((row) => row.event === 'http.finish'));
      const count = queue.value.items.length;
      if (limit === 1) assert.equal(count, 1);
      else assert.ok(count >= 2);
      assert.deepEqual(
        entries
          .filter((row) => row.event === 'db.query.finish')
          .map(({ operation, rows }) => [operation, rows]),
        [['requests.list', count + Number(queue.value.nextCursor !== null)]],
        'one SELECT for the entire page, regardless of its size',
      );
    }
    const requestRecords = records.filter(
      (entry) => entry.businessProcessId === journey.processId,
    );
    assert.ok(requestRecords.length > 8);
    for (const record of requestRecords) {
      assert.deepEqual(record.initiator, {
        id: resident.id,
        role: resident.role,
      });
    }
    assert.ok(
      requestRecords.some(
        (row) =>
          row.event === 'db.query.finish' &&
          row.operation === 'events.append' &&
          row.rows === 1,
      ),
    );
    assert.ok(
      records.some(
        (row) =>
          row.event === 'db.query.finish' &&
          row.operation === 'transaction.rollback',
      ),
    );
    // Hold an exclusive lock long enough to go through PostgreSQL's real statement timeout.
    const locked = await pool.connect();
    try {
      await locked.query(
        'BEGIN; LOCK TABLE repair_requests IN ACCESS EXCLUSIVE MODE',
      );
      const failure = await call(503, '/requests', { actor: technician });
      assert.equal(failure.value.error, 'database_unavailable');
    } finally {
      await locked.query('ROLLBACK');
      locked.release();
    }
    assert.ok(
      (await call(200, '/requests', { actor: technician })).value.items
        .length >= 2,
    );
  },
);

test('queue validates filters and breaks timestamp ties before pagination', async (t) => {
  const pool = await prepareDatabase(t);
  const actor = { ...actors.resident, id: randomUUID() };
  await pool.query('INSERT INTO users (id, role) VALUES ($1,$2)', [
    actor.id,
    actor.role,
  ]);
  const { base } = await startChild(t, {
    ACTOR_TOKENS: JSON.stringify([actor]),
  });
  const call = client(base);
  for (const [key, value] of [
    ['status', 'closed'],
    ['category', 'unknown'],
    ['limit', '0'],
    ['limit', '101'],
    ['offset', '-1'],
    ['offset', '100001'],
    ['offset', '1e2'],
    ['cursor', 'broken'],
    ['cursor', '2026-02-31T00:00:00.999999Z_' + randomUUID()],
  ]) {
    const response = await call(400, `/requests?${key}=${value}`, { actor });
    assert.equal(response.value.error, `invalid_${key}`);
  }
  const ids = [randomUUID(), randomUUID()].sort().reverse();
  for (const id of [...ids].reverse()) {
    await pool.query(
      `INSERT INTO repair_requests
        (id,resident_id,idempotency_key,location,category,description,created_at)
        VALUES ($1,$2,$3,'Room','other','Test', '2026-01-01T00:00:00.123456Z')`,
      [id, actor.id, randomUUID()],
    );
  }
  for (const [offset, id] of ids.entries()) {
    const { value } = await call(
      200,
      `/requests?category=other&status=open&limit=1&offset=${offset}`,
      { actor },
    );
    assert.deepEqual(
      value.items.map((row) => row.id),
      [id],
    );
  }
  const first = await call(200, '/requests?limit=1', { actor });
  const cursor = encodeURIComponent(first.value.nextCursor);
  const second = await call(200, `/requests?limit=1&cursor=${cursor}`, {
    actor,
  });
  assert.deepEqual(
    second.value.items.map((row) => row.id),
    [ids[1]],
  );
  assert.equal(second.value.nextCursor, null);
});
