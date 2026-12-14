"""Run from repository root using Playwright Python and Chromium. Synthetic data only."""
import json, os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

site = Path(os.environ.get("ROOZNAMA_SITE_DIR", "dist")).resolve(strict=True)
srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=site))
Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_port}/"
key, previous = "karen-rooznama-notes-v1", "karen-rooznama-notes-previous-v1"
day = "1405-9-22"

def json_text(value):
    return json.dumps(value, ensure_ascii=False)

def upload(page, data, feedback):
    details = page.locator(".note-backup")
    if not details.evaluate("(node) => node.open"):
        details.locator("summary").click()
    with page.expect_file_chooser() as picker:
        details.locator('[data-act="import"]').click()
    picker.value.set_files(dict(
        name="synthetic-notes.json", mimeType="application/json", buffer=json_text(data).encode()))
    expect(page.get_by_role("status")).to_contain_text(feedback)

def data(items):
    return {"app":"karen-rooznama","version":1,"notes":{day:items}}

def snapshot(page):
    return page.evaluate("keys=>keys.map(key=>localStorage.getItem(key))", [key, previous])

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("ROOZNAMA_TEST_CHROMIUM"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width":390,"height":844}, service_workers="block")
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page = context.new_page()
    page.goto(base)
    expect(page.locator("#noteform input")).to_be_visible()
    page.locator("#noteform input").fill("یادداشت آزمایشی موجود")
    page.locator("#noteform button").click()
    page.locator('[data-act="viewnotes"]').click()
    expect(page.locator("#backupfile")).to_be_attached()
    before = snapshot(page)
    day = next(iter(json.loads(before[0])))
    assert before[0] and "یادداشت آزمایشی موجود" in before[0]
    for payload, message, label in [
        (data(["ردیف سالم آزمایشی", 123]), "هیچ یادداشتی", "mixed invalid rows rejected atomically"),
        (data([f"ردیف امتحان {i}" for i in range(200)]), "ظرفیت", "capacity failure rejected atomically"),
        ({**data(["ورودی آزمایشی"]), "version":2}, "پشتیبانی نمی‌شود", "future version rejected"),
        ({"app":"karen-rooznama","version":1,"kind":"tasks","tasks":{}}, "پشتیبان کارهاست", "wrong backup type rejected"),
    ]:
        upload(page, payload, message)
        assert snapshot(page) == before, label
        print("PASS:", label)
    valid = data(["یادداشت آزمایشی موجود", "یادداشت آزمایشی تازه", "یادداشت آزمایشی تازه"])
    upload(page, valid, "۲ یادداشت جدید")
    after = snapshot(page)
    assert json.loads(after[0])[day].count("یادداشت آزمایشی تازه") == 2
    upload(page, valid, "۰ یادداشت جدید")
    assert snapshot(page)[0] == after[0]
    page.reload()
    assert snapshot(page)[0] == after[0]
    print("PASS: valid file, duplicate counts, replay and reload")
    browser.close()
