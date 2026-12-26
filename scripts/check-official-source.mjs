import {createHash} from "node:crypto";
import {readFileSync,appendFileSync} from "node:fs";

const YEARS=[1405,1406];
const MAX_BYTES=15_000_000;
async function probe(doc) {
 const url=doc.source.url;
 const base={source:url,year:doc.year,importStatus:doc.status};
 try {
  const response=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{"User-Agent":"Karen-Rooznama-source-probe/0.3"}});
  if(!response.ok)throw Error("HTTP "+response.status);
  if(!response.body)throw Error("Response body unavailable");
  const length=response.headers.get("content-length");
  if(length!==null && Number(length)>MAX_BYTES) {
   await response.body.cancel();
   throw Error("PDF too large");
  }
  const reader=response.body.getReader();
  const hash=createHash("sha256");
  const prefix=new Uint8Array(5);
  let bytes=0,prefixLength=0;
  try {
   for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>MAX_BYTES)throw Error("PDF too large");
    if(prefixLength<5){
     const n=Math.min(5-prefixLength,value.byteLength);
     prefix.set(value.subarray(0,n),prefixLength);
     prefixLength+=n;
     if(prefixLength===5 && new TextDecoder().decode(prefix)!=="%PDF-")throw Error("Response is not PDF");
    }
    hash.update(value);
   }
  }catch(e){
   await reader.cancel().catch(()=>{});
   throw e;
  }finally{reader.releaseLock();}
  if(prefixLength<5 || new TextDecoder().decode(prefix)!=="%PDF-")throw Error("Response is not PDF");
  const sha256=hash.digest("hex");
  return {...base,status:sha256===doc.source.sha256?"verified":"changed",bytes,sha256,expectedSha256:doc.source.sha256};
 }catch(e) {
  return {...base,status:"unreachable",reason:String(e.message||e)};
 }
}
// A failed source or invalid metadata must not stop the other reviewed year.
const results=[];
for(const year of YEARS){
 try{
  const doc=JSON.parse(readFileSync(new URL(`../data/years/${year}.json`,import.meta.url),"utf8"));
  if(doc.year!==year || !/^https:\/\//.test(doc.source?.url??"") || !/^[a-f0-9]{64}$/.test(doc.source?.sha256??"")){
   throw Error("Reviewed source metadata is missing or invalid");
  }
  results.push(await probe(doc));
 }catch(e){
  results.push({year,source:"",importStatus:"unknown",status:"unreachable",reason:String(e.message||e)});
 }
}
console.log(JSON.stringify(results,null,2));
// Changed must remain actionable even when another source is unreachable.
if(results.some(r=>r.status==="changed"))process.exitCode=2;
else if(results.some(r=>r.status==="unreachable"))process.exitCode=1;
if(process.env.GITHUB_STEP_SUMMARY){
 const lines=["## پایش سند رسمی تقویم"];
 for(const result of results){
  const label=result.status==="verified"?"دریافت شد؛ اثرانگشت مطابق نسخه بازبینی‌شده":result.status==="changed"?"فایل دانشگاه تغییر کرده؛ بازبینی لازم است":"عدم دسترسی یا پاسخ نامعتبر";
  lines.push("- سال: "+result.year,"- دریافت PDF: "+label,"- نشانی: "+result.source,
   "- وضعیت ورود رویدادها: "+result.importStatus,"- SHA-256: "+(result.sha256||"نامشخص"));
 }
 lines.push("- این روند هیچ مناسبت جدیدی را بدون بازبینی منتشر نمی‌کند.");
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join("\n")+"\n");
}
