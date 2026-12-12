'use strict';
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function freePort(){
  const server=net.createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));
  return port;
}
async function waitReady(base, child){
  const until=Date.now()+8000;
  while(Date.now()<until){
    if(child.exitCode!==null)throw new Error('server exited before ready');
    try{const r=await fetch(base+'/health');if(r.ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,80));
  }
  throw new Error('server readiness timeout');
}
function start(port,dataDir){
  const child=spawn(process.execPath,['scripts/start-persistent.js'],{cwd:__dirname,env:{...process.env,PORT:String(port),DATA_DIR:dataDir,DATA_FILE:''},stdio:['ignore','pipe','pipe']});
  let logs='';child.stdout.on('data',x=>logs+=x);child.stderr.on('data',x=>logs+=x);
  child.logs=()=>logs;
  return child;
}
async function stop(child){
  if(child.exitCode!==null)return;
  child.kill('SIGTERM');
  await new Promise(resolve=>{const t=setTimeout(resolve,1500);child.once('exit',()=>{clearTimeout(t);resolve();});});
}
async function post(base,action,payload){
  const response=await fetch(base+'/api/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  const body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));
  return body;
}
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'raccoon-live-'));
  const dataFile=path.join(dir,'rooms.json');
  const port=await freePort(),base=`http://127.0.0.1:${port}`;
  let child=start(port,dir);
  try{
    await waitReady(base,child);
    const [home,control,manifest,worker,icon]=await Promise.all([
      fetch(base+'/'),fetch(base+'/control-room.html'),fetch(base+'/manifest.webmanifest'),fetch(base+'/sw.js'),fetch(base+'/assets/icon-192.png')
    ]);
    for(const r of [home,control,manifest,worker,icon])assert.equal(r.status,200);
    assert.match(manifest.headers.get('content-type'),/application\/manifest\+json/);
    assert.match(icon.headers.get('content-type'),/image\/png/);
    assert.match(await home.text(),/manifest\.webmanifest/);
    const firstToken='a'.repeat(48),secondToken='b'.repeat(48),code='A1B2C3D';
    const first=await post(base,'create',{name:'کارآگاه اول',code,token:firstToken});
    assert.equal(first.state.role,0);
    assert.equal(first.state.total,15);
    assert.equal(first.state.partner,null);
    const second=await post(base,'join',{name:'کارآگاه دوم',code,token:secondToken});
    assert.equal(second.state.role,1);
    assert.equal(second.state.partner,'کارآگاه اول');
    assert.equal(fs.existsSync(dataFile),true,'persistent room file not written');
    await stop(child);child=null;
    child=start(port,dir);
    await waitReady(base,child);
    const resumed=await post(base,'state',{code,token:firstToken});
    assert.equal(resumed.state.me,'کارآگاه اول');
    assert.equal(resumed.state.partner,'کارآگاه دوم');
    assert.equal(resumed.state.total,15);
    assert.equal(resumed.state.index,0);
    console.log('PASS live Node server: main and side-mode pages, PWA manifest/icons/service worker MIME, two independent players, 15-stage campaign, durable room restore after process restart');
  }catch(error){
    console.error(error,child?.logs?.()||'');process.exitCode=1;
  }finally{
    if(child)await stop(child);
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
