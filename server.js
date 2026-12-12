const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { processRoom, view, allowRequest, ROOM_TTL } = require('./room');

const rooms = new Map();
const revisions = new Map();
const buckets = new Map();
const root = path.join(__dirname, 'public');
const dataFile = process.env.DATA_FILE || '';

if (dataFile) {
  try {
    for (const room of JSON.parse(fs.readFileSync(dataFile, 'utf8'))) {
      rooms.set(room.code, room);
      revisions.set(room.code, 0);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('Unable to restore the saved sessions', { cause: error });
  }
}

function persist(now = Date.now()) {
  if (!dataFile) return;
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const active = [...rooms.values()].filter(room => now - room.updated < ROOM_TTL);
  const temp = dataFile + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(active), { mode: 0o600, flush: true });
  fs.renameSync(temp, dataFile);
}

function commit(room, revision, previous) {
  rooms.set(room.code, room);
  try {
    persist();
  } catch (error) {
    if (previous) rooms.set(room.code, previous);
    else rooms.delete(room.code);
    throw error;
  }
  revisions.set(room.code, revision);
  return true;
}

const storage = {
  read(code) {
    const room = rooms.get(code);
    return room ? { room: structuredClone(room), revision: revisions.get(code) } : null;
  },
  create(room) {
    for (const [code, existing] of rooms) {
      if (Date.now() - existing.updated < ROOM_TTL) continue;
      rooms.delete(code);
      revisions.delete(code);
    }
    if (rooms.has(room.code)) return false;
    if (rooms.size >= 5000) throw new Error('Room capacity exhausted');
    return commit(room, 0);
  },
  write({ room, revision }) {
    if (revisions.get(room.code) !== revision) return false;
    return commit(room, revision + 1, rooms.get(room.code));
  }
};

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function body(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
    else return null;
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const commonHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const server = http.createServer(async (req, res) => {
  for (const [key, value] of Object.entries(commonHeaders)) res.setHeader(key, value);
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    return json(res, 400, { error: 'درخواست نامعتبر است.' });
  }
  if (url.pathname === '/health' && req.method === 'GET') return json(res, 200, { ok: true });
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'POST') return json(res, 405, { error: 'روش نامعتبر است.' });
    const action = url.pathname.slice(5);
    if (!allowRequest(buckets, req.socket.remoteAddress, action)) {
      return json(res, 429, { error: 'درخواست‌ها زیاد شده. کمی صبر کن.' });
    }
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
      return json(res, 415, { error: 'فرمت درخواست نامعتبر است.' });
    }
    let payload;
    try {
      payload = await body(req, action==='voice' ? 24000 : 4096);
      if (!payload) return json(res, 413, { error: 'درخواست بیش از حد بزرگ است.' });
    } catch {
      return json(res, 400, { error: 'درخواست نامعتبر است.' });
    }
    try {
      const result = await processRoom(action, payload, storage);
      return json(res, result.status, result.body);
    } catch {
      return json(res, 503, { error: 'ذخیره یا بازیابی اتاق فعلاً ممکن نیست.' });
    }
  }
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  const filename = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
  const contentType = mime[path.extname(filename)];
  if (!filename.startsWith(root + path.sep) || !contentType || !fs.existsSync(filename)) return res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': /\.(webp|png|svg)$/.test(filename) ? 'public, max-age=86400' : 'no-cache'
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filename).pipe(res);
});

if (require.main === module) server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Raccoon Protocol ready'));
module.exports = { server, rooms, view, commonHeaders, buckets };
