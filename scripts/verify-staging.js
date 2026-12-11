import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const {
  STAGING_URL,
  STAGING_RESIDENT_TOKEN: resident,
  STAGING_TECHNICIAN_TOKEN: technician,
  EXPECTED_SHA: sha,
} = process.env;

assert.ok(
  resident && technician && sha && STAGING_URL,
  'Missing staging credentials, URL or SHA',
);
const base = new URL(STAGING_URL);
assert.ok(
  base.protocol === 'https:' ||
    (base.protocol === 'http:' && base.hostname === '127.0.0.1'),
);

async function request(path, token, { method = 'GET', body, key } = {}) {
  const response = await fetch(new URL(path, base), {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...(body && { 'content-type': 'application/json' }),
      ...(key && { 'idempotency-key': key }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(
    response.status,
    key ? 201 : 200,
    `${method} ${path} returned ${response.status}`,
  );
  return response.json();
}

assert.equal((await request('/version')).sha, sha);
assert.equal((await request('/ready')).status, 'ready');
const created = await request('/requests', resident, {
  method: 'POST',
  body: {
    location: 'Staging',
    category: 'other',
    description: 'Automated repair check',
  },
  key: randomUUID(),
});
assert.equal(created.status, 'open');
assert.match(created.id, /^[0-9a-f-]{36}$/);
const path = `/requests/${created.id}`;
const page = await request(
  '/requests?status=open&category=other&limit=100',
  technician,
);
assert.ok(
  page.items.some((item) => item.id === created.id),
  'Missing request in technician queue',
);
const claimed = await request(`${path}/claim`, technician, { method: 'POST' });
assert.equal(claimed.status, 'in_progress');
const resolved = await request(`${path}/resolve`, technician, {
  method: 'POST',
  body: { note: 'Automated check complete' },
});
assert.equal(resolved.status, 'resolved');
const detail = await request(path, resident);
assert.equal(detail.id, created.id);
assert.equal(detail.status, 'resolved');
const history = detail.history.map((event) => event.status);
assert.deepEqual(history, ['open', 'in_progress', 'resolved']);
assert.equal((await request('/version')).sha, sha);
console.log(
  JSON.stringify({
    sha,
    requestId: created.id,
    history,
    queue: true,
    ready: true,
  }),
);
