/* かんたんデータベース：サーバー（Code.gs）を模擬のGoogle環境で動かして確かめる */
"use strict";
const path = require("path"), assert = require("assert");
const { makeGas } = require("../gas/fakegas.js");
let n = 0, fail = 0;
function t(name, fn) { try { fn(); n++; console.log("✔ " + name); } catch (e) { fail++; console.log("✘ " + name + "\n   " + e.message); } }
function srv() { const g = makeGas([path.join(__dirname, "Code.gs")]); g.ctx.setup(); g.call = (m, ...a) => { const r = JSON.parse(g.ctx.api(m, JSON.parse(JSON.stringify(a)))); if (!r.ok) throw new Error(r.error); return r.data; }; return g; }
const schema = { name: "顧客", fields: [{ id: "f0", n: "氏名", t: "text", req: true }, { id: "f1", n: "電話", t: "tel" }, { id: "f2", n: "数量", t: "number" }, { id: "f3", n: "済", t: "check" }] };

t("追加すると No. が1から振られ、読み直しても同じ", () => {
  const g = srv();
  g.call("saveSchema", schema, 0, "s1");
  const r = g.call("apply", [{ opId: "o1", id: "rA", create: 1, t: 1, patch: { v: { f0: "山田", f1: "0312345678" } } }, { opId: "o2", id: "rB", create: 1, t: 2, patch: { v: { f0: "=1+1" } } }]);
  assert.deepStrictEqual(r.results.map((x) => x.rec.no), [1, 2]);
  const L = g.call("load");
  assert.strictEqual(L.records.length, 2);
  const a = L.records.find((x) => x.id === "rA"), b = L.records.find((x) => x.id === "rB");
  assert.strictEqual(a.v.f1, "0312345678", "先頭の0が消えない");
  assert.strictEqual(b.v.f0, "=1+1", "数式に化けない");
  assert.strictEqual(g.stats.formulaErrors.length, 0, "シートに数式として書いていない: " + g.stats.formulaErrors);
});

t("同じ操作が二度届いても二重にならない", () => {
  const g = srv();
  const op = { opId: "o1", id: "rA", create: 1, t: 1, patch: { v: { f0: "山田" } } };
  g.call("apply", [op]); const r2 = g.call("apply", [op]);
  assert.ok(r2.results[0].dup);
  assert.strictEqual(g.call("load").records.length, 1);
  assert.strictEqual(g.call("load").records[0].rev, 1);
});

t("2つの画面が別々の項目を直しても両方残る（差分を重ねる）", () => {
  const g = srv();
  g.call("apply", [{ opId: "o1", id: "rA", create: 1, patch: { v: { f0: "山田", f1: "03" } } }]);
  g.call("apply", [{ opId: "o2", id: "rA", patch: { v: { f0: "山田太郎" } } }]);   // 画面A
  g.call("apply", [{ opId: "o3", id: "rA", patch: { v: { f1: "090" }, ck: "ng", ckm: "番号違う" } }]);   // 画面B（古い画面）
  const a = g.call("load").records[0];
  assert.deepStrictEqual(a.v, { f0: "山田太郎", f1: "090" });
  assert.strictEqual(a.ck, "ng"); assert.strictEqual(a.ckm, "番号違う");
});

t("削除はゴミ箱。No. は使い回さず、戻すと同じ No.", () => {
  const g = srv();
  g.call("apply", [1, 2, 3].map((i) => ({ opId: "o" + i, id: "r" + i, create: 1, patch: { v: { f0: "x" + i } } })));
  g.call("apply", [{ opId: "d3", id: "r3", patch: { del: 1, dt: 5 } }]);
  const r = g.call("apply", [{ opId: "o4", id: "r4", create: 1, patch: { v: { f0: "x4" } } }]);
  assert.strictEqual(r.results[0].rec.no, 4, "消した3番を使い回さない");
  const L = g.call("load").records;
  assert.strictEqual(L.length, 4, "行は消えない");
  assert.strictEqual(L.find((x) => x.id === "r3").del, 1);
  g.call("apply", [{ opId: "u3", id: "r3", patch: { del: null } }]);
  const r3 = g.call("load").records.find((x) => x.id === "r3");
  assert.ok(!r3.del); assert.strictEqual(r3.no, 3);
});

