import {toMs} from "./core.mjs";
const MAX_PER_DAY=200;
function validKey(s){
  const m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if(!m)return false;
  try{toMs(Number(m[1]),Number(m[2]),Number(m[3]));return true;}catch{return false;}
}
export function normalizeNotes(raw){
  const result=Object.create(null);
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return result;
  for(const [day,entries] of Object.entries(raw)){
    if(!validKey(day)||!Array.isArray(entries))continue;
    const texts=entries.filter(x=>typeof x==="string").map(x=>x.trim().slice(0,140)).filter(Boolean).slice(0,MAX_PER_DAY);
    if(texts.length)result[day]=texts;
  }
  return result;
}
export function noteCount(notes){return Object.values(notes).reduce((n,arr)=>n+arr.length,0);}
export function sortedDays(notes){
  return Object.keys(notes).sort((a,b)=>{
    const x=a.split("-").map(Number),y=b.split("-").map(Number);
    return y[0]-x[0]||y[1]-x[1]||y[2]-x[2];
  });
}
export function exportNotes(notes){
  return JSON.stringify({app:"karen-rooznama",version:1,exportedAt:new Date().toISOString(),notes:normalizeNotes(notes)},null,2);
}
export function importNotes(json,current){
  if(typeof json!=="string"||json.length>2_000_000)throw Error("فایل پشتیبان بیش از حد بزرگ است.");
  let payload;
  try{payload=JSON.parse(json);}catch{throw Error("فایل JSON معتبر نیست.");}
  if(!payload||typeof payload!=="object"||Array.isArray(payload))throw Error("ساختار فایل پشتیبان معتبر نیست.");
  if("app" in payload&&payload.app!=="karen-rooznama")throw Error("این فایل متعلق به روزنمای کارن نیست.");
  if(payload.kind==="tasks")throw Error("این فایل پشتیبان کارهاست، نه یادداشت‌ها.");
  if("version" in payload&&payload.version!==1)throw Error("نسخهٔ فایل پشتیبان پشتیبانی نمی‌شود.");
  const data="notes" in payload?payload.notes:payload;
  if(!data||typeof data!=="object"||Array.isArray(data))throw Error("بخش یادداشت‌ها در فایل معتبر نیست.");
  const imported=normalizeNotes(data);
  // Restore is all-or-nothing: do not silently trim, discard, or shorten records.
  for(const [day,items] of Object.entries(data)){
    const clean=imported[day];
    if(!Array.isArray(items)||!clean||clean.length!==items.length||items.some((item,i)=>item!==clean[i])){
      throw Error("فایل پشتیبان کاملاً سالم نیست؛ هیچ یادداشتی از آن ذخیره نشد.");
    }
  }
  const merged=normalizeNotes(current);
  let newNotes=0;
  for(const [day,items] of Object.entries(imported)){
    const existing=merged[day]||[];
    const have=new Map(),needed=new Map();
    for(const text of existing)have.set(text,(have.get(text)||0)+1);
    for(const text of items){
      needed.set(text,(needed.get(text)||0)+1);
      if((have.get(text)||0)<needed.get(text)){
        if(existing.length>=MAX_PER_DAY)throw Error("ظرفیت یادداشت‌های یکی از روزها کافی نیست؛ بازیابی فایل انجام نشد.");
        existing.push(text);
        have.set(text,(have.get(text)||0)+1);
        newNotes++;
      }
    }
    if(existing.length)merged[day]=existing;
  }
  return {notes:merged,added:newNotes};
}

// Match personal text locally without changing the stored spelling or index.
export function noteSearchIndices(items,query){
 const fold=s=>String(s).normalize("NFKC")
  .replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<1776?1632:1776)))
  .replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\p{Mark}/gu,"")
  .replace(/\u0640/g,"").replace(/[\s\u200c\u200d]+/gu," ").trim().toLocaleLowerCase("fa");
 const terms=fold(query).split(" ").filter(Boolean);
 return items.flatMap((item,index)=>terms.every(t=>fold(item).includes(t))?[index]:[]);
}
