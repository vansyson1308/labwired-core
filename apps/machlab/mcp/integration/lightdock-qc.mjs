// Node >=22. Run with absolute paths to trusted builds only.
// node lightdock-qc.mjs <apps/machlab/mcp/server.mjs> <cad3d-mcp[.exe]> [output-parent]
// plate-studio must be beside cad3d-mcp. Writes to a unique, isolated directory.
// No application credentials are needed. The trace is replayed by sample index.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdirSync, mkdtempSync, writeFileSync, realpathSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';

const sha=b=>createHash('sha256').update(b).digest('hex');
const samples=[80,49,51,48,52,20,51,49,52,48,80];
const hash=/^[a-f0-9]{64}$/;
function client(cmd,args,cwd){
  const env={};
  for(const k of ['PATH','Path','HOME','USERPROFILE','SystemRoot','WINDIR','TEMP','TMP','TMPDIR','LOCALAPPDATA','LANG','APPDATA','PATHEXT'])
    if(process.env[k])env[k]=process.env[k];
  const child=spawn(cmd,args,{cwd,env,stdio:['pipe','pipe','inherit'],windowsHide:true});
  const lines=createInterface({input:child.stdout});
  const pending=new Map();
  let seq=0, dead;
  const stop=e=>{dead=e; for(const item of pending.values()) item.reject(e); pending.clear()};
  child.on('error',stop);
  child.stdin.on('error',stop);
  child.on('close',code=>stop(Error(cmd+' exited '+code)));
  lines.on('line',line=>{
    try {
      const r=JSON.parse(line);
      assert.equal(r.jsonrpc,'2.0');
      if(r.id===undefined)return;
      const q=pending.get(r.id);
      assert(q,'Unexpected response id');
      if(r.error)q.reject(Error(JSON.stringify(r.error)));else q.resolve(r.result);
    } catch(e){stop(e)}
  });
  const send=obj=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n');
  async function ask(method,params={}){
    if(dead) throw dead;
    const id=++seq;
    let timer;
    try{return await new Promise((resolve,reject)=>{
      pending.set(id,{resolve,reject});
      timer=setTimeout(()=>reject(Error(method+' timeout')),120000);
      send({id,method,params});
    })}finally{clearTimeout(timer);pending.delete(id)}
  }
  return {
    async init(required){
      const info=await ask('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'lightdock-qc',version:'1.0.0'}});
      assert(['2025-06-18','2025-11-25'].includes(info.protocolVersion),'Unsupported protocol');
      send({method:'notifications/initialized'});
      let cursor,names=[],count=0;
      do{assert(++count<=50);const r=await ask('tools/list',cursor?{cursor}:{});names.push(...r.tools.map(t=>t.name));cursor=r.nextCursor}while(cursor);
      for(const t of required)assert(names.includes(t),'Missing tool '+t);
      return info.serverInfo;
    },
    async call(name,args={}){
      const r=await ask('tools/call',{name,arguments:args});
      const text=r.content?.find(x=>x.type==='text')?.text;
      assert(!r.isError,name+' '+text?.slice(0,300));
      return {...(r.structuredContent??JSON.parse(text)),images:(r.content??[]).filter(x=>x.type==='image').map(x=>Buffer.from(x.data,'base64'))};
    },
    async close(){
      if(child.exitCode!==null||child.signalCode||!child.pid)return;
      const closed=once(child,'close').catch(()=>{});
      const kill=setTimeout(()=>child.kill(),5000);
      child.stdin.end();await closed;clearTimeout(kill);
    }
  };
}

export async function check(lab,cad,save){
  const can=await cad.call('cad_capabilities');
  assert.equal(can.lightTrace.schema,'hsa.light-trace');assert.equal(can.lightTrace.version,1);
  const {presets}=await lab.call('lab_list_presets');
  const first=await cad.call('cad_create_lightdock',{name:'LightDock QC'});
  const {project,contentHash,version}=first;
  assert(project&&contentHash&&version!=null);assert.equal(first.status,'meetsRules');
  const results=[];
  for(const [on,off,want] of [[50,50,[0,1,0,1,0,1,0,1,0,1,0]],[40,60,[0,0,0,0,0,1,1,1,1,1,0]]]){
    const preset=presets.find(x=>x.onBelow===on&&x.offAtOrAbove===off)?.id;
    assert(preset,'Missing preset '+on);
    const run=await lab.call('lab_run_light',{preset,samples});
    assert.deepEqual(run.samples,samples);assert.deepEqual(run.outputs,want);
    const x=await lab.call('lab_export_trace',{preset,samples});
    const t=JSON.parse(x.text);
    assert.deepEqual(x.trace,t);assert.equal(sha(x.text),x.sha256);
    for(const [k,v] of Object.entries({source:'labwired-wasm',schema:'hsa.light-trace',version:1,board:'arduino-nano',signal:'PB5',input:'ADC0',initial:0,timebase:'sample-index',onBelow:on,offAtOrAbove:off,samples,outputs:want}))assert.deepEqual(t[k],v,k);
    for(const k of ['engineSha256','boardSha256','elfSha256'])assert.match(t[k],hash);
    assert.equal(run.engineSha256,t.engineSha256);assert.equal(run.boardSha256,t.boardSha256);assert.equal(run.preset.elfSha256,t.elfSha256);
    const v=await lab.call('lab_verify_trace',{trace:t});
    assert.equal(v.ok,true);assert.equal(v.status,'match');
    const bad=structuredClone(t);bad.outputs[6]^=1;
    const neg=await lab.call('lab_verify_trace',{trace:bad});
    assert.equal(neg.ok,false);assert.equal(neg.status,'mismatch');
    const imp=await cad.call('cad_import_light_trace',{json:x.text,sha256:x.sha256});
    assert(imp.trace);assert.equal(imp.sha256,x.sha256);assert.deepEqual(imp.content.outputs,want);
    save('light-'+on+'.json',x.text);
    const seen=[], pictures=[];
    for(let sample=1;sample<=samples.length;sample++){
      const picture=[1,6,11].includes(sample);
      const f=await cad.call('cad_light_frame',{project,trace:imp.trace,sample,stateOnly:!picture});
      assert.equal(f.project,project);assert.equal(f.trace.trace,imp.trace);assert.equal(f.contentHash,contentHash);
      assert.equal(f.frame.sample,sample);assert.equal(f.sensor.reading,samples[sample-1]);
      assert.equal(f.led.element,'status_led');assert.equal(f.led.on,!!want[sample-1],'LED sample '+sample);
      seen.push(Number(f.led.on));
      if(picture){
        const b=f.images[0];assert(b?.length>100);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        const file='led-'+on+'-'+sample+'.png'; save(file,b);pictures.push({sample,file,sha256:sha(b)});
      }
    }
    const changes=seen.flatMap((v,i)=>v!==(seen[i-1]??0)?[i+1]:[]);
    assert.deepEqual(changes,run.changesAt);assert.equal(changes.length,on===40?2:10);
    results.push({preset,trace:imp.trace,sha256:x.sha256,seen,changes,pictures});
  }
  const last=await cad.call('cad_open',{project});
  assert.equal(last.contentHash,contentHash);assert.equal(last.version,version);
  return {project,version,contentHash,results};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [labPath,cadPath,parent='.']=process.argv.slice(2);
  if(!labPath||!cadPath)throw Error('Usage: node lightdock-qc.mjs <lab server.mjs> <cad3d-mcp executable> [output-parent]');
  const lp=realpathSync(labPath), cp=realpathSync(cadPath);
  mkdirSync(parent,{recursive:true});
  const dir=mkdtempSync(join(resolve(parent),'lightdock-qc-'));console.error(dir);
  const save=(name,b)=>writeFileSync(join(dir,name),b);
  const lab=client(process.execPath,[lp],dirname(lp));
  const cad=client(cp,['--data-dir',join(dir,'data')],dirname(cp));
  const report={status:'failed',scope:'MCP frame metadata and PNG presence, not pixel or hardware validation'};
  try{
    report.lab=await lab.init(['lab_run_light','lab_export_trace','lab_verify_trace','lab_list_presets']);
    report.cad=await cad.init(['cad_capabilities','cad_create_lightdock','cad_open','cad_import_light_trace','cad_light_frame']);
    Object.assign(report,await check(lab,cad,save));report.status='passed';
  }catch(e){report.error=e.stack;process.exitCode=1}
  finally{await Promise.all([lab.close(),cad.close()]);save('report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2))}
}
