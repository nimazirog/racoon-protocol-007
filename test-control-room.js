const assert = require('node:assert/strict');
const { server, rooms } = require('./server');
const { controlRoomNew } = require('./control-room');

const token = ch => ch.repeat(48);
const id = ch => ch.repeat(24);

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const base = `${origin}/api/`;
  for (const [url, type] of [['/control-room.html','text/html'],['/control-room.css','text/css'],['/control-room.js','javascript'],['/assets/room-control.webp','image/webp'],['/assets/control-drawer-front.png','image/png']]) {
    const response = await fetch(origin + url);
    assert.equal(response.status, 200, `static asset ${url}`);
    assert((response.headers.get('content-type') || '').includes(type), `MIME for ${url}`);
  }
  const call = async (action, payload, expected = 200) => {
    const response = await fetch(base + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    const body = await response.json();
    assert.equal(response.status, expected, `${action}: ${body.error || JSON.stringify(body)}`);
    return body;
  };
  try {
    for (let left = 1; left <= 4; left++) {
      const puzzle = controlRoomNew(left);
      const solutions = [];
      for (let x = 0; x <= 5; x++) for (let y = 0; y <= 5; y++) if (x + y === puzzle.targetSum && y === x + 1) solutions.push([x, y]);
      const sumOnly = [];
      for (let x = 0; x <= 5; x++) for (let y = 0; y <= 5; y++) if (x + y === puzzle.targetSum) sumOnly.push([x, y]);
      const relationOnly = [];
      for (let x = 0; x <= 5; x++) for (let y = 0; y <= 5; y++) if (y === x + 1) relationOnly.push([x, y]);
      assert.deepEqual(solutions, [[left, left + 1]], 'combined role constraints must have one unique solution');
      assert(sumOnly.length > 1 && relationOnly.length > 1, 'neither role clue alone should uniquely solve the mechanism');
    }
    const code = 'A1B2C3D', aToken = token('a'), bToken = token('b');
    const a = await call('slice-create', { code, token: aToken, name: 'A' });
    assert.equal(a.role, 0);
    assert.equal(a.state.role, 0);
    assert.equal(a.state.partnerName, null);
    const retryCreate = await call('slice-create', { code, token: aToken, name: 'A' });
    assert.equal(retryCreate.token, aToken, 'create retry is idempotent');
    const b = await call('slice-join', { code, token: bToken, name: 'B' });
    assert.equal(b.role, 1);
    assert.equal(b.state.partnerName, 'A');

    const authA = { code, token: aToken }, authB = { code, token: bToken };
    await call('slice-inspect', { ...authA, object: 'documents', requestId: id('1') });
    let stateA = (await call('slice-state', authA)).state;
    let stateB = (await call('slice-state', authB)).state;
    assert(stateA.clue && stateA.clue.includes('مجموع دو نشانگر'));
    assert.equal(stateB.clue, null, 'A private clue is hidden from B');
    assert.equal(stateB.partnerClue, null, 'unshared clue is not exposed');
    assert.equal(JSON.stringify(stateA).includes('targetLeft'), false);
    assert.equal(JSON.stringify(stateA).includes('targetRight'), false);
    assert.equal(JSON.stringify(stateA).includes('targetSum'), false);

    await call('slice-inspect', { ...authB, object: 'documents' });
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateB.clue, null, 'wrong role cannot claim the other private clue');
    await call('slice-inspect', { ...authB, object: 'monitors' });
    stateB = (await call('slice-state', authB)).state;
    assert(stateB.clue && stateB.clue.includes('نشانگر سمت راست'));
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.partnerClue, null, 'B clue remains private until consent');

    await call('slice-hint', { ...authA, level: 1 });
    stateA = (await call('slice-state', authA)).state;
    assert(stateA.hint && stateA.hintLevel === 1);
    await call('slice-hint', { ...authA, level: 3 }, 400);
    await call('slice-hint', { ...authA, level: 2 });
    await call('slice-hint', { ...authA, level: 3 });
    await call('slice-confirm', authA); // clue sharing is optional; the server does not reveal the private clue
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.confirmed, true);
    await call('slice-share', authB);
    stateA = (await call('slice-state', authA)).state;
    assert(stateA.partnerClue && stateA.partnerClue.includes('نشانگر سمت راست'));
    await call('slice-share', authA);
    stateB = (await call('slice-state', authB)).state;
    assert(stateB.partnerClue && stateB.partnerClue.includes('مجموع دو نشانگر'));

    await call('slice-note', { ...authA, text: 'یادداشت خصوصی A' });
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateB.notes, '', 'private note does not leak');
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.notes, 'یادداشت خصوصی A');

    await call('slice-mark', { ...authA, object: 'globe' });
    stateB = (await call('slice-state', authB)).state;
    assert(stateB.objects.find(o => o.id === 'globe').markedByPartner);
    await call('slice-chat', { ...authA, text: 'سرنخ رو دیدی؟' });
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateB.chat.at(-1).text, 'سرنخ رو دیدی؟');
    await call('slice-chat', { ...authA, text: 'x'.repeat(300) });
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.chat.at(-1).text.length, 240);

    await call('slice-toggle', { ...authA, object: 'lamp', requestId: id('2') });
    await call('slice-toggle', { ...authA, object: 'lamp', requestId: id('2') });
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateB.lampOn, true, 'idempotent retry must not toggle twice');
    await call('slice-toggle', { ...authB, object: 'globe' });
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.globeRotation, 1);
    await call('slice-pull', { ...authA, value: 100 });
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.drawerProgress, 0, 'locked drawer remains closed');

    const sum = Number(stateA.clue.match(/([۰-۹0-9]+)\s*باشد/)?.[1].replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const left = (sum - 1) / 2, right = left + 1;
    assert(Number.isInteger(left) && left >= 1 && left <= 4);
    await call('slice-set', { ...authA, value: Math.min(5, left + 1) });
    await call('slice-set', { ...authB, value: right });
    await Promise.all([call('slice-confirm', authA), call('slice-confirm', authB)]);
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.unlocked, false, 'wrong combination cannot unlock');
    assert.equal(stateA.attempts, 1);
    assert.deepEqual(stateA.players.map(p => p.ready), [false, false], 'wrong attempt resets confirmations');

    await call('slice-set', { ...authA, value: left });
    await call('slice-set', { ...authB, value: right });
    await Promise.all([call('slice-confirm', authA), call('slice-confirm', authB)]);
    stateA = (await call('slice-state', authA)).state;
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateA.unlocked, true);
    assert.equal(stateB.unlocked, true);
    assert.equal(stateA.drawerProgress, 100);
    assert(stateA.reward && stateB.reward);
    assert.equal(JSON.stringify(stateA).includes('targetLeft'), false);
    await call('slice-pull', { ...authB, value: 0 });
    stateB = (await call('slice-state', authB)).state;
    assert.equal(stateB.drawerProgress, 0, 'unlocked drawer can close');
    await call('slice-pull', { ...authA, value: 100 });
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.drawerProgress, 100, 'unlocked drawer can reopen');
    await call('slice-toggle', { ...authA, object: 'box' });
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.boxOpen, true);
    await call('slice-set', { ...authA, value: left }, 409);
    await call('slice-reset', authB, 403);
    await call('slice-reset', authA);
    stateA = (await call('slice-state', authA)).state;
    assert.equal(stateA.unlocked, false);
    assert.equal(stateA.clue, null);

    await call('slice-state', { ...authA, token: token('c') }, 403);
    const oldRoom = await call('create', { name: 'main game' });
    await call('slice-join', { code: oldRoom.state.code, token: token('d'), name: 'slice' }, 409);
    console.log('PASS control-room vertical slice: puzzle uniqueness and asymmetric clue fairness, static page/CSS/JS/art routes and MIME, two authenticated roles, private clues and explicit sharing, progressive hints, role-owned dials, simultaneous confirm, wrong-attempt recovery, server-authoritative unlock, drawer/box state, replay, private notes, chat, markers, shared object states, idempotency and legacy-room isolation');
  } finally {
    for (const [code, room] of rooms) if (room.controlRoom) rooms.delete(code);
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
