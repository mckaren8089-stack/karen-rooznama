import {fa} from "./core.mjs";

// University of Tehran, official calendar 1406, page 1: 29 Esfand at 23:54:43 Tehran.
export const NOWRUZ_1406 = Date.parse("2027-03-20T23:54:43+03:30");
const DAY = 86400000;
const HOUR = 3600000;
export function nowruzText(now = Date.now()) {
 const left = NOWRUZ_1406 - Number(now);
 if (left <= 0) return "نوروز ۱۴۰۶ پیروز";
 if (left < HOUR) return "کمتر از یک ساعت تا تحویل سال ۱۴۰۶";
 if (left < DAY) return fa(Math.ceil(left/HOUR)) + " ساعت تا تحویل سال ۱۴۰۶";
 return fa(Math.ceil(left/DAY)) + " روز تا تحویل سال ۱۴۰۶";
}
