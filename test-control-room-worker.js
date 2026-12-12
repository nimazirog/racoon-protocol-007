const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

class FakeD1 {
  constructor() { this.rows = new Map(); }
  withSession() { return this; }
  prepare(sql) {
    const db = this;
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async first() {
        if (/SELECT revision, body FROM rooms WHERE code = \?/.test(sql)) {
          const row = db.rows.get(this.args[0]);
          return row ? { revision: row.revision, body: row.body } : null;
        }
        if (/SELECT 1 FROM rooms LIMIT 1/.test(sql)) return db.rows.size ? { ok: 1 } : null;
        return null;
      },
      async run() {
        if (/UPDATE rooms SET revision = revision \+ 1/.test(sql)) {
          const [updated, body, code, revision] = this.args;
          const row = db.rows.get(code);
          if (!row || row.revision !== revision) return { meta: { changes: 0 } };
          db.rows.set(code, { revision: revision + 1, updated, body });
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
    };
  }
  async batch(statements) {
    const results = [];
    for (const statement of statements) {
      const sql = statement.__sql || statement.sql || '';
      const args = statement.args || [];
      if (/DELETE FROM rooms/.test(sql)) {
        const cutoff = args[0]; let changes = 0;
        for (const [code, row] of this.rows) if (row.updated < cutoff && changes < 100) { this.rows.delete(code); changes++; }
        results.push({ meta: { changes } });
      } else if (/INSERT OR IGNORE INTO rooms/.test(sql)) {
        const [code, updated, body] = args;
        if (!this.rows.has(code) && this.rows.size < 5000) { this.rows.set(code, { revision: 0, updated, body }); results.push({ meta: { changes: 1 } }); }
        else results.push({ meta: { changes: 0 } });
      } else results.push({ meta: { changes: 0 } });
    }
    return results;
  }
}

// Preserve SQL and bound arguments for the fake D1 batch API.
const originalPrepare = FakeD1.prototype.prepare;
FakeD1.prototype.prepare = function(sql) {
  const statement = originalPrepare.call(this, sql);
  const originalBind = statement.bind;
  statement.bind = function(...args) { originalBind.apply(this, args); this.__sql = sql; this.args = args; return this; };
  return statement;
};

async function run() {
  const source = path.join(__dirname, 'dist/server/index.js');
  const temp = path.join(os.tmpdir(), `raccoon-worker-${process.pid}.mjs`);
  fs.copyFileSync(source, temp);
  let worker;
  try {
    worker = (await import(`file://${temp}?v=${Date.now()}`)).default;
    const DB = new FakeD1();
    const env = { DB };
    const request = async (pathName, body, method = 'POST') => {
      const url = `https://raccoon-worker.test${pathName}`;
      const req = new Request(url, method === 'GET' ? { method } : {
        method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'worker-test' }, body: JSON.stringify(body)
      });
      return worker.fetch(req, env);
    };
    const send = async (action, payload, expected = 200) => {
      const response = await request('/api/' + action, payload);
      const body = await response.json();
      assert.equal(response.status, expected, `${action}: ${body.error || JSON.stringify(body)}`);
      return body;
    };
    const code = 'D00DF00', aToken = 'a'.repeat(48), bToken = 'b'.repeat(48);
    const a = await send('slice-create', { code, token: aToken, name: 'A' });
    const b = await send('slice-join', { code, token: bToken, name: 'B' });
    await send('slice-inspect', { code, token: aToken, object: 'documents' });
    await send('slice-inspect', { code, token: bToken, object: 'monitors' });
    const stateA = await send('slice-state', { code, token: aToken });
    const stateB = await send('slice-state', { code, token: bToken });
    assert(stateA.state.clue && !stateA.state.partnerClue);
    assert(stateB.state.clue && !stateB.state.partnerClue);
    const sum = Number(stateA.state.clue.match(/[۰-۹0-9]+/)[0].replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const left = (sum - 1) / 2, right = left + 1;
    await send('slice-set', { code, token: aToken, value: left });
    await send('slice-set', { code, token: bToken, value: right });
    await Promise.all([
      send('slice-confirm', { code, token: aToken }),
      send('slice-confirm', { code, token: bToken })
    ]);
    const final = await send('slice-state', { code, token: aToken });
    assert.equal(final.state.unlocked, true, 'Worker bundle must run server-authoritative simultaneous confirmation');
    assert.equal(Object.hasOwn(final.state, 'targetLeft'), false);
    await send('slice-toggle', { code, token: bToken, object: 'box' });
    await Promise.all([send('slice-trace-read', { code, token: aToken, object: 'drawers' }), send('slice-trace-read', { code, token: bToken, object: 'box' })]);
    assert.equal((await send('slice-state', { code, token: aToken })).state.trace.partnerClue, null);
    const stored = JSON.parse(DB.rows.get(code).body).controlRoom.trace;
    for (let i=0;i<4;i++) await send('slice-trace-step', {code,token:i%2?bToken:aToken,object:stored.order[i]});
    assert.equal((await send('slice-state', {code,token:bToken})).state.trace.done,true);
    const page = await request('/control-room.html', null, 'GET');
    assert.equal(page.status, 200);
    assert((page.headers.get('content-type') || '').includes('text/html'));
    const html = await page.text();
    assert(html.includes('مرکز نظارت') && html.includes('/control-room.js'));
    const image = await request('/assets/control-drawer-front.png', null, 'GET');
    assert.equal(image.status, 200);
    assert((image.headers.get('content-type') || '').includes('image/png'));
    console.log('PASS Worker bundle: built asset route, D1-compatible storage adapter, two authenticated roles, private clues, simultaneous puzzle confirmation, hidden target, second discovery chain, and PNG MIME.');
  } finally { try { fs.unlinkSync(temp); } catch {} }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
