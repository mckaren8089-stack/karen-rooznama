import test from "node:test";
import assert from "node:assert/strict";
import {NOWRUZ_1406,nowruzText} from "../nowruz.mjs";
test("official Tehran moment and nonnegative countdown", () => {
 assert.equal(new Date(NOWRUZ_1406).toISOString(),"2027-03-20T20:24:43.000Z");
 assert.match(nowruzText(NOWRUZ_1406-2*86400000),/^۲ روز/);
 assert.match(nowruzText(NOWRUZ_1406-86400000),/^۱ روز/);
 assert.match(nowruzText(NOWRUZ_1406-3600000),/^۱ ساعت/);
 assert.match(nowruzText(NOWRUZ_1406-1000),/^کمتر از یک ساعت/);
 assert.equal(nowruzText(NOWRUZ_1406),"نوروز ۱۴۰۶ پیروز");
 assert.equal(nowruzText(NOWRUZ_1406+1),"نوروز ۱۴۰۶ پیروز");
});
