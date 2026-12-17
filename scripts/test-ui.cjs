/* Run after: npm install --no-save --package-lock=false playwright@1.58.2
   npx playwright install --with-deps chromium
   python scripts/build-pwa-icons.py
   node scripts/test-ui.cjs
   Uses a fresh localhost browser context with synthetic data only. */
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {mkdirSync,readFileSync}=require('node:fs');
const {chromium}=require('playwright');
const url='http://127.0.0.1:8766/';
const output=process.env.UI_OUTPUT_DIR||'/tmp/rooznama-ui';
const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1','--directory',process.env.UI_SITE_DIR||'.'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await sleep(100);}
  mkdirSync(output,{recursive:true});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
  if(process.env.UI_BASE_SHA){
   const before=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'});
   for(const file of ['app.js','style.css','core.mjs']){
    const body=execFileSync('git',['show',process.env.UI_BASE_SHA+':'+file],{encoding:'utf8'});
    await before.route('**/'+file,route=>route.fulfill({body,contentType:file.endsWith('.css')?'text/css':'text/javascript'}));
   }
   await before.clock.install({time:new Date('2026-11-01T12:00:00Z')});
   await before.goto(url);await before.locator('.days .day').first().waitFor();
   await before.screenshot({path:output+'/before-360.png',fullPage:true});await before.close();
  }
  const context=await browser.newContext({viewport:{width:360,height:800},timezoneId:'America/Los_Angeles'});
  await context.route('https://karen-stats.mckaren8089.workers.dev/**',route=>route.abort());
  await context.route('https://app-public-settings.mckaren8089.workers.dev/v1/rooznama',route=>route.fulfill({
   status:200,headers:{'access-control-allow-origin':'*'},contentType:'application/json',
   body:JSON.stringify({schema:1,app:'rooznama',message:'<b>راوی آزمایشی</b>',day:'2026-11-01'})
  }));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-11-01T20:29:58Z')});
  await page.clock.pauseAt(new Date('2026-11-01T20:29:58Z'));
  await page.goto(url);await page.locator('.days .day').first().waitFor();
  assert.equal(await page.title(),'روزنمای کارن | Karen Rooznama');
  for(const view of ['month','year','convert','notes']){
   await page.locator('[data-view="'+view+'"]').click();
   assert.equal(await page.locator('h1').innerText(),'روزنمای کارن');
   assert.doesNotMatch(await page.locator('#app').innerText(),/روز\s+روز\s*(?:منا|نما)|روزمنا|روز\s+منا(?=\s|$)/u);
  }
  await page.locator('[data-view="month"]').click();
  assert.deepEqual(await context.cookies(),[],'app calendar must not set a cookie on its own origin');
  const date=()=>page.locator('.todaydate').innerText();
  assert.equal(await date(),'یکشنبه، ۱۰ آبان ۱۴۰۵');
  assert.equal(await page.locator('.gregorianrange').innerText(),'اکتبر ۲۰۲۶ – نوامبر ۲۰۲۶');
  await page.locator('[data-act="prev"]').click();
  assert.equal(await date(),'یکشنبه، ۱۰ آبان ۱۴۰۵');
  const chosen=await page.locator('.day.chosen').getAttribute('data-ms');
  await page.locator('#noteform input').fill('پیش‌نویس آزمایشی');
  await page.locator('#taskform input').fill('کار در حال نوشتن');
  const narrator=page.locator('[data-owner-message]');
  await narrator.filter({hasText:'راوی آزمایشی'}).waitFor({state:'visible'});
  assert.equal(await narrator.textContent(),'راوی: <b>راوی آزمایشی</b>');
  assert.equal(await narrator.locator('b').count(),0,'public narrator stays plain text');
  const oldMessage=await page.locator('.daily-message-body p').innerText();
  await page.clock.runFor(3000);
  assert.notEqual(await page.locator('.daily-message-body p').innerText(),oldMessage);
  assert.equal(await narrator.isVisible(),false,'previous Tehran date narrator must disappear at midnight');
  assert.equal(await date(),'دوشنبه، ۱۱ آبان ۱۴۰۵');
  assert.equal(await page.locator('.clock').innerText(),'۰۰:۰۰');
  assert.equal(await page.locator('.day.chosen').getAttribute('data-ms'),chosen);
  assert.equal(await page.locator('#noteform input').inputValue(),'پیش‌نویس آزمایشی');
  assert.equal(await page.locator('#taskform input').inputValue(),'کار در حال نوشتن');
  await page.locator('[data-act="today"]').click();
  assert.equal(await page.locator('.day.now').count(),1);
  assert.equal(await page.locator('.day.now').getAttribute('aria-pressed'),'true');
  // Add, edit, complete, backup and restore using ordinary UI controls.
  await page.locator('#noteform input').fill('یادداشت آزمایشی');
  await page.locator('#noteform button').click();
  await page.locator('.noteitem').waitFor();
  await page.locator('#taskform input').fill('کار آزمایشی');
  await page.locator('#taskform button').click();await page.locator('.taskitem').waitFor();
  await page.locator('[data-act="task-edit"]').click();
  await page.locator('#taskeditform input').fill('کار ویرایش‌شده');
  await page.locator('#taskeditform button[type="submit"]').click();
  await page.locator('[data-act="task-toggle"]').click();
  await page.locator('.taskitem.completed').waitFor();
  await page.reload();await page.locator('.taskitem.completed').waitFor();
  assert.equal(await page.locator('.noteitem span').innerText(),'یادداشت آزمایشی');
  assert.equal(await page.locator('.tasktext').innerText(),'کار ویرایش‌شده');
  // Import/export is exercised with synthetic files, in an isolated origin/context.
  const downloadPromise=page.waitForEvent('download');
  await page.locator('[data-act="task-export"]').click();
  const download=await downloadPromise;
  const taskBackup=readFileSync(await download.path(),'utf8');
  assert.equal(JSON.parse(taskBackup).kind,'tasks');
  page.on('dialog',d=>d.accept());
  await page.locator('[data-act="task-delete"]').click();
  await page.locator('.taskitem').waitFor({state:'detached'});
  await page.locator('#tasksbackupfile').setInputFiles({name:'tasks.json',mimeType:'application/json',buffer:Buffer.from(taskBackup)});
  await page.locator('.taskitem.completed').waitFor();
  await page.locator('[data-act="viewnotes"]').click();
  const search=page.locator('#notesearch input');
  await search.fill('يادداشت آزمايشي');
  await page.locator('#notesearch button[type=submit]').click();
  assert.equal(await page.locator('.historyday .noteitem').count(),1);
  await search.fill('بدون نتیجه');
  await page.locator('#notesearch button[type=submit]').click();
  await page.getByText('یادداشتی با این عبارت پیدا نشد.',{exact:true}).waitFor();
  await page.locator('.note-backup summary').click();
  const noteDownloadPromise=page.waitForEvent('download');
  await page.locator('[data-act="export"]').click();
  const noteDownload=await noteDownloadPromise;
  const notesBackup=readFileSync(await noteDownload.path(),'utf8');
  assert.ok(JSON.parse(notesBackup).notes['1405-8-11']);
  await page.locator('#backupfile').setInputFiles({name:'notes.json',mimeType:'application/json',buffer:Buffer.from(notesBackup)});
  await page.locator('[data-act="clear-note-search"]').click();
  assert.equal(await page.locator('.noteitem').count(),1);
  await page.locator('[data-act="today"]').click();
  await page.locator('[data-act="jump-toggle"]').click();
  await page.locator('#jumpform [name=y]').fill('۱۴۰۶');
  await page.locator('#jumpform [name=m]').fill('۱۲');
  await page.locator('#jumpform [name=d]').fill('۳۱');
  await page.locator('#jumpform button[type=submit]').click();
  await page.locator('#jumpform [role=alert]').waitFor();
  assert.equal(await page.locator('#jumpform [name=d]').inputValue(),'۳۱');
  await page.locator('#jumpform [name=m]').fill('۱');
  await page.locator('#jumpform [name=d]').fill('۱');
  await page.locator('#jumpform button[type=submit]').click();
  await page.getByText('فروردین ۱۴۰۶',{exact:true}).first().waitFor();
  await page.locator('.occasion-panel').getByText('آغاز نوروز',{exact:true}).waitFor();
  await page.locator('[data-act="next"]').click();
  await page.locator('.occasion-panel').getByText('روز بزرگداشت سعدی',{exact:true}).waitFor();
  await page.locator('[data-act="next"]').click();
  await page.locator('.occasion-panel').getByText('بزرگداشت ملاصدرا',{exact:true}).waitFor();
  assert.equal(await page.locator('.occasion-panel').getByText('مناسبتی ثبت نشده است.',{exact:true}).count(),0);
  assert.equal(await page.locator('.occasion-panel').getByText('هنوز به روزنما افزوده نشده‌اند',{exact:false}).count(),0);
  await page.locator('[data-act="prev"]').click();
  await page.locator('[data-act="prev"]').click();
  await page.locator('.occasion-panel').getByText('آغاز نوروز',{exact:true}).waitFor();
  await page.locator('.day.chosen').press('ArrowRight');
  assert.equal(await page.locator('.day.chosen .num').innerText(),'۲۹');
  assert.equal(await page.locator('.day.chosen').evaluate(el=>el===document.activeElement),true);
  await page.locator('.day.chosen').press('ArrowLeft');
  assert.equal(await page.locator('.day.chosen .num').innerText(),'۱');
  await page.locator('[data-view="convert"]').click();
  assert.equal(await page.locator('#convertform [name=y]').inputValue(),'۱۴۰۶');
  await page.locator('#convertform button[type=submit]').click();
  await page.getByText('21 March 2027',{exact:true}).waitFor();
  await page.locator('[data-act="today"]').click();
  // Layout and badge overlap: wait for the asynchronous save/render.
  await page.locator('[data-act="task-toggle"]').click();
  await page.locator('.daytask').waitFor();
  for(const width of [320,360,390,1280]){
   await page.setViewportSize({width,height:800});
   const layout=await page.evaluate(()=>{
    const note=document.querySelector('.daynote').getBoundingClientRect(),task=document.querySelector('.daytask').getBoundingClientRect();
    const info=document.querySelector('.todayinfo'),frame=info.getBoundingClientRect(),style=getComputedStyle(info);
    const date=document.querySelector('.todaydate').getBoundingClientRect(),clock=document.querySelector('.clock').getBoundingClientRect();
    return {rtl:getComputedStyle(document.documentElement).direction,overflow:document.documentElement.scrollWidth>innerWidth,
     clock:getComputedStyle(document.querySelector('.clock')).display,
     framed:parseFloat(style.borderTopWidth)>0&&style.backgroundColor!=='rgba(0, 0, 0, 0)',
     dateFont:parseFloat(style.fontSize),frameHeight:frame.height,
     contained:date.left>=frame.left&&date.right<=frame.right&&clock.left>=frame.left&&clock.right<=frame.right,
     overlap:!(note.right<=task.left||task.right<=note.left||note.bottom<=task.top||task.bottom<=note.top)};
   });
   assert.equal(layout.rtl,'rtl');
   const box=await page.locator('.daily-message').boundingBox();
   assert.ok(box.width>0&&box.x>=0&&box.x+box.width<=width,'daily message overflows '+width);assert.equal(layout.overflow,false,'overflow at '+width);
   assert.notEqual(layout.clock,'none');assert.equal(layout.overlap,false,'badge overlap at '+width);
   assert.equal(layout.framed,true,'date/time frame missing at '+width);
   assert.ok(layout.dateFont>=13.5,'readable date text at '+width);
   assert.ok(layout.frameHeight<=64,'compact date/time frame at '+width);
   assert.equal(layout.contained,true,'date/time outside frame at '+width);
   await page.screenshot({path:output+'/after-'+width+'.png',fullPage:true});
  }
  const version=readFileSync('sw.js','utf8').match(/karen-rooznama-v(\d+\.\d+\.\d+)/)[1];
  assert.equal(await page.locator('footer').getAttribute('data-version'),version);
  assert.match(await page.locator('footer .storage-note').innerText(),/فقط در همین مرورگر/);
  if(process.env.UI_SITE_DIR){
   const forbidden=await fetch(url+'docs/RELEASE-0.6.0.md');
   assert.equal(forbidden.status,404,'development documentation must not be in public runtime');
   assert.equal((await fetch(url+'data/years/1406.json')).status,200,'reviewed 1406 data must be present in the runtime candidate');
  }
  // localhost is a secure context. Explicit registration tests the same shell.
  await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active),{},{timeout:12000});
  await page.reload();await page.locator('.taskitem').waitFor();
  const onlineMessage=await page.locator('.daily-message-body p').innerText();
  const onlineCountdown=await page.locator('[data-nowruz]').innerText();
  assert.match(onlineCountdown,/روز تا تحویل سال ۱۴۰۶/);
  await context.setOffline(true);
  await page.reload();await page.locator('.taskitem').waitFor();
  assert.equal(await page.locator('.daily-message-body p').innerText(),onlineMessage);
  assert.equal(await page.locator('[data-nowruz]').innerText(),onlineCountdown);
  assert.equal(await page.locator('.noteitem span').innerText(),'یادداشت آزمایشی');
  await page.locator('[data-act="next"]').click();
  assert.ok(await page.locator('.days .day').count()>27);
  await page.locator('[data-act="jump-toggle"]').click();
  await page.locator('#jumpform [name=y]').fill('۱۴۰۶');
  await page.locator('#jumpform [name=m]').fill('۱');
  await page.locator('#jumpform [name=d]').fill('۱');
  await page.locator('#jumpform button[type=submit]').click();
  await page.locator('.occasion-panel').getByText('آغاز نوروز',{exact:true}).waitFor();
  await page.locator('#noteform input').fill('یادداشت ۱۴۰۶ در حالت آفلاین');
  await page.locator('#noteform button[type=submit]').click();
  await page.locator('.noteitem').getByText('یادداشت ۱۴۰۶ در حالت آفلاین',{exact:true}).waitFor();
  await page.reload();
  await page.locator('[data-act="viewnotes"]').click();
  await page.getByText('یادداشت ۱۴۰۶ در حالت آفلاین',{exact:true}).waitFor();
  await page.locator('[data-view="month"]').click();
  await page.locator('[data-act="jump-toggle"]').click();
  await page.locator('#jumpform [name=y]').fill('۱۴۰۶');
  await page.locator('#jumpform [name=m]').fill('۱۲');
  await page.locator('#jumpform [name=d]').fill('۲۹');
  await page.locator('#jumpform button[type=submit]').click();
  await page.locator('.occasion-panel').getByText('ملی‌شدن صنعت نفت ایران (۱۳۲۹)',{exact:true}).waitFor();
  assert.deepEqual(await context.cookies(),[],'synthetic notes and actions must not set app cookies');
  assert.deepEqual(errors,[]);
  console.log('UI passed: Tehran midnight, independent today, drafts, notes/tasks, JSON, RTL 320/360/390/1280, badges, fast date, keyboard, Persian digits, note search and full backup, offline reload.');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
