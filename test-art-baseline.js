const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const path=require('node:path');
// Pinned approved Beta 21 backgrounds. Change only after side-by-side artistic review and user approval of style changes.
const baseline={
  "room-hall.webp": "419231a0b4fc05040cff7af87b5e325fe0c9bfed0297d657ee5cfacda9c7772c",
  "room-control.webp": "f8cfb0a111ed486f7101b5c7841efe46c4c8095156e3e76b1e84bd7607f35103",
  "room-kitchen.webp": "6dfce4141d1bba31631d7bd07c2aafdaf0b885265d8ee26e05c77a6d838fcbb8",
  "room-cinema.webp": "32d6372d4dcf5f025f1db1a5687519e74cad83d7e77ed29f6032eb7a41bcf68e",
  "room-vault.webp": "f54b235348f299abffc0d0776771b115ed004466b9d838f7897e10c17908cd25",
  "room-lab.webp": "52fc5cac098b2aaafbddca3d8ffd88e32fff22235efd115bd54d2e15b0002131",
  "room-hideout.webp": "1138317d2a9bf2adb4add45b15cc1dd89a24b0bf43c40a55bd86b3f7a1a5f814",
  "room-final.webp": "d526ede13f653df80d7b36ed0642d183653adae4fecc92b292dbc06b8cc20fae"
};
for(const [file,expected] of Object.entries(baseline)){
 const bytes=readFileSync(path.join(__dirname,'public/assets',file));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,`Unreviewed room art change: ${file}`);
}
const art=readFileSync(path.join(__dirname,'public/art.js'),'utf8');
assert(!/kitchen-detail-|cinema-detail-|hideout-detail-/.test(art));
console.log('PASS all eight approved backgrounds byte-identical; rejected closeup mappings removed');