t("作られていないデータへの変更はエラー（ほかの操作は保存される）・大きすぎるものもエラー", () => {
  const g = srv();
  const r = g.call("apply", [{ opId: "o1", id: "rX", patch: { ck: "ok" } }, { opId: "o2", id: "rY", create: 1, patch: { v: { f0: "ok" } } }, { opId: "o3", id: "rZ", create: 1, patch: { v: { f0: "あ".repeat(50000) } } }]);
  assert.ok(r.results[0].error); assert.ok(!r.results[1].error); assert.ok(r.results[2].error);
  assert.strictEqual(g.call("load").records.length, 1);
  const r2 = g.call("apply", [{ opId: "o4", id: "rW", create: 1, patch: { v: { f0: "次" } } }]);
  assert.strictEqual(r2.results[0].rec.no, 2, "失敗した分で番号が飛ばない");
});

t("変更履歴に前の値が残る", () => {
  const g = srv();
  g.call("saveSchema", schema, 0, "s1");
  g.call("apply", [{ opId: "o1", id: "rA", create: 1, patch: { v: { f0: "山田" } } }]);
  g.call("apply", [{ opId: "o2", id: "rA", patch: { v: { f0: "佐藤" } } }]);
  const log = g.sheets.get("変更履歴").data.map((r) => r.join("|")).join("\n");
  assert.ok(/更新\|1\|氏名: 山田 → 佐藤/.test(log), log);
});

t("項目設計：古い画面からの保存は重なりとして返す・同じ操作は1回", () => {
  const g = srv();
  assert.strictEqual(g.call("saveSchema", schema, 0, "s1").rev, 1);
  assert.strictEqual(g.call("saveSchema", schema, 0, "s1").rev, 1, "同じ操作IDは成功扱い");
  const c = g.call("saveSchema", { name: "別", fields: schema.fields }, 0, "s2");
  assert.ok(c.conflict); assert.strictEqual(c.schema.name, "顧客");
});

t("changes はその後に変わった分だけ", () => {
  const g = srv();
  g.call("apply", [{ opId: "o1", id: "rA", create: 1, patch: { v: { f0: "a" } } }]);
  const s = g.call("load").sv + 10000;
  assert.strictEqual(g.call("changes", s, 0).records.length, 0);
  assert.strictEqual(g.call("changes", 0, 0).records.length, 1);
});

t("バックアップから戻す：無いものだけ足し、No. を保つ", () => {
  const g = srv();
  g.call("apply", [{ opId: "o1", id: "rA", create: 1, patch: { v: { f0: "a" } } }]);
  const r = g.call("restore", { schema, records: [{ id: "rA", no: 1, v: { f0: "古い" } }, { id: "rB", no: 7, v: { f0: "b" }, ck: "ok" }, { id: "rC", no: 1, v: { f0: "c" } }] });
  assert.strictEqual(r.added, 2);
  const L = g.call("load").records;
  assert.strictEqual(L.find((x) => x.id === "rA").v.f0, "a", "上書きしない");
  assert.strictEqual(L.find((x) => x.id === "rB").no, 7);
  assert.strictEqual(L.find((x) => x.id === "rC").no, 8, "使われている番号は新しく");
  assert.strictEqual(g.call("apply", [{ opId: "o9", id: "rD", create: 1, patch: { v: { f0: "d" } } }]).results[0].rec.no, 9);
});

