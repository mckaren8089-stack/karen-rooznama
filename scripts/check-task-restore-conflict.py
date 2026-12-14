"""Test task restore via the mobile-width file picker using synthetic data only."""
import json, os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass
srv=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=Path("dist").resolve(strict=True)))
Thread(target=srv.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{srv.server_port}/"
day="1405-9-23"
tk="karen-rooznama-tasks-v1"
prev="karen-rooznama-tasks-previous-v1"
nk="karen-rooznama-notes-v1"
local=[dict(id="changed",text="متن تازهٔ روی گوشی",done=True),dict(id="same",text="کار مشترک",done=False)]
backup=[dict(id="changed",text="متن قدیمی فایل",done=False),local[1],dict(id="new",text="کار تازه از فایل",done=True)]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("ROOZNAMA_TEST_CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
    ctx=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    ctx.route("**/*",lambda req:req.continue_() if req.request.url.startswith(base) else req.abort())
    tab=ctx.new_page()
    tab.goto(base)
    tab.evaluate("([k,p,n,d,t])=>{if(!localStorage.getItem(k)){localStorage.setItem(k,JSON.stringify({[d]:t}));localStorage.setItem(p,'{}');localStorage.setItem(n,JSON.stringify({[d]:['یادداشت دست‌نخورده']}));}}",[tk,prev,nk,day,local])
    tab.reload()
    def snap(): return tab.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",[tk,prev,nk])
    def upload():
        with tab.expect_file_chooser() as picker:
            tab.locator('[data-act="task-import"]').click()
        payload=dict(app="karen-rooznama",kind="tasks",version=1,tasks={day:backup})
        picker.value.set_files(dict(name="synthetic-tasks.json",mimeType="application/json",buffer=json.dumps(payload,ensure_ascii=False).encode()))
    before=snap()
    upload()
    expect(tab.locator(".message[role=status]")).to_contain_text("۱ کار جدید")
    expect(tab.locator(".message[role=status]")).to_contain_text("نسخهٔ فعلی ۱ کار متفاوت دست‌نخورده ماند",timeout=3000)
    saved=snap()
    assert json.loads(saved[0])[day]==local+[backup[2]]
    assert saved[1]==before[0] and saved[2]==before[2]
    upload()
    expect(tab.locator(".message[role=status]")).to_contain_text("۰ کار جدید")
    expect(tab.locator(".message[role=status]")).to_contain_text("نسخهٔ فعلی ۱ کار متفاوت دست‌نخورده ماند")
    assert saved==snap()
    tab.reload()
    assert saved==snap()
    print("PASS: file picker, conflict count, current status, restored task, no duplicate, previous snapshot, untouched notes and reload")
    browser.close()
