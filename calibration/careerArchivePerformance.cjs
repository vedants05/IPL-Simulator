const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const {app, BrowserWindow} = require("electron");
const ts = require("typescript");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ipl-storage-check-"));
app.setPath("userData", profile);
const server = http.createServer((_, res) => res.end("<!doctype html><title>Storage check</title>"));
function browserModule(file) {
  const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
  const js = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022}}).outputText;
  return "(()=>{ const exports={};" + js + "; return exports; })()";
}

async function check(parts, social) {
  const expect = (condition, message) => { if (!condition) throw new Error(message); };
  function open(name, version, upgrade) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name,version);
      request.onupgradeneeded = () => upgrade(request.result);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  function insert(db, name, write) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction(name,"readwrite");
      write(tx.objectStore(name));
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  }
  const db = await open("career",1,db => db.createObjectStore("saves"));
  const active = "active";
  const state = {saveId:"a",userTeamId:"MI",currentDate:"2038-05-20",currentSeason:2038,
    players:Array.from({length:4000},(_,i)=>({id:i,history:Array.from({length:12},(_,year)=>({runs:i,year}))})),
    careerSeasonArchives:Array.from({length:12},(_,i)=>({season:2027+i}))};
  const legacy = {state:{state,version:5},local_storage:{"ipl-a":"side"},updated_at:"2038-05-20"};
  await insert(db,"saves",store=>{
    store.put(JSON.stringify(legacy),"ipl-local-save:a");
    store.put(JSON.stringify(legacy.state),active);
  });
  expect((await parts.listCareerSummaries(db))[0].id==="a","legacy listing");
  expect((await parts.readCareerSlot(db,"ipl-local-save:a")).state.state.currentDate===state.currentDate,"legacy read");
  expect((await parts.readCareerSlot(db,active,false)).state.version===5,"legacy active save");
  const get = IDBObjectStore.prototype.get, put = IDBObjectStore.prototype.put;
  const writes=[],reads=[];
  IDBObjectStore.prototype.get = function(key){reads.push(key);return get.call(this,key);};
  IDBObjectStore.prototype.put = function(value,key){writes.push({key,bytes:typeof value==="string"?value.length:0});return put.call(this,value,key);};
  try {
    await parts.listCareerSummaries(db);
    expect(!reads.includes("ipl-local-save:a"),"picker reopened a full legacy slot");
    await parts.writeCareerParts(db,active,{state,version:5},legacy.local_storage);
    expect((await parts.listCareerSummaries(db))[0].size_bytes===new Blob([JSON.stringify(await parts.readCareerSlot(db,"ipl-local-save:a"))]).size,"save size changed");
    const initialBytes=writes.reduce((s,w)=>s+w.bytes,0);
    const next={...state,currentDate:"2038-05-21"};
    writes.length=0;
    await parts.writeCareerParts(db,active,{state:next,version:5},legacy.local_storage);
    const fields=writes.filter(w=>Array.isArray(w.key)&&w.key[0]==="career-part");
    expect(fields.length===1 && fields[0].key[3]==="currentDate","unmodified career fields rewritten");
    const hydrated = await parts.readCareerSlot(db,active,false);
    writes.length = 0;
    await parts.writeCareerParts(db,active,{state:{...hydrated.state.state,currentDate:"2038-05-22"},version:5},legacy.local_storage);
    expect(!writes.some(w=>Array.isArray(w.key) && ["players","careerSeasonArchives"].includes(w.key[3])),"first save after hydration rewrote unchanged history");
    const bad={};bad.self=bad;
    let aborted=false;
    try {await parts.writeCareerParts(db,active,{state:{...next,currentDate:"invalid",bad}},{});} catch { aborted=true; }
    expect(aborted && (await parts.readCareerSlot(db,active)).state.state.currentDate==="2038-05-22","partial save after failed write");
    const b={saveId:"b",userTeamId:"CSK",currentDate:"2027-04-01"};
    await parts.writeCareerParts(db,active,{state:b},{});
    const old=await parts.readCareerSlot(db,"ipl-local-save:a");
    expect(old.state.state.players.length===4000 && old.local_storage["ipl-a"]==="side","switch did not preserve old slot");
    expect((await parts.readCareerSlot(db,active)).state.state.saveId==="b","wrong active career");
    await parts.deleteCareerSlot(db,"a",active);
    expect((await parts.listCareerSummaries(db)).length===1,"deleted career still listed");
    window.saveMeasurement={initialBytes,dateOnlyBytes:fields[0].bytes};
  } finally {IDBObjectStore.prototype.put=put;IDBObjectStore.prototype.get=get;db.close();}

  const legacyDb=await open("im27-social",2,db=>{db.createObjectStore("posts").createIndex("save","saveId");db.createObjectStore("threads");});
  const root=i=>({id:"p"+String(i).padStart(4,"0"),platform:"x",username:"MI",comment:"archive "+i,tag:"Stats",publishedAt:"2032-04-01"});
  await insert(legacyDb,"posts",store=>{
    for(let i=0;i<2000;i++) {const post=root(i);store.put({saveId:"a",post},["a",post.id]);}
    const post={...root(0),id:"note",rootId:"p0000",parentId:"p0000",authorKind:"manager"};
    store.put({saveId:"a",post},["a",post.id]);
    const response={...post,id:"answer",parentId:"note",authorKind:"fan",respondsToManager:true};
    store.put({saveId:"a",post:response},["a","answer"]);
    store.put({saveId:"b",post:root(3)},["b","p0003"]);
  });
  legacyDb.close();
  const page=await social.readSocialFeedPage("a","x","2032-04-02");
  expect(page.posts.length===48 && page.posts.every(p=>!p.parentId),"unbounded first page or replies in timeline");
  const ids=new Set(page.posts.map(p=>p.id));
  let next=page.next;
  while(next){const result=await social.readSocialFeedPage("a","x","2032-04-02",next);for(const p of result.posts){expect(!ids.has(p.id),"duplicate paginated post");ids.add(p.id);}next=result.next;}
  expect(ids.size===2000,"missing page of posts with identical dates");
  expect((await social.readSocialIds("a",["p0000"]))[0].id==="p0000","old bookmark missing");
  expect((await social.searchSocialRoots("a",{kind:"player",id:"test",label:"0"},p=>p.comment==="archive 0")).length===1,"old search failed");
  const matchPost = {...root(9),id:"match:2032:fixture-7:score",teamIds:["CSK"],comment:"A. Mhatre hit a six",evidence:{playerId:"ayush-mhatre"}};
  await social.publishSocialPosts("a",[matchPost]);
  for (const target of [{kind:"player",id:"ayush-mhatre",label:"A Mhatre"},{kind:"team",id:"CSK",label:"Chennai"},{kind:"match",id:"2032:fixture-7",label:"CSKvsMI"}]) {
    const hits = await social.searchSocialRoots("a",target,() => true);
    expect(hits.length === 1 && hits[0].id === matchPost.id,"indexed search returned wrong or duplicate hits");
  }
  expect((await social.readSocialActivity("a","manager","2032-04-02"))[0].id==="note","manager profile missing reply");
  expect((await social.readResponseIds("a","2032-04-02"))[0]==="answer","notification missing");
  expect((await social.readThreadReplies("a","p0000")).length===2,"thread replies missing");
  expect((await social.readEngagementCounts("a",["p0000"],"2032-04-02")).p0000.join(",")==="0,1,1","engagement counts incorrect");
  expect((await social.readSocialFeedPage("a","x","2030-01-01")).posts.length===0,"future posts in feed");
  expect((await social.readSocialFeedPage("b","x","2032-04-02")).posts.length===1,"leaked another career");
  return {...window.saveMeasurement,firstPage:page.posts.length,totalRoots:ids.size};
}
app.whenReady().then(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}});
  await win.loadURL("http://127.0.0.1:"+server.address().port);
  const data=await win.webContents.executeJavaScript("("+check.toString()+")("+browserModule("lib/storage/careerParts.ts")+","+browserModule("lib/logic/socialPublication.ts")+")");
  assert.ok(data.initialBytes>1000000);
  console.log("PASS",JSON.stringify(data));
  win.destroy();server.close();app.quit();
}).catch(e=>{console.error(e);server.close();app.exit(1);});
