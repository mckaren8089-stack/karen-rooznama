import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadYear,yearCoverage,eventsOn,isHoliday,validateYearFile} from "../events.mjs";
const official=JSON.parse(readFileSync(new URL("../data/years/1405.json",import.meta.url),"utf8"));
test("unimported year is not a no-occasion year",async()=>{
 assert.equal(yearCoverage(1404),"not-imported");
 assert.equal(await loadYear(1404),true);
 assert.equal(yearCoverage(1404),"not-imported");
 assert.deepEqual(eventsOn({y:1404,m:1,d:13}),[]);
});
test("official 1405 distinguishes loading, network failure and retry success",async()=>{
 const before=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async()=>{calls++;if(calls===1)throw Error("offline");return {ok:true,json:async()=>official};};
 try{
  assert.equal(yearCoverage(1405),"pending-load");
  const first=loadYear(1405);
  assert.equal(yearCoverage(1405),"pending-load");
  assert.equal(await first,false);
  assert.equal(yearCoverage(1405),"unavailable");
  const second=loadYear(1405);
  assert.equal(yearCoverage(1405),"pending-load");
  assert.equal(await second,true);
  assert.equal(yearCoverage(1405),"reviewed-nonreligious");
  assert.ok(eventsOn({y:1405,m:1,d:13}).some(x=>x.title==="روز طبیعت"));
  assert.equal(calls,2);
 }finally{globalThis.fetch=before;}
});

test("1406 covers all twelve months with per-record citation and nonreligious holidays",async()=>{
 const official=JSON.parse(readFileSync(new URL("../data/years/1406.json",import.meta.url),"utf8"));
 const before=globalThis.fetch;
 globalThis.fetch=async url=>{
  assert.equal(url,"./data/years/1406.json");
  return {ok:true,json:async()=>official};
 };
 try{
  assert.equal(await loadYear(1406),true);
  assert.equal(yearCoverage(1406),"reviewed-nonreligious");
  assert.deepEqual(official.reviewedMonths,[1,2,3,4,5,6,7,8,9,10,11,12]);
  for(let m=1;m<=12;m++){
   assert.equal(yearCoverage(1406,m),"reviewed-nonreligious");
   assert.ok(official.events.filter(e=>e.month===m).every(e=>e.sourcePage===m+3));
   assert.ok(official.events.some(e=>e.month===m));
  }
  assert.ok(eventsOn({y:1406,m:3,d:1}).some(x=>x.title==="بزرگداشت ملاصدرا"));
  assert.ok(eventsOn({y:1406,m:9,d:30}).some(x=>x.title.includes("یلدا")));
  assert.ok(isHoliday({y:1406,m:12,d:29},0,()=>0));
  assert.equal(isHoliday({y:1406,m:12,d:8},0,()=>0),false,"mixed civil/religious row does not inherit holiday");
  assert.ok(eventsOn({y:1406,m:2,d:1}).some(x=>x.title==="روز بزرگداشت سعدی"));
  assert.ok(eventsOn({y:1406,m:2,d:27}).some(x=>x.title==="روز اقتدار دریایی ایران"));
  assert.equal(isHoliday({y:1406,m:2,d:27},0,()=>0),false,"retained civic title does not inherit religious holiday");
  assert.deepEqual(eventsOn({y:1406,m:1,d:6}).map(x=>x.title),["روز فرهنگ پهلوانی و ورزش زورخانه‌ای","روز لباس اقوام ایران"]);
  assert.ok(eventsOn({y:1406,m:1,d:19}).some(x=>x.title==="روز دختران"));
  assert.ok(isHoliday({y:1406,m:1,d:1},0,()=>0));
  assert.equal(isHoliday({y:1406,m:1,d:14},0,()=>0),false,"religious-only holiday not in existing product policy");
  assert.throws(()=>validateYearFile(1406,{...official,status:"reviewed-partial-nonreligious",reviewedMonths:[2]}),/coverage/);
 }finally{globalThis.fetch=before;}
});
