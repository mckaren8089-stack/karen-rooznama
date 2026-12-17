import {publishedText,watchPublished} from "./owner-public.mjs";
import {nowruzText} from "./nowruz.mjs";
import {dailyMessage,messageSource} from "./daily-message.mjs";
import {months,weekdays,fa,jalali,gregorian,toMs,shift,weekday,tehran,compare,dateKey,eventsOn,isHoliday,loadYear,yearCoverage,gregorianMonthRange,todayLabel,parseDateNumber,keyboardDayDelta,monthLength} from "./core.mjs";
import {normalizeNotes,noteCount,sortedDays,exportNotes,importNotes,noteSearchIndices} from "./notes.mjs";
import {NOTES_KEY,readNotes,commitNotes,restorePrevious,recoverFromExternalFile,savedRawForRescue} from "./notes-store.mjs";
import {validateTasks,taskCount,exportTasks,importTasks,MAX_TASKS_PER_DAY} from "./tasks.mjs";
import {TASKS_KEY,readTasks,commitTasks,restorePreviousTasks,recoverTasks} from "./tasks-store.mjs";
const root=document.getElementById("app");
let ownerMessage=null;
const today=()=>tehran().day;
let selected=today(),month={y:selected.y,m:selected.m},view="month";
let converterMode="j2g",conversion=null,convertError="",convertDraft=null,feedback="",editing=null;
const requestedYears=new Set();
let noteQuery="", jumpOpen=false, jumpError="", jumpDraft=null, backupOpen=false;
let noteState;
try{noteState=readNotes(window.localStorage);}
catch{noteState={notes:Object.create(null),raw:null,previousAvailable:false,fault:"مرورگر اجازه دسترسی به حافظه یادداشت‌ها را نمی‌دهد."};}
let notes=noteState.notes;
let taskState;
try{taskState=readTasks(window.localStorage);}
catch{taskState={tasks:Object.create(null),raw:null,previousAvailable:false,fault:"مرورگر اجازه دسترسی به حافظه کارها را نمی‌دهد."};}
let tasks=taskState.tasks,editingTask=null;
const newTaskId=()=>globalThis.crypto?.randomUUID?.()||("t"+Date.now().toString(36)+Math.random().toString(36).slice(2));
const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const gdate=ms=>new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",year:"numeric",month:"long",day:"numeric"}).format(new Date(ms));
const formatJ=a=>fa(a.d)+" "+months[a.m-1]+" "+fa(a.y);
function showFeedback(message){
 feedback=message;
 const container=root.querySelector(".wrap");
 if(!container)return;
 let node=container.querySelector(".message");
 if(!node){
  node=document.createElement("div");
  node.className="message";node.setAttribute("role","status");
  container.querySelector(".tabs")?.after(node);
 }
 if(node)node.textContent=message;
}
async function changeNotes(modify,success,afterSuccess){
 try{
  const run=()=>{
   if(noteState.fault)throw Error(noteState.fault);
   const draft=normalizeNotes(notes);
   if(modify(draft)===false)return false;
   const committed=commitNotes(window.localStorage,noteState,draft);
   noteState=committed;notes=committed.notes;
   return true;
  };
  const ok=navigator.locks&&typeof navigator.locks.request==="function"
    ?await navigator.locks.request(NOTES_KEY,{mode:"exclusive"},run)
    :run();
  if(ok===false)return false;
  if(afterSuccess)afterSuccess();
  feedback=typeof success==="function"?success():success;
  render();
  return true;
 }catch(err){
  showFeedback("تغییر ذخیره نشد: "+(err?.message||"خطای حافظه دستگاه. از داده‌های فعلی پشتیبان تهیه کن."));
  return false;
 }
}
async function changeTasks(modify,success,afterSuccess){
 try{
  const run=()=>{
   if(taskState.fault)throw Error(taskState.fault);
   const draft=validateTasks(tasks);
   if(modify(draft)===false)return false;
   const committed=commitTasks(window.localStorage,taskState,draft);
   taskState=committed;tasks=committed.tasks;
   return true;
  };
  const ok=navigator.locks&&typeof navigator.locks.request==="function"
   ?await navigator.locks.request(TASKS_KEY,{mode:"exclusive"},run):run();
  if(ok===false)return false;
  if(afterSuccess)afterSuccess();
  feedback=typeof success==="function"?success():success;
  render();return true;
 }catch(err){
  showFeedback("کار ذخیره نشد: "+(err?.message||"خطای حافظه دستگاه؛ از داده‌ها پشتیبان تهیه کن."));
  return false;
 }
}
function downloadText(text,filename,type="application/json;charset=utf-8"){
 const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function notesWarning(){
 if(!noteState.fault)return "";
 return '<section class="card" role="alert"><h2>حفاظت از یادداشت‌ها</h2><p>'+escape(noteState.fault)+'</p><p>برای جلوگیری از پاک‌شدن یادداشت‌های قبلی، ثبت و ویرایش موقتاً غیرفعال است. داده خام را برای بررسی ذخیره کن.</p>'
 +(noteState.raw!==null?'<button class="btn" data-act="export-raw" type="button">دریافت داده خام برای نجات</button>':'')
 +(noteState.previousAvailable?'<button class="btn" data-act="restore-previous" type="button">بازیابی آخرین نسخه سالم</button>':'')
 +'</section>';
}
function dailyMessageBody(){
 const entry=dailyMessage(),source=messageSource(entry);
 return '<p>'+escape(entry.text)+'</p>'+(source?(source.url?'<a href="'+escape(source.url)+'" rel="noopener noreferrer" target="_blank">'+escape(source.label)+'</a>':'<small>'+escape(source.label)+'</small>'):"");
}
function ownerMessageLabel(){
 const t=publishedText(ownerMessage,"rooznama");
 return t?"راوی: "+t:"";
}
function paintOwnerMessage(){
 const el=root.querySelector("[data-owner-message]");
 if(!el)return;
 const t=ownerMessageLabel();
 if(el.textContent!==t)el.textContent=t;
 el.hidden=!t;
}
function header(){
 const now=tehran();
 const tabs=[["month","ماه"],["year","سال"],["convert","تبدیل تاریخ"],["notes","یادداشت‌ها"]];
 return '<div class="wrap"><header class="top"><div class="brand"><span class="logo" aria-hidden="true"><img src="./assets/faravahar.svg" alt="" width="64" height="64"></span><div><h1>روزنمای کارن</h1><div class="muted">تقویم شمسی و میلادی · ساعت ایران</div></div></div><div class="todaybar"><button data-act="today" class="btn primary">امروز</button><div class="todayinfo"><span class="todaydate">'+todayLabel(now.day)+'</span><span class="timeinfo">ساعت تهران <time class="clock" dir="ltr">'+now.time+'</time></span></div></div><aside class="daily-message" aria-label="نوروز و پیام روز"><div class="nowruz-countdown" data-nowruz>'+escape(nowruzText())+'</div><span class="daily-label">پیام روز</span><div class="daily-message-body">'+dailyMessageBody()+'</div><p data-owner-message'+(publishedText(ownerMessage,"rooznama")?'':' hidden')+'>'+escape(ownerMessageLabel())+'</p></aside></header><nav class="tabs" aria-label="ابزارهای روزنما">'+tabs.map(([id,label])=>'<button type="button" data-act="view" data-view="'+id+'" class="'+(view===id?"active":"")+'" aria-current="'+(view===id?"page":"false")+'">'+label+(id==="notes"&&noteCount(notes)?' <span class="tabcount">'+fa(noteCount(notes))+'</span>':'')+'</button>').join("")+'</nav>';
}
function nav(title,subtitle=""){return '<div class="head"><div class="arrows"><button class="btn" data-act="prev" aria-label="قبلی">❯</button><button class="btn" data-act="next" aria-label="بعدی">❮</button></div><div class="monthtitle"><h2>'+title+'</h2>'+(subtitle?'<div class="muted gregorianrange">'+subtitle+'</div>':'')+'</div></div>';}
function grid(){
 const start=toMs(month.y,month.m,1),offset=weekday(start),len=monthLength(month.y,month.m),total=Math.ceil((offset+len)/7)*7;
 let html='<div class="week">'+["ش","ی","د","س","چ","پ","ج"].map(x=>'<span>'+x+'</span>').join("")+'</div><div class="days">';
 for(let i=0;i<total;i++){
  const ms=start+(i-offset)*86400000,d=jalali(ms),g=gregorian(ms),inside=d.y===month.y&&d.m===month.m,chosen=compare(d,selected)===0,now=compare(d,today())===0,holiday=isHoliday(d,ms),count=(notes[dateKey(d)]||[]).length,taskN=(tasks[dateKey(d)]||[]).filter(t=>!t.done).length;
  html+='<button type="button" data-act="pick" data-ms="'+ms+'" class="day'+(inside?"":" out")+(chosen?" chosen":"")+(now?" now":"")+(holiday?" holiday":"")+'" aria-label="'+formatJ(d)+(count?"، "+fa(count)+" یادداشت":"")+(taskN?"، "+fa(taskN)+" کار باقی‌مانده":"")+'"'+' tabindex="'+(chosen?0:-1)+'"'+(d.y<1200||d.y>1600?' disabled':'')+' aria-current="'+(now?"date":"false")+'" aria-pressed="'+chosen+'"><span class="num">'+fa(d.d)+'</span><span class="gr">'+g.d+'</span>'+(count?'<span class="daynote" title="تعداد یادداشت">'+fa(count)+'</span>':'')+(taskN?'<span class="daytask" title="کار انجام‌نشده">'+fa(taskN)+'</span>':'')+'</button>';
 }
 return html+'</div><div class="calendarlegend" aria-label="راهنمای نشان‌های تقویم"><span><i class="legendmark legendnote" aria-hidden="true"></i> یادداشت</span><span><i class="legendmark legendtask" aria-hidden="true"></i> کار باقی‌مانده</span><span><i class="legendmark legendholiday" aria-hidden="true"></i> تعطیل</span></div>';
}
function noteItems(day,items,indices=items.map((_,i)=>i)){
 return indices.map(i=>{
  const x=items[i];
  if(editing&&editing.key===day&&editing.index===i){
   return '<form class="noteedit" id="editform" data-key="'+day+'" data-index="'+i+'"><input name="content" maxlength="140" required aria-label="ویرایش یادداشت" value="'+escape(x)+'"><button type="submit" class="btn primary">ذخیره</button><button type="button" class="btn" data-act="cancel-edit">لغو</button></form>';
  }
  return '<div class="noteitem"><span>'+escape(x)+'</span><button type="button" class="noteeditbtn" data-act="edit" data-key="'+day+'" data-index="'+i+'" aria-label="ویرایش یادداشت">ویرایش</button><button type="button" class="remove" data-act="delete" data-key="'+day+'" data-index="'+i+'" aria-label="حذف یادداشت">×</button></div>';
 }).join("");
}
function occasionStatus(year,sourceMonth){
 const status=yearCoverage(year,sourceMonth);
 if(status==="reviewed-nonreligious")return "";
 if(status==="reviewed-partial-month")return '<p class="muted" role="status">مناسبت‌های غیرمذهبی این ماه بازبینی شده‌اند؛ پوشش همهٔ ماه‌های '+fa(year)+' هنوز کامل نیست.</p>';
 if(status==="month-not-imported")return '<p class="muted" role="status">مناسبت‌های رسمی این ماه هنوز به روزنما افزوده نشده‌اند. تاریخ‌ها و یادداشت‌ها قابل استفاده‌اند.</p>';
 if(status==="not-imported")return '<p class="muted" role="status">مناسبت‌های رسمی سال '+fa(year)+' هنوز به روزنما افزوده نشده‌اند. تاریخ‌ها و یادداشت‌ها قابل استفاده‌اند.</p>';
 if(status==="unavailable")return '<p class="muted" role="status">مناسبت‌های سال '+fa(year)+' فعلاً در دسترس نیستند.</p><button class="btn" type="button" data-act="retry-year" data-year="'+year+'">تلاش دوباره برای دریافت مناسبت‌ها</button>';
 if(status==="pending-load")return '<p class="muted" role="status">در حال دریافت مناسبت‌های رسمی این سال…</p>';
 return '<p class="muted" role="status">اطلاعات مناسبت‌های این سال هنوز تأیید نشده است.</p>';
}
function taskItems(day,items){
 return items.map(item=>{
  if(editingTask&&editingTask.day===day&&editingTask.id===item.id){
   return '<form class="taskedit" id="taskeditform" data-key="'+day+'" data-id="'+item.id+'"><input name="content" maxlength="160" required aria-label="ویرایش متن کار" value="'+escape(item.text)+'"><button type="submit" class="btn primary">ذخیره</button><button type="button" class="btn" data-act="task-cancel-edit">لغو</button></form>';
  }
  return '<div class="taskitem'+(item.done?' completed':'')+'"><button class="btn taskcheck" type="button" data-act="task-toggle" data-key="'+day+'" data-id="'+item.id+'" aria-pressed="'+item.done+'" aria-label="'+(item.done?'بازگشت به انجام‌نشده':'علامت‌گذاری انجام‌شده')+'">'+(item.done?'☑':'☐')+'</button><span class="tasktext">'+escape(item.text)+'</span><button class="btn tasksmall" type="button" data-act="task-edit" data-key="'+day+'" data-id="'+item.id+'">ویرایش</button><button class="remove" type="button" data-act="task-delete" data-key="'+day+'" data-id="'+item.id+'" aria-label="حذف کار">×</button></div>';
 }).join("");
}
function taskSection(day){
 const items=tasks[day]||[],pending=items.filter(x=>!x.done).length,all=taskCount(tasks);
 const fault=taskState.fault?'<p class="error" role="alert">'+escape(taskState.fault)+'</p><p class="muted">داده‌ها حذف یا جایگزین نشده‌اند. ابتدا نسخه خام یا پشتیبان را نگه دار.</p>':'';
 return '<section class="tasksbox" aria-label="کارهای روزانه"><div class="rule"></div><h3>کارهای این روز <span class="countpill">'+fa(pending)+' باقی‌مانده از '+fa(items.length)+'</span></h3>'
 +fault
 +'<form id="taskform" class="noteform"><input maxlength="160" required aria-label="کار جدید" placeholder="کار جدید برای همین روز…" '+(taskState.fault?'disabled':'')+'><button type="submit" class="btn primary" '+(taskState.fault?'disabled':'')+'>افزودن</button></form>'
 +(items.length?taskItems(day,items):'<p class="muted">هنوز کاری برای این روز ثبت نشده است.</p>')
 +'<div class="tasktools"><button type="button" class="btn" data-act="task-export" '+(!all?'disabled':'')+'>پشتیبان کارها JSON</button><button type="button" class="btn" data-act="task-import">بازیابی کارها</button>'
 +(taskState.previousAvailable?'<button type="button" class="btn" data-act="task-restore-previous">نسخه قبلی کارها</button>':'')
 +(taskState.fault&&taskState.raw!==null?'<button type="button" class="btn" data-act="task-export-raw">دریافت داده خام</button>':'')
 +'</div><input type="file" id="tasksbackupfile" accept=".json,application/json" hidden aria-label="انتخاب فایل پشتیبان کارها"></section>';
}
function occasionPanel(){
 const ms=toMs(selected.y,selected.m,selected.d),events=eventsOn(selected),coverage=yearCoverage(selected.y,selected.m);
 const displayed=(weekday(ms)===6?'<div class="event h">جمعه · تعطیلی هفتگی</div>':'')+events.map(x=>'<div class="event'+(x.holiday?' h':'')+'">'+escape(x.title)+'</div>').join("");
 return '<div class="occasion-panel"><h3>مناسبت‌های این روز</h3>'+(displayed||(["reviewed-nonreligious","reviewed-partial-month"].includes(coverage)?'<p class="muted">مناسبتی ثبت نشده است.</p>':""))+occasionStatus(selected.y,selected.m)+'</div>';
}
function details(){
 const ms=toMs(selected.y,selected.m,selected.d),day=dateKey(selected),list=notes[day]||[];
 return '<aside class="card details" id="details"><div class="muted">'+weekdays[weekday(ms)]+'</div><div class="datebig">'+fa(selected.d)+'</div><h2>'+months[selected.m-1]+' '+fa(selected.y)+'</h2><div class="muted" dir="ltr">'+escape(gdate(ms))+'</div><div class="rule"></div>'+occasionPanel()+'<div class="rule"></div><h3>یادداشت‌های '+formatJ(selected)+' <span class="countpill">'+fa(list.length)+'</span></h3><form id="noteform" class="noteform"><input maxlength="140" required aria-label="یادداشت روز" placeholder="یادداشت جدید برای همین روز…"><button type="submit" class="btn primary" '+(noteState.fault?'disabled':'')+'>ثبت</button></form>'+(list.length?noteItems(day,list):'<p class="muted">هنوز یادداشتی برای این روز ثبت نشده است.</p>')+'<button type="button" data-act="viewnotes" class="btn allnotes">دیدن همه یادداشت‌ها ('+fa(noteCount(notes))+')</button>'+taskSection(day)+'</aside>';
}
function monthPage(){
 const n=(label,name,value,maxlength)=>'<label>'+label+'<input name="'+name+'" inputmode="numeric" type="text" maxlength="'+maxlength+'" required value="'+escape(fa(value))+'"></label>';
 return '<main class="layout"><section class="card">'+nav(months[month.m-1]+' '+fa(month.y),gregorianMonthRange(month.y,month.m))+grid()
 +'<div class="calendaractions"><button type="button" class="btn" data-act="jump-toggle" aria-controls="jumpform" aria-expanded="'+jumpOpen+'">رفتن به تاریخ</button></div>'
 +(jumpOpen?'<form class="quickdate" id="jumpform">'+n("سال","y",jumpDraft?.y??selected.y,4)+n("ماه","m",jumpDraft?.m??selected.m,2)+n("روز","d",jumpDraft?.d??selected.d,2)+'<button class="btn primary" type="submit">نمایش روز</button>'+ (jumpError?'<p class="error" role="alert">'+escape(jumpError)+'</p>':'')+'</form>':'<div id="jumpform" hidden></div>')
 +'</section>'+details()+'</main>';
}
function yearPage(){return '<main class="layout"><section class="card">'+nav('سال '+fa(month.y))+'<div class="yeargrid">'+months.map((m,i)=>'<button class="monthbtn" data-act="openmonth" data-m="'+(i+1)+'">'+m+'</button>').join("")+'</div></section>'+details()+'</main>';}
function dateInputs(d){
 const field=(label,name,value,len)=>'<label>'+label+'<input name="'+name+'" type="text" inputmode="numeric" maxlength="'+len+'" required value="'+escape(fa(value))+'"></label>';
 return '<div class="converter">'+field("سال","y",d.y,4)+field("ماه","m",d.m,2)+field("روز","d",d.d,2)+'<button class="btn primary" type="submit">تبدیل تاریخ</button></div>';
}
function convertPage(){
 const isJ=converterMode==="j2g",g=gregorian(toMs(selected.y,selected.m,selected.d)),defaultDate=convertDraft||(isJ?selected:g);
 return '<main class="card"><h2>تبدیل تاریخ دوطرفه</h2><div class="convertmodes"><button type="button" class="btn'+(isJ?' primary':'')+'" data-act="direction" data-dir="j2g">شمسی به میلادی</button><button type="button" class="btn'+(!isJ?' primary':'')+'" data-act="direction" data-dir="g2j">میلادی به شمسی</button></div><p class="muted">تاریخ '+(isJ?'شمسی':'میلادی')+' را وارد کن تا معادل '+(isJ?'میلادی':'شمسی')+' آن نمایش داده شود.</p><form id="convertform">'+dateInputs(defaultDate)+'</form>'+(conversion?'<div class="result" role="status"><span class="muted">نتیجه تبدیل</span><strong>'+escape(conversion.label)+'</strong><button class="btn" type="button" data-act="jump">نمایش این روز در تقویم</button></div>':'')+(convertError?'<p class="error" role="alert">'+escape(convertError)+'</p>':'')+'</main>';
}
function notesPage(){
 const count=noteCount(notes),results=sortedDays(notes).map(day=>({day,indices:noteSearchIndices(notes[day],noteQuery)})).filter(x=>x.indices.length);
 const matched=results.reduce((total,x)=>total+x.indices.length,0);
 const search=count?'<form id="notesearch" class="notesearch"><label>جست‌وجوی یادداشت‌ها<input name="query" type="search" maxlength="140" value="'+escape(noteQuery)+'" placeholder="بخشی از متن یادداشت"></label><button type="submit" class="btn primary">جست‌وجو</button>'+(noteQuery?'<button type="button" class="btn" data-act="clear-note-search">پاک‌کردن فیلتر</button>':'')+'</form>':'';
 const empty=!count?(noteState.fault?'یادداشت‌ها قابل خواندن نیستند؛ لطفاً از ابزار بازیابی بالا استفاده کن.':'هنوز یادداشتی ثبت نشده است. از نمای ماه، یک روز را انتخاب کن و یادداشت بنویس.'):'یادداشتی با این عبارت پیدا نشد.';
 const history=results.length?'<div class="notehistory">'+results.map(({day,indices})=>{
  const [y,m,d]=day.split("-").map(Number);
  return '<section class="historyday"><div class="historyhead"><button type="button" class="btn" data-act="open-noted-day" data-key="'+day+'">'+formatJ({y,m,d})+' · مشاهده در تقویم</button><span class="muted">'+fa(indices.length)+' یادداشت</span></div>'+noteItems(day,notes[day],indices)+'</section>';
 }).join("")+'</div>':'<div class="empty">'+empty+'</div>';
 return '<main class="card"><div class="head"><h2>همه یادداشت‌های من</h2><span class="countpill">'+fa(count)+' یادداشت</span></div><p class="muted">با لمس تاریخ، همان روز در تقویم باز می‌شود. اطلاعات فقط روی همین مرورگر ذخیره می‌شوند.</p>'+search+(noteQuery?'<p class="muted" role="status">'+fa(matched)+' نتیجه از '+fa(count)+' یادداشت</p>':'')+history
 +'<details class="note-backup"'+(backupOpen||noteState.fault?' open':'')+'><summary>پشتیبان و بازیابی یادداشت‌ها</summary><div class="backuptools"><button class="btn" type="button" data-act="export" '+(count?'':'disabled')+'>دریافت پشتیبان JSON</button><button class="btn" type="button" data-act="import">بازیابی از JSON</button>'+(noteState.previousAvailable?'<button class="btn" type="button" data-act="restore-previous">بازیابی نسخه ذخیره‌شده قبلی</button>':'')+'<input type="file" id="backupfile" accept=".json,application/json" hidden aria-label="انتخاب فایل پشتیبان JSON"></div><p class="muted">پشتیبان همیشه همهٔ یادداشت‌ها را دارد، حتی اگر جست‌وجو فعال باشد. بازیابی یادداشت تکراری اضافه نمی‌کند.</p></details></main>';
}
function render(){
 const oldBackup=root.querySelector(".note-backup");
 if(oldBackup)backupOpen=oldBackup.open;
 const years=[month.y,selected.y];
 for(const y of years){
  if(!requestedYears.has(y)){requestedYears.add(y);loadYear(y).then(refreshOccasions);}
 }
 root.innerHTML=header()+(feedback?'<div class="message" role="status">'+escape(feedback)+'</div>':'')+notesWarning()+(view==="month"?monthPage():view==="year"?yearPage():view==="convert"?convertPage():notesPage())+'<footer class="foot signature" data-version="0.6.8"><bdi>McKaren</bdi> · نسخهٔ '+fa('0.6.8')+'<p class="storage-note">یادداشت‌ها و کارها فقط در همین مرورگر می‌مانند. برای انتقال به مرورگر یا نشانی دیگر، فایل پشتیبان بگیر.</p></footer></div>';
}
function refreshOccasions(){
 if(view!=="month"&&view!=="year")return;
 // Do not replace input fields or keyboard focus when async data arrives.
 const old=root.querySelector(".occasion-panel");
 if(old)old.outerHTML=occasionPanel();
 for(const cell of root.querySelectorAll(".day[data-ms]")){
  const ms=Number(cell.dataset.ms);
  cell.classList.toggle("holiday",isHoliday(jalali(ms),ms));
 }
}
function showDay(){render();if(window.matchMedia&&matchMedia("(max-width:760px)").matches)requestAnimationFrame(()=>document.getElementById("details")?.scrollIntoView({behavior:(matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"),block:"start"}));}
function changeMonth(step){
 const next=view==="year"?{y:month.y+step,m:1}:shift(month.y,month.m,step);
 if(next.y<1200||next.y>1600)return;
 month=next;selected={...next,d:view==="year"?1:Math.min(selected.d,monthLength(next.y,next.m))};
 jumpDraft=null;jumpError="";
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("button[data-act]");if(!b)return;
 const act=b.dataset.act;
 if(act!=="delete")feedback="";
 switch(act){
 case "today":selected=today();month={y:selected.y,m:selected.m};view="month";jumpOpen=false;jumpDraft=null;jumpError="";break;
 case "clear-note-search":noteQuery="";editing=null;render();root.querySelector("#notesearch input")?.focus();return;
 case "jump-toggle":jumpOpen=!jumpOpen;jumpDraft=null;jumpError="";render();(jumpOpen?root.querySelector("#jumpform input"):root.querySelector('[data-act="jump-toggle"]'))?.focus();return;
 case "view":view=b.dataset.view;conversion=null;convertError="";convertDraft=null;break;
 case "viewnotes":view="notes";break;
 case "direction":converterMode=b.dataset.dir;conversion=null;convertError="";convertDraft=null;break;
 case "retry-year":{const y=Number(b.dataset.year);if(!Number.isInteger(y))return;requestedYears.add(y);loadYear(y).then(refreshOccasions);refreshOccasions();return;}
 case "prev":changeMonth(-1);break;
 case "next":changeMonth(1);break;
 case "pick":selected=jalali(Number(b.dataset.ms));month={y:selected.y,m:selected.m};showDay();return;
 case "openmonth":month.m=Number(b.dataset.m);selected={y:month.y,m:month.m,d:1};view="month";break;
 case "open-noted-day":{const d=b.dataset.key.split("-").map(Number);selected={y:d[0],m:d[1],d:d[2]};month={y:selected.y,m:selected.m};view="month";showDay();return;}
 case "edit":editing={key:b.dataset.key,index:Number(b.dataset.index)};break;
 case "cancel-edit":editing=null;break;
 case "delete":{if(!confirm("این یادداشت حذف شود؟"))return;const k=b.dataset.key,index=Number(b.dataset.index),expected=notes[k]?.[index];await changeNotes(draft=>{const items=draft[k];if(!items||items[index]!==expected)throw Error("یادداشت تغییر کرده است؛ صفحه را تازه‌سازی کن.");items.splice(index,1);if(!items.length)delete draft[k];return true;},"یادداشت حذف شد.",()=>{editing=null;});return;}
 case "jump":if(conversion){selected=jalali(conversion.ms);month={y:selected.y,m:selected.m};view="month";showDay();return;}break;
 case "export":downloadText(exportNotes(notes),"karen-rooznama-notes.json");feedback="درخواست دریافت پشتیبان ارسال شد؛ وجود فایل را در پوشه دانلود بررسی کن.";break;
 case "export-raw":downloadText(savedRawForRescue(noteState),"karen-rooznama-recovery-raw.txt","text/plain;charset=utf-8");showFeedback("داده خام برای بررسی دریافت شد؛ فایل را حذف نکن.");return;
 case "restore-previous":{
  if(!confirm("این کار یادداشت‌های فعلی را با نسخه ذخیره‌شده قبلی جایگزین می‌کند. پیش از ادامه، از وضعیت فعلی پشتیبان JSON یا فایل خام گرفته‌ای؟"))return;
  try{
   const run=()=>restorePrevious(window.localStorage,noteState);
   const restored=navigator.locks&&typeof navigator.locks.request==="function"
     ?await navigator.locks.request(NOTES_KEY,{mode:"exclusive"},run):run();
   noteState=restored;notes=restored.notes;editing=null;
   feedback="نسخه قبلی بازیابی شد. از یادداشت‌های بازیابی‌شده یک پشتیبان JSON بگیر.";render();
  }catch(err){showFeedback("بازیابی انجام نشد: "+(err?.message||"خطای حافظه دستگاه"));}
  return;
 }
 case "import":document.getElementById("backupfile")?.click();return;
 case "task-toggle":{const k=b.dataset.key,id=b.dataset.id;
  await changeTasks(draft=>{const item=draft[k]?.find(x=>x.id===id);if(!item)throw Error("کار تغییر کرده است؛ صفحه را تازه‌سازی کن.");item.done=!item.done;return true;},"وضعیت کار ذخیره شد.");return;}
 case "task-edit":editingTask={day:b.dataset.key,id:b.dataset.id};break;
 case "task-cancel-edit":editingTask=null;break;
 case "task-delete":{if(!confirm("این کار حذف شود؟"))return;const k=b.dataset.key,id=b.dataset.id;
  await changeTasks(draft=>{const list=draft[k],index=list?.findIndex(x=>x.id===id);if(index===undefined||index<0)throw Error("کار در جای دیگری تغییر کرده است.");list.splice(index,1);if(!list.length)delete draft[k];return true;},"کار حذف شد.",()=>{editingTask=null;});return;}
 case "task-export":downloadText(exportTasks(tasks),"karen-rooznama-tasks.json");feedback="درخواست دریافت پشتیبان کارها ارسال شد؛ وجود فایل را بررسی کن.";break;
 case "task-export-raw":downloadText(taskState.raw||"","karen-rooznama-tasks-rescue-raw.txt","text/plain;charset=utf-8");feedback="داده خام کارها برای نجات دریافت شد.";break;
 case "task-import":document.getElementById("tasksbackupfile")?.click();return;
 case "task-restore-previous":{
  if(!confirm("نسخه قبلی کارها جایگزین وضعیت فعلی می‌شود. ابتدا از کارهای فعلی پشتیبان گرفته‌ای؟"))return;
  try{const run=()=>restorePreviousTasks(window.localStorage,taskState);
   const restored=navigator.locks&&typeof navigator.locks.request==="function"
     ?await navigator.locks.request(TASKS_KEY,{mode:"exclusive"},run):run();
   taskState=restored;tasks=restored.tasks;editingTask=null;feedback="نسخه قبلی کارها بازیابی شد. یک پشتیبان JSON تازه بگیر.";render();
  }catch(err){showFeedback("بازیابی کارها انجام نشد: "+(err?.message||"خطای حافظه"));}
  return;
 }
 default:return;
 }
 render();
});
document.addEventListener("keydown",e=>{
 const source=e.target.closest?.(".day[data-ms]");
 if(!source||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 const n=keyboardDayDelta(e.key);
 if(n===null)return;
 const next=jalali(Number(source.dataset.ms)+n*86400000);
 if(next.y<1200||next.y>1600)return;
 e.preventDefault();selected=next;month={y:next.y,m:next.m};
 jumpDraft=null;jumpError="";render();root.querySelector(".day.chosen")?.focus();
});
document.addEventListener("submit",async e=>{
 if(e.target.id==="notesearch"){
  e.preventDefault();noteQuery=String(new FormData(e.target).get("query")||"").trim();editing=null;
  render();root.querySelector("#notesearch input")?.focus();return;
 }
 if(e.target.id==="jumpform"){
  e.preventDefault();jumpDraft=Object.fromEntries(new FormData(e.target));
  try{
   selected=jalali(toMs(...["y","m","d"].map(k=>parseDateNumber(jumpDraft[k]))));month={y:selected.y,m:selected.m};
   jumpOpen=false;jumpError="";jumpDraft=null;showDay();root.querySelector(".day.chosen")?.focus({preventScroll:true});
  }catch{jumpError="تاریخ معتبر نیست؛ سال، ماه و روز را بررسی کن.";render();root.querySelector("#jumpform input")?.focus();}
  return;
 }
 if(e.target.id==="taskform"){
  e.preventDefault();const text=e.target.querySelector("input")?.value.trim();if(!text)return;
  const key=dateKey(selected),id=newTaskId();
  await changeTasks(draft=>{const list=draft[key]||[];if(list.length>=MAX_TASKS_PER_DAY)throw Error("حداکثر تعداد کار روز پر شده است.");list.push({id,text:text.slice(0,160),done:false});draft[key]=list;return true;},"کار جدید ثبت شد.");return;
 }
 if(e.target.id==="taskeditform"){
  e.preventDefault();const key=e.target.dataset.key,id=e.target.dataset.id,text=e.target.elements.content.value.trim();if(!text)return;
  await changeTasks(draft=>{const item=draft[key]?.find(x=>x.id===id);if(!item)throw Error("کار در جای دیگری تغییر کرده است.");item.text=text.slice(0,160);return true;},"ویرایش کار ذخیره شد.",()=>{editingTask=null;});return;
 }
 if(e.target.id==="editform"){
  e.preventDefault();
  const key=e.target.dataset.key,index=Number(e.target.dataset.index),value=e.target.elements.content.value.trim();
  if(value&&notes[key]&&index>=0&&index<notes[key].length){
   const expected=notes[key][index];
   await changeNotes(draft=>{if(!draft[key]||draft[key][index]!==expected)throw Error("یادداشت در جای دیگری تغییر کرده است.");draft[key][index]=value.slice(0,140);return true;},"ویرایش یادداشت ذخیره شد.",()=>{editing=null;});
  }
 }
 if(e.target.id==="noteform"){
  e.preventDefault();const value=e.target.querySelector("input").value.trim();if(!value)return;
  const k=dateKey(selected);await changeNotes(draft=>{const list=draft[k]||[];if(list.length>=200)throw Error("حداکثر تعداد یادداشت برای این روز ثبت شده است.");list.push(value.slice(0,140));draft[k]=list;return true;},"یادداشت برای "+formatJ(selected)+" ثبت شد.");
 }
 if(e.target.id==="convertform"){
  e.preventDefault();convertDraft=Object.fromEntries(new FormData(e.target));
  const [y,m,d]=["y","m","d"].map(k=>parseDateNumber(convertDraft[k]));
  try{
   let ms;
   if(converterMode==="j2g")ms=toMs(y,m,d);
   else{
    if(![y,m,d].every(Number.isInteger)||y<1822||y>2200||m<1||m>12||d<1||d>31)throw Error("invalid");
    ms=Date.UTC(y,m-1,d);
    const back=gregorian(ms);if(back.y!==y||back.m!==m||back.d!==d)throw Error("invalid");
   }
   conversion={ms,label:converterMode==="j2g"?gdate(ms):formatJ(jalali(ms))};
   convertError="";
  }catch{conversion=null;convertError="تاریخ واردشده معتبر نیست. سال، ماه و روز را بررسی کن.";}
  render();
 }
});
document.addEventListener("change",async e=>{
 if(e.target.id==="tasksbackupfile"){
  const file=e.target.files?.[0];if(!file)return;
  try{
   if(file.size>2_000_000)throw Error("حجم فایل بیش از حد مجاز است.");
   const content=await file.text();
   if(taskState.fault){
    if(!confirm("کارهای ذخیره‌شده آسیب دیده‌اند. داده خام را نگه داشته‌ای و بازیابی از فایل را تأیید می‌کنی؟"))return;
    const run=()=>recoverTasks(window.localStorage,taskState,content);
    const result=navigator.locks&&typeof navigator.locks.request==="function"
      ?await navigator.locks.request(TASKS_KEY,{mode:"exclusive"},run):run();
    taskState=result;tasks=result.tasks;feedback="کارها از فایل بازیابی شدند؛ یک پشتیبان جدید بگیر.";render();return;
   }
   let added=0,conflicts=0;
   await changeTasks(draft=>{
    const imported=importTasks(content,draft);
    ({added,conflicts}=imported);
    for(const key of Object.keys(draft))delete draft[key];
    Object.assign(draft,imported.tasks);
    return true;
   },()=>fa(added)+" کار جدید از پشتیبان بازیابی شد."+
    (conflicts?" نسخهٔ فعلی "+fa(conflicts)+" کار متفاوت دست‌نخورده ماند.":""));
  }catch(err){showFeedback("بازیابی کارها انجام نشد: "+(err?.message||"فایل نامعتبر است."));}
  return;
 }
 if(e.target.id!=="backupfile")return;
 const file=e.target.files?.[0];if(!file)return;
 try{
  if(file.size>2_000_000)throw Error("حجم فایل پشتیبان بیش از حد مجاز است.");
  const text=await file.text();
  if(noteState.fault){
   if(!confirm("این بازیابی اضطراری، داده محلی خراب را با یادداشت‌های فایل JSON جایگزین می‌کند. پیش از ادامه داده خام را دریافت کرده‌ای؟"))return;
   const run=()=>recoverFromExternalFile(window.localStorage,noteState,text);
   const restored=navigator.locks&&typeof navigator.locks.request==="function"
     ?await navigator.locks.request(NOTES_KEY,{mode:"exclusive"},run):run();
   noteState=restored;notes=restored.notes;
   feedback="یادداشت‌های فایل بازیابی شدند؛ اکنون یک پشتیبان JSON تازه بگیر.";render();
   return;
  }
  let added=0;
  await changeNotes(draft=>{const result=importNotes(text,draft);added=result.added;for(const k of Object.keys(draft))delete draft[k];Object.assign(draft,result.notes);return true;},()=>fa(added)+" یادداشت جدید از فایل JSON بازیابی شد.");
  e.target.value="";return;
 }catch(err){feedback="بازیابی انجام نشد: "+(err?.message||"فایل نامعتبر است.");}
 render();
});
// A storage event from another tab must not replace a live editor.
function editorPending(addId,editId){
 const add=root.querySelector("#"+addId),input=add?.querySelector("input");
 return Boolean(root.querySelector("#"+editId)||input?.value||
  document.activeElement?.closest?.("#"+addId+",#"+editId));
}
window.addEventListener("storage",event=>{
 const noteChanged=event.key===NOTES_KEY||event.key===null;
 const taskChanged=event.key===TASKS_KEY||event.key===null;
 if(!noteChanged&&!taskChanged)return;
 const notePending=editorPending("noteform","editform");
 const taskPending=editorPending("taskform","taskeditform");
 try{
  if(noteChanged&&!notePending){
   noteState=readNotes(window.localStorage);notes=noteState.notes;editing=null;
  }
  if(taskChanged&&!taskPending){
   taskState=readTasks(window.localStorage);tasks=taskState.tasks;editingTask=null;
  }
  if(notePending||taskPending){
   const conflict=(noteChanged&&notePending)||(taskChanged&&taskPending);
   showFeedback(conflict
    ?"داده‌ها در زبانهٔ دیگری تغییر کرده‌اند. متن فعلی هنوز ثبت نشده؛ اگر ذخیره نشد، پیش از تازه‌سازی آن را کپی کن."
    :"داده‌های زبانهٔ دیگر دریافت شدند؛ متن در حال نوشتن دست‌نخورده ماند.");
   return;
  }
  feedback="داده‌ها با تغییرات زبانهٔ دیگر هماهنگ شدند.";render();
 }catch{showFeedback("ارتباط با حافظهٔ محلی قطع شده است.");}
});
render();
// Update only live indicators: never replace an in-progress note/task form.
function refreshToday(){
 paintOwnerMessage();
 const now=tehran(),date=root.querySelector(".todaydate"),clock=root.querySelector(".clock");
 if(date)date.textContent=todayLabel(now.day);
 if(clock)clock.textContent=now.time;
 const countdown=root.querySelector("[data-nowruz]");
 if(countdown&&countdown.textContent!==nowruzText())countdown.textContent=nowruzText();
 const message=root.querySelector(".daily-message-body");
 if(message&&message.firstElementChild?.textContent!==dailyMessage().text)message.innerHTML=dailyMessageBody();
 for(const cell of root.querySelectorAll(".day[data-ms]")){
  const active=compare(jalali(+cell.dataset.ms),now.day)===0;
  cell.classList.toggle("now",active);
  cell.setAttribute("aria-current",active?"date":"false");
 }
}
watchPublished("rooznama",value=>{ownerMessage=value;paintOwnerMessage();});
setInterval(refreshToday,1000);
window.addEventListener("focus",refreshToday);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshToday();});
if("serviceWorker" in navigator&&window.isSecureContext)addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
