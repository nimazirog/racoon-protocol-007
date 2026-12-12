import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const lib = name => read(name).replace(/^const .*require\([^\n]+\n/gm, '').replace(/^module\.exports\s*=.*$/m, '');
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json; charset=utf-8'
};
const files = readdirSync(new URL('public/', root), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && mime[extname(entry.name)]);
const assets = Object.fromEntries(files.map(entry => {
  const filename = resolve(entry.parentPath, entry.name);
  return [filename.slice(root.pathname.length + 6), [mime[extname(filename)], readFileSync(filename).toString('base64')]];
}));
if (!assets['/index.html'] || !assets['/app.js']) throw new Error('Missing game assets');
const deterministicRandomRange = `const randomSource={randomInt(min,max){const range=max-min, buf=new Uint32Array(1), limit=Math.floor(2**32/range)*range;do crypto.getRandomValues(buf);while(buf[0]>=limit);return min+buf[0]%range;}};\n`;
const server = [deterministicRandomRange, lib('game.js').replace('crypto.randomInt','randomSource.randomInt'),
  lib('guide.js'), lib('hunt.js'), lib('survey.js'), lib('workshop.js'), lib('echo.js'), lib('film.js'), lib('tray.js'), lib('narrative.js'), lib('collaboration.js'), lib('tandem.js'), lib('alternate.js'), lib('director.js'), lib('scene-play.js'), lib('control-room.js'), lib('room.js'), 'const ASSETS=Object.assign(Object.create(null),'+JSON.stringify(assets)+');', read('worker/storage.mjs')].join('\n');
mkdirSync(new URL('dist/server/', root), { recursive: true });
writeFileSync(new URL('dist/server/index.js', root), server);