t("「一覧」シートに見る用の表ができる（削除したものは出ない）", () => {
  const g = srv();
  g.call("saveSchema", schema, 0, "s1");
  g.call("apply", [{ opId: "o1", id: "rA", create: 1, patch: { v: { f0: "山田", f2: "12", f3: true } } }, { opId: "o2", id: "rB", create: 1, patch: { v: { f0: "消す" } } }]);
  g.call("apply", [{ opId: "o3", id: "rB", patch: { del: 1 } }]);
  const v = g.sheets.get("一覧").data;
  assert.deepStrictEqual(v[1].slice(0, 5), ["No.", "氏名", "電話", "数量", "済"]);
  assert.deepStrictEqual(v[2].slice(0, 5), [1, "山田", "", 12, "○"]);
  assert.ok(!v[3] || v[3].every((x) => x === "" || x === undefined), "消したものが残っていない");
});

t("過去のデータ：同じ行は二度入らない・数式に化けない・消せる", () => {
  const g = srv();
  const rows = [["2026-02-01", "支出", "振込手数料", "6230 支払手数料", "山陰合同銀行", "", "運営会計", 440, "1"],
                ["2026-02-02", "支出", "-ボルト", "6114 備品消耗品費／02 備品費", "いない", "002 よめしま", "運営会計", 300, "2"],
                ["2026-02-03", "支出", "", "6114 備品消耗品費", "", "", "", 1, "3"]];
  const r1 = g.call("pastAdd", rows, "a.xlsx");
  assert.strictEqual(r1.added, 2); assert.strictEqual(r1.skipped, 1);
  const r2 = g.call("pastAdd", rows.slice(0, 2), "a.xlsx");
  assert.strictEqual(r2.added, 0); assert.strictEqual(r2.total, 2);
  const L = g.call("pastList");
  assert.strictEqual(L.length, 2);
  assert.strictEqual(L[1][2], "-ボルト"); assert.strictEqual(L[0][7], 440);
  assert.strictEqual(g.stats.formulaErrors.length, 0);
  assert.strictEqual(g.call("load").records.length, 0, "入力したデータには入らない");
  g.call("pastClear");
  assert.strictEqual(g.call("pastList").length, 0);
  assert.strictEqual(g.call("pastAdd", rows, "a.xlsx").added, 2, "消したあとはまた入れられる");
});

t("過去のデータ：3年分（約1万8千行）を何回かに分けて入れても、画面に渡すのはまとめた形で軽い", () => {
  const g = srv(), items = ["振込手数料", "ガソリン代", "コーヒー豆", "食料品　朝食用", "切手"], accs = ["6228 支払手数料（管）", "6116 燃料費", "5412 材料仕入高", "6118 その他の事業費／03 グループホーム食材料費", "6114 備品消耗品費／01 消耗品費"];
  let vno = 0;
  for (let y = 2024; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
    if (y === 2025 && m === 3) continue;
    const rows = [];
    for (let i = 0; i < 500; i++) { const k = i % 5; rows.push([`${y}-${String(m).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, "支出", items[k] + (i % 50 === 0 ? i : ""), accs[k], "見本店", "", "運営会計", 100 + i, String(++vno)]); }
    g.call("pastAdd", rows, y + "-" + m);
  }
  const S = g.call("pastSummary");
  assert.strictEqual(S.total, 35 * 500);
  assert.strictEqual(Object.keys(S.months).length, 35); assert.ok(!S.months["2025-03"]);
  assert.ok(S.agg.length < 60, "同じ購入物＋科目は1つに：" + S.agg.length);
  const f = S.agg.find((a) => a[0] === "振込手数料");
  assert.strictEqual(f[1], "6228 支払手数料（管）"); assert.ok(f[2] > 3000); assert.strictEqual(f[3], "2026-12-28", "いちばん新しい日付");
  assert.ok(JSON.stringify(S).length < 20000, "画面に渡す大きさ：" + JSON.stringify(S).length);
  assert.strictEqual(g.call("pastAdd", [["2024-01-01", "支出", "振込手数料0", "6228 支払手数料（管）", "見本店", "", "運営会計", 100, "1"]]).added, 0, "前に入れた行は入らない");
});

console.log(fail ? `!! ${fail}件 失敗` : `すべて通りました（${n}件）`);
if (fail) process.exit(1);
