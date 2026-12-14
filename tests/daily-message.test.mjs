import test from "node:test";
import assert from "node:assert/strict";
import {dailyMessage,messageSource} from "../daily-message.mjs";
const at=(s)=>dailyMessage(new Date(s));
test("daily message changes at Tehran midnight, not UTC midnight",()=>{
 assert.equal(at("2026-11-01T00:00:00Z"),at("2026-11-01T20:29:59Z"));
 assert.notEqual(at("2026-11-01T20:29:59Z"),at("2026-11-01T20:30:00Z"));
 assert.equal(at("2026-11-01T20:30:00Z"),at("2026-11-02T00:00:00Z"));
 assert.ok(at("2027-03-21T00:00:00Z").text);
 assert.equal(at("2027-03-21T00:00:00Z").source,undefined);
});
test("optional reference rendering only permits HTTPS URLs",()=>{
 assert.deepEqual(messageSource({source:{label:"نمونه",url:"https://example.com/a"}}),{label:"نمونه",url:"https://example.com/a"});
 assert.deepEqual(messageSource({source:{label:"نمونه",url:"javascript:alert(1)"}}),{label:"نمونه"});
 assert.equal(messageSource({text:"بدون منبع"}),null);
});
