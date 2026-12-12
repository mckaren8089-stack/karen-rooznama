from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json,os
root=Path.cwd()
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:H(*a,directory=root,**kw))
Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("ROOZNAMA_TEST_CHROMIUM"),args=['--no-sandbox'])
 out=[]
 def pages(mode):
  c=b.new_context(viewport={'width':390,'height':840})
  a,bp=c.new_page(),c.new_page()
  for x in (a,bp):
   x.goto(f'{base}/{mode}/')
   expect(x.locator('#noteform input')).to_be_visible()
  return c,a,bp
 def submit(page,form,value):
  loc=page.locator('#'+form)
  loc.locator('input').fill(value)
  loc.locator('button').click()
  expect(page.get_by_text(value,exact=True)).to_be_visible()
 for mode in ('baseline','candidate'):
  for active,other,blur in [('noteform','taskform',False),('taskform','noteform',False),('noteform','taskform',True),('taskform','noteform',True)]:
   c,a,w=pages(mode)
   x=a.locator('#'+active+' input'); x.fill('پیش‌نویس هنوز ثبت نشده')
   if blur: x.evaluate('(el)=>el.blur()')
   submit(w,other,'نوشته ثبت شده در زبانه دوم')
   expect(a.get_by_role('status')).to_contain_text('زبانه')
   saved=x.input_value()
   assert (saved=='پیش‌نویس هنوز ثبت نشده')==(mode=='candidate'),(mode,active,blur,saved)
   if saved:
    a.locator('#'+active+' button').click()
    expect(a.get_by_text('پیش‌نویس هنوز ثبت نشده',exact=True)).to_be_visible()
    expect(a.get_by_text('نوشته ثبت شده در زبانه دوم',exact=True)).to_be_visible()
    a.reload()
    for k in ('پیش‌نویس هنوز ثبت نشده','نوشته ثبت شده در زبانه دوم'):
     expect(a.get_by_text(k,exact=True)).to_be_visible()
   out.append([mode,active,other,blur,bool(saved)])
   c.close()
 for form in ('noteform','taskform'):
  c,a,w=pages('candidate'); x=a.locator('#'+form+' input'); x.fill('متن در انتظار کارن')
  submit(w,form,'رکورد ذخیره‌شده در تب دیگر')
  expect(a.get_by_role('status')).to_contain_text('تازه‌سازی')
  a.locator('#'+form+' button').click()
  expect(a.get_by_role('status')).to_contain_text('ذخیره نشد')
  assert x.input_value()=='متن در انتظار کارن'
  w.reload()
  expect(w.get_by_text('رکورد ذخیره‌شده در تب دیگر',exact=True)).to_be_visible()
  assert w.get_by_text('متن در انتظار کارن',exact=True).count()==0
  out.append(['candidate',form,'same-kind-conflict','blocking-persisted-write',True])
  c.close()
 c,a,w=pages('candidate')
 submit(w,'taskform','همگام‌سازی تب بی‌کار')
 expect(a.get_by_text('همگام‌سازی تب بی‌کار',exact=True)).to_be_visible()
 out.append(['candidate','idle-tab-sync',True])
 c.close();b.close()
(root/'results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps(out,ensure_ascii=False))
