import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const expected=Buffer.from("%PDF-1.4\nfixture-only\n");
const sha=createHash("sha256").update(expected).digest("hex");
const mock=`
import {appendFileSync} from "node:fs";
globalThis.fetch=async(url)=>{
 const year=String(url).includes("1405")?1405:1406;
 appendFileSync(process.env.CALLS,String(year)+"\\n");
 const kind=JSON.parse(process.env.CASE)[year];
 if(kind==="network")throw Error("offline fixture");
 if(kind==="403")return new Response("denied",{status:403});
 if(kind==="html")return new Response("<html>not PDF</html>",{headers:{"content-type":"text/html"}});
 if(kind==="short")return new Response("%PD");
 if(kind==="large-header")return new Response("%PDF-1.4",{headers:{"content-length":"15000001"}});
 if(kind==="large-stream")return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(Buffer.from("%PDF-")));c.enqueue(new Uint8Array(15000000));c.close();}}));
 if(kind==="split")return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(Buffer.from("%P")));c.enqueue(new Uint8Array(Buffer.from("DF-1.4\\nfixture-only\\n")));c.close();}}));
 if(kind==="changed")return new Response("%PDF-1.4\\nchanged\\n");
 return new Response("%PDF-1.4\\nfixture-only\\n");
};
`;
function run(caseMap,{original=false,invalidYear=false}={}){
 const dir=mkdtempSync(join(tmpdir(),"rz-monitor-"));
 try{
  mkdirSync(join(dir,"scripts"));mkdirSync(join(dir,"data/years"),{recursive:true});
  const script=join(dir,"scripts/check-official-source.mjs");
  copyFileSync(join(root,"scripts/check-official-source.mjs"),script);
  for(const year of [1405,1406]){
   const file=join(dir,"data/years",year+".json");
   const doc=JSON.parse(readFileSync(join(root,"data/years",year+".json"),"utf8"));
   doc.source.sha256=sha;
   if(invalidYear===year)doc.source.sha256="invalid";
   writeFileSync(file,JSON.stringify(doc));
  }
  const m=join(dir,"mock.mjs"),calls=join(dir,"calls"),summary=join(dir,"summary.md");
  writeFileSync(m,mock);
  const out=spawnSync(process.execPath,["--import",m,script],{encoding:"utf8",env:{...process.env,CASE:JSON.stringify(caseMap),CALLS:calls,GITHUB_STEP_SUMMARY:summary},timeout:10000});
  assert.equal(out.error,undefined);
  return {code:out.status,json:JSON.parse(out.stdout||out.stderr),calls:readFileSync(calls,"utf8").trim().split("\n").map(Number),summary:readFileSync(summary,"utf8")};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
function check(r,code,statuses,calls=[1405,1406]){
 assert.equal(r.code,code); assert.deepEqual(r.calls,calls);assert.deepEqual(r.json.map(x=>x.status),statuses);
 for(const y of [1405,1406])assert.match(r.summary,new RegExp(String(y)));
}
test("both verified",()=>check(run({1405:"ok",1406:"ok"}),0,["verified","verified"]));
test("1406 blocked alone",()=>check(run({1405:"ok",1406:"403"}),1,["verified","unreachable"]));
test("1405 blocked does not prevent 1406",()=>check(run({1405:"403",1406:"ok"}),1,["unreachable","verified"]));
test("HTTP200 HTML not treated as PDF",()=>{const r=run({1405:"html",1406:"ok"});check(r,1,["unreachable","verified"]);assert.match(r.json[0].reason,/not PDF/);});
test("mixed changed+403 reports both, exit 2",()=>check(run({1405:"changed",1406:"403"}),2,["changed","unreachable"]));
test("changed second year remains actionable",()=>check(run({1405:"ok",1406:"changed"}),2,["verified","changed"]));
test("split PDF header, streaming hash",()=>check(run({1405:"split",1406:"ok"}),0,["verified","verified"]));
test("short payload rejected",()=>check(run({1405:"short",1406:"ok"}),1,["unreachable","verified"]));
test("oversize declared",()=>{const r=run({1405:"large-header",1406:"ok"});check(r,1,["unreachable","verified"]);assert.match(r.json[0].reason,/too large/);});
test("oversize streamed",()=>{const r=run({1405:"large-stream",1406:"ok"});check(r,1,["unreachable","verified"]);assert.match(r.json[0].reason,/too large/);});
test("invalid first metadata not fetched, second still checked",()=>check(run({1405:"ok",1406:"ok"},{invalidYear:1405}),1,["unreachable","verified"],[1406]));
test("network failure on both",()=>check(run({1405:"network",1406:"network"}),1,["unreachable","unreachable"]));
