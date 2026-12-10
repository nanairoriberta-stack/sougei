// 就業規則のチャットボットの探し方（faqcore.js）。2026-12-10
const assert = require("assert");
const F = require("./faqcore.js");
let ok = 0, ng = 0;
const t = (name, f) => { try { f(); ok++; console.log("✔", name); } catch (e) { ng++; console.log("✘", name, e.message); } };
const items = [
  { q: "有給休暇はいつから使えますか？", a: "6か月", k: "有休、有給、年休、年次有給休暇", c: "休み" },
  { q: "残業の申請はどうしますか？", a: "上司へ", k: "時間外、残業申請、超過勤務", c: "勤務" },
  { q: "忌引休暇は何日もらえますか？", a: "親は5日", k: "忌引、きびき、葬式、お葬式", c: "休み" },
  { q: "制服は支給されますか？", a: "2着", k: "ユニフォーム、服装", c: "" },
];
const top = (s) => { const r = F.search(items, s); return r.length ? items[r[0].i].a : null; };
t("同じ質問", () => assert.strictEqual(top("有給休暇はいつから使えますか？"), "6か月"));
t("言いかえの言葉（年休）", () => assert.strictEqual(top("年休って何日？"), "6か月"));
t("ひらがな・カタカナ・全角", () => { assert.strictEqual(top("きびき"), "親は5日"); assert.strictEqual(top("ゆにふぉーむ"), "2着"); assert.strictEqual(top("ＵＮＩ"), null); });
t("言いまわしがちがう", () => { assert.strictEqual(top("残業したときの申請について教えて"), "上司へ"); assert.strictEqual(top("お葬式で休みたい"), "親は5日"); });
t("関係ない言葉は出さない", () => { assert.strictEqual(top("駐車場の場所"), null); assert.deepStrictEqual(F.search(items, ""), []); assert.deepStrictEqual(F.search(items, "？"), []); });
t("（例）の印は見ない", () => assert.strictEqual(F.norm("（例）有給"), "有給"));
console.log(`faqcore: ${ok}件OK`);
if (ng) process.exit(1);
