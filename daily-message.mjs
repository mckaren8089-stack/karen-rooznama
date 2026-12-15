import { tehran, toMs } from "./core.mjs";

const BANK = Object.freeze([
 "برای فکر کردن هم در برنامه جا بگذار.",
 "گاهی بهترین کار، کمتر کردن کارهای امروز است.",
 "یک کارِ تمام‌شده از سه کارِ نیمه‌تمام سبک‌تر است.",
 "همهٔ مسیر را لازم نیست ببینی؛ قدم بعدی کافی است.",
 "برنامه خوب جا برای اتفاقِ پیش‌بینی‌نشده دارد.",
 "از خودت بپرس این کار برای چه کسی فرق ایجاد می‌کند.",
 "وقتی چیزی روشن نیست، سؤال بهتر از حدس است.",
 "یک تصمیم کوچکِ روشن، روز را از بلاتکلیفی درمی‌آورد.",
 "گاهی دقیق‌ترین جواب این است: هنوز نمی‌دانم.",
 "اگر راهی جواب نداد، قبل از تکرار ببین چه آموختی.",
 "پیشرفت همیشه پیداست؟ نه؛ بعضی روزها فقط پایه‌اش را می‌سازی.",
 "برای بهتر کردن یک چیز، لازم نیست همه‌چیز را عوض کنی.",
 "کاری را که مهم است، از کاری که فقط فوری است جدا کن.",
 "وقت استراحت را به باقی‌ماندهٔ روز موکول نکن."
].map(text => Object.freeze({text})));

// Optional source is {label, url}; the bank currently contains only original lines.
export function dailyMessage(now = new Date()) {
 const {day} = tehran(now);
 const serial = Math.floor(toMs(day.y, day.m, day.d) / 86400000);
 return BANK[((serial % BANK.length) + BANK.length) % BANK.length];
}

export function messageSource(entry) {
 const label = entry?.source?.label;
 if (typeof label !== "string" || !label.trim()) return null;
 try {
  const url = new URL(entry.source.url);
  if (url.protocol === "https:" && !url.username && !url.password) return {label: label.trim(), url: url.href};
 } catch {}
 return {label: label.trim()};
}
