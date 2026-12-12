function d1Storage(db) {
  return {
    async read(code) {
      const row = await db.prepare('SELECT revision, body FROM rooms WHERE code = ?').bind(code).first();
      return row ? { revision: row.revision, room: JSON.parse(row.body) } : null;
    },
    async create(room) {
      const cutoff = Date.now() - ROOM_TTL;
      const [, result] = await db.batch([
        db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE updated < ? LIMIT 100)').bind(cutoff),
        db.prepare('INSERT OR IGNORE INTO rooms (code, revision, updated, body) SELECT ?, 0, ?, ? WHERE (SELECT COUNT(*) FROM rooms) < 5000')
          .bind(room.code, room.updated, JSON.stringify(room))
      ]);
      if (!result.meta.changes && !(await this.read(room.code))) throw new Error('Room capacity exhausted');
      return Boolean(result.meta.changes);
    },
    async write({ room, revision }) {
      const result = await db.prepare('UPDATE rooms SET revision = revision + 1, updated = ?, body = ? WHERE code = ? AND revision = ?')
        .bind(room.updated, JSON.stringify(room), room.code, revision).run();
      return Boolean(result.meta.changes);
    }
  };
}

const buckets = new Map();
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};

function respond(data, status = 200) {
  return Response.json(data, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

async function parseRequest(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return {};
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)) || '{}');
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/health' && request.method === 'GET') {
      try {
        await env.DB.prepare('SELECT 1 FROM rooms LIMIT 1').first();
        return respond({ ok: true });
      } catch {
        return respond({ ok: false }, 503);
      }
    }
    if (pathname.startsWith('/api/')) {
      if (request.method !== 'POST') return respond({ error: 'روش نامعتبر است.' }, 405);
      const action = pathname.slice(5);
      if (!allowRequest(buckets, request.headers.get('CF-Connecting-IP') || 'direct', action)) {
        return respond({ error: 'درخواست‌ها زیاد شده. کمی صبر کن.' }, 429);
      }
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) {
        return respond({ error: 'فرمت درخواست نامعتبر است.' }, 415);
      }
      let payload;
      try {
        payload = await parseRequest(request, action==='voice' ? 24000 : 4096);
        if (!payload) return respond({ error: 'درخواست بیش از حد بزرگ است.' }, 413);
      } catch {
        return respond({ error: 'درخواست نامعتبر است.' }, 400);
      }
      try {
        // Keep reads on the primary so polling and compare-and-swap see the latest revision.
        const database = env.DB.withSession?.('first-primary') ?? env.DB;
        const result = await processRoom(action, payload, d1Storage(database));
        return respond(result.body, result.status);
      } catch {
        return respond({ error: 'ذخیره یا بازیابی اتاق فعلاً ممکن نیست.' }, 503);
      }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
    const asset = ASSETS[pathname === '/' ? '/index.html' : pathname];
    if (!asset) return new Response(null, { status: 404, headers });
    const [mime, bytes] = asset;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(bytes), x => x.charCodeAt(0)), {
      headers: { ...headers, 'Content-Type': mime, 'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache' }
    });
  }
};
