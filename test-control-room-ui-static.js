const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'public');
const html = fs.readFileSync(path.join(root, 'control-room.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'control-room.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'control-room.js'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
for (const id of ['lobby-screen','create-form','join-form','game-screen','scene-frame','scene-world','hotspots','inspect-object','dial-control','confirm-dial','private-clue','partner-clue','drawer-lab','drawer-viewport','raccoon-line','private-note','chat-log','room-voice','connection-status','trace-card','trace-read','trace-step','trace-share','trace-hint','trace-reward']) {
  assert(ids.includes(id), `missing required UI element #${id}`);
}
for (const action of ['slice-create','slice-join','slice-state','slice-inspect','slice-toggle','slice-pull','slice-set','slice-confirm','slice-share','slice-hint','slice-mark','slice-note','slice-chat','slice-reset','slice-trace-read','slice-trace-step','slice-trace-share','slice-trace-hint']) {
  assert(js.includes(`'${action}'`), `client does not call ${action}`);
}
for (const asset of ['room-control.webp','11-whisper.webp','control-drawer-front.png']) {
  assert(fs.existsSync(path.join(root, 'assets', asset)), `missing asset ${asset}`);
}
assert(html.includes('/assets/room-control.webp'), 'original room artwork must be used');
assert(html.includes('/voice.js') && html.includes('/foley.js'), 'existing voice and foley modules must be wired');
assert(js.includes('new RoomVoice') && js.includes('RaccoonFoley'), 'voice and local sound controllers must be connected');
assert(!/https?:\/\//i.test(html + css + js), 'vertical slice must not call external hosts');
assert(!/targetLeft|targetRight|targetSum/.test(js), 'puzzle solution must remain server-side');
assert(css.includes('@media(max-width:760px)') && css.includes('@media(max-width:390px)'), 'mobile layouts are required');
assert(css.includes('prefers-reduced-motion') && css.includes(':focus-visible'), 'accessibility motion and focus styles are required');
assert(css.includes('touch-action:none') && css.includes('min-height:44px') && css.includes('width:44px;height:44px'), 'touch interaction and 44px hotspot target sizing are required');
const image = fs.statSync(path.join(root, 'assets', 'room-control.webp'));
assert(image.size > 10000, 'cinematic room asset appears unexpectedly small');
console.log(`PASS control-room UI static audit: ${ids.length} unique IDs, all API actions, 3 local art assets, server-only puzzle target, responsive/mobile styles, keyboard focus and reduced-motion support`);
