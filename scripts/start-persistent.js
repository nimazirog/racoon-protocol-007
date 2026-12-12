'use strict';
const fs = require('node:fs');
const path = require('node:path');
const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
fs.mkdirSync(dataDir, {recursive:true, mode:0o700});
process.env.DATA_FILE ||= path.join(dataDir, 'rooms.json');
const {server} = require('../server');
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Raccoon Protocol ready on port ${port}; persistent sessions: ${process.env.DATA_FILE}`);
});
