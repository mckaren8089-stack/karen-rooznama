import test from "node:test";
import assert from "node:assert/strict";
import {normalizeNotes,noteCount,sortedDays,exportNotes,importNotes} from "../notes.mjs";
import {jalali,toMs,gregorian} from "../core.mjs";
test("Gregorian to Jalali October 29 2026",()=>{
 assert.deepEqual(jalali(Date.UTC(2026,9,29)),{y:1405,m:8,d:7});
});
test("Jalali and Gregorian invalid dates are rejected",()=>{
 assert.throws(()=>toMs(1405,12,31));
 const ms=Date.UTC(2026,1,30),date=gregorian(ms);
 assert.notDeepEqual(date,{y:2026,m:2,d:30});
});
test("Normalize notes, preserve date association and filter unsafe keys",()=>{
 const notes=normalizeNotes({"1405-8-7":["  یادداشت آزمایشی  ","","یادداشت دوم"],"__proto__":["bad"],"1405-12-31":["bad"]});
 assert.equal(noteCount(notes),2);
 assert.deepEqual(notes["1405-8-7"],["یادداشت آزمایشی","یادداشت دوم"]);
 assert.equal(Object.hasOwn(notes,"__proto__"),false);
});
test("Export/import JSON backup roundtrip",()=>{
 const notes={"1405-8-7":["آزمایش روزنما"],"1405-1-1":["نوروز"]};
 const json=exportNotes(notes);
 const parsed=importNotes(json,{});
 assert.equal(parsed.added,2);
 assert.deepEqual({...parsed.notes},notes);
 assert.deepEqual(sortedDays(parsed.notes),["1405-8-7","1405-1-1"]);
});
test("Import merges without duplicating existing notes",()=>{
 const x=importNotes(exportNotes({"1405-8-7":["قبلی","جدید"]}),{"1405-8-7":["قبلی"]});
 assert.deepEqual(x.notes["1405-8-7"],["قبلی","جدید"]);
 assert.equal(x.added,1);
});
test("Corrupt or unrelated backups are rejected",()=>{
 assert.throws(()=>importNotes("{not json}",{}));
 assert.throws(()=>importNotes(JSON.stringify({app:"unrelated",notes:{"1405-8-7":["x"]}}),{}));
 assert.throws(()=>importNotes(JSON.stringify({notes:{"random":["x"]}}),{}));
});

test("Backup restore preserves two identical notes on the same date without duplication on re-import",()=>{const input={"1405-8-7":["تکراری","تکراری"]};const once=importNotes(exportNotes(input),{});assert.equal(once.notes["1405-8-7"].length,2);const twice=importNotes(exportNotes(input),once.notes);assert.equal(twice.notes["1405-8-7"].length,2);assert.equal(twice.added,0);});


test('local search folds Arabic/Persian typing and preserves original note indices',async()=>{
 const {noteSearchIndices}=await import('../notes.mjs');
 const list=['یادداشت دیگر','پیگیری جلسه‌ی ۲','كِتاب-3','گفت‌وگو در جلسه ۳'];
 assert.deepEqual(noteSearchIndices(list,'جلسه ٢'),[1]);
 assert.deepEqual(noteSearchIndices(list,'كتاب ۳'),[2]);
 assert.deepEqual(noteSearchIndices(list,'گفت وگو'),[3]);
 assert.deepEqual(noteSearchIndices(list,'  '),[0,1,2,3]);
 assert.deepEqual(noteSearchIndices(list,'هیچ'),[]);
 assert.deepEqual(list,['یادداشت دیگر','پیگیری جلسه‌ی ۲','كِتاب-3','گفت‌وگو در جلسه ۳']);
});

test("Backup import rejects the whole file instead of silently dropping malformed notes",()=>{
 const today="1405-8-7",original={[today]:["قبلی"]};
 for(const notes of [
  {[today]:["خوانا"],"1405-12-31":["نامعتبر"]},
  {[today]:["خوانا",42]},
  {[today]:["خوانا","X".repeat(141)]},
  {[today]:Array.from({length:201},(_,i)=>"یادداشت "+i)},
 ]) assert.throws(()=>importNotes(JSON.stringify({app:"karen-rooznama",version:1,notes}),original),/سالم|فایل/);
 assert.deepEqual(original,{[today]:["قبلی"]});
});
test("Backup import rejects insufficient capacity and preserves existing notes",()=>{
 const day="1405-8-7",original={[day]:Array.from({length:199},(_,i)=>"قدیمی "+i)};
 assert.throws(()=>importNotes(exportNotes({[day]:["یک","دو"],"1405-2-1":["روی روز دیگر"]}),original),/ظرفیت/);
 assert.equal(original[day].length,199);
 assert.deepEqual(Object.keys(original),[day]);
});
test("Notes rejects tasks and future formats but accepts the original unwrapped backup",()=>{
 const notes={"1405-8-7":["یادداشت سالم"]};
 assert.throws(()=>importNotes(JSON.stringify({app:"karen-rooznama",version:2,notes}),{}),/نسخه/);
 assert.throws(()=>importNotes(JSON.stringify({app:"karen-rooznama",version:1,kind:"tasks",tasks:{}}),{}),/کارها/);
 assert.deepEqual({...importNotes(JSON.stringify(notes),{}).notes},notes);
});
